'use server';

import dbConnect from "@/lib/mongodb";
import Artwork from "@/models/Artwork";
import User from "@/models/User";
import Subscription from "@/models/Subscription";
import Order from "@/models/Order";
import { revalidatePath } from "next/cache";
import { notifyAdmins } from "@/lib/notifications";
import {
    deleteOwnedObjectIfUnreferenced,
    isAllowedManagedStorageTarget,
} from "@/lib/storage-cleanup";
import {
    requirePartnerOrAdmin,
    requireSession,
    isValidObjectId,
    escapeRegex,
    asCleanString,
    sanitizeSafeUrl,
    parseNonNegativeNumber,
    getErrorMessage,
} from "@/lib/auth-guards";

export async function createArtwork(data: {
    title: string;
    description: string;
    artist_id: string;
    category: string;
    style?: string;
    subject?: string;
    season?: string;
    space?: string;
    size?: string;
    width?: number;
    height?: number;
    ho?: number;
    year?: string;
    material?: string;
    price: number;
    rental_price: number;
    firebase_image_url: string;
    firebase_storage_path: string;
    vr_url?: string;
    status?: string;
    silentNotify?: boolean;
}) {
    try {
        const auth = await requirePartnerOrAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const title = asCleanString(data.title, 200);
        const firebaseImageUrl = sanitizeSafeUrl(data.firebase_image_url);
        const firebaseStoragePath = asCleanString(data.firebase_storage_path, 500);

        if (!title) return { success: false, error: "작품 제목은 필수입니다." };
        if (!firebaseImageUrl || !firebaseStoragePath) {
            return { success: false, error: "작품 이미지가 필요합니다." };
        }

        const price = parseNonNegativeNumber(data.price) ?? 0;
        const rentalPrice = parseNonNegativeNumber(data.rental_price) ?? 0;
        const width = parseNonNegativeNumber(data.width);
        const height = parseNonNegativeNumber(data.height);
        const ho = parseNonNegativeNumber(data.ho);

        // 파트너는 본인 명의로만 등록 가능, 관리자만 타 작가 지정 및 즉시 승인 가능
        const targetArtistId =
            auth.user.role === 'admin' && isValidObjectId(data.artist_id)
                ? data.artist_id
                : auth.user.id;

        const targetStatus =
            auth.user.role === 'admin' &&
            data.status &&
            ['pending', 'approved', 'rejected'].includes(data.status)
                ? data.status
                : 'pending';

        let computedSize = asCleanString(data.size, 100);
        if (!computedSize && (ho || (width && height))) {
            const parts: string[] = [];
            if (ho) parts.push(`${ho}호`);
            if (width && height) parts.push(`(${width} x ${height}cm)`);
            computedSize = parts.join(' ');
        }

        if (
            auth.user.role !== 'admin' &&
            (!isAllowedManagedStorageTarget(firebaseImageUrl, ['artworks']) ||
                !isAllowedManagedStorageTarget(firebaseStoragePath, ['artworks']))
        ) {
            return { success: false, error: "허용되지 않은 작품 이미지 스토리지 경로입니다." };
        }

        const artwork = await Artwork.create({
            title,
            description: asCleanString(data.description, 5000) ?? '',
            artist_id: targetArtistId,
            category: asCleanString(data.category, 100) ?? '회화',
            style: asCleanString(data.style, 100),
            subject: asCleanString(data.subject, 100),
            season: asCleanString(data.season, 100),
            space: asCleanString(data.space, 100),
            size: computedSize,
            width,
            height,
            ho,
            year: asCleanString(data.year, 20),
            material: asCleanString(data.material, 200),
            price,
            rental_price: rentalPrice,
            firebase_image_url: firebaseImageUrl,
            firebase_storage_path: firebaseStoragePath,
            vr_url: sanitizeSafeUrl(data.vr_url),
            status: targetStatus,
            isCurated: false,
        });

        if (auth.user.role !== 'admin' && !data.silentNotify) {
            await notifyAdmins({
                type: 'system',
                title: '신규 파트너 작품 심사 요청',
                message: `"${title}" 작품이 등록되어 승인을 기다리고 있습니다.`,
                link: '/admin?tab=artworks',
            });
        }

        revalidatePath('/');
        revalidatePath('/gallery');
        revalidatePath('/partner');
        revalidatePath('/admin');

        return { success: true, artwork: JSON.parse(JSON.stringify(artwork)) };
    } catch (error: unknown) {
        console.error("Error creating artwork:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function getArtworkById(id: string) {
    try {
        if (!isValidObjectId(id)) {
            return { success: false, error: '유효하지 않은 작품 ID입니다.' };
        }

        await dbConnect();
        const artwork = await Artwork.findById(id).populate('artist_id', 'name').lean<{
            _id: unknown;
            status: string;
            artist_id?: { _id?: { toString(): string }; name?: string } | null;
        } | null>();

        if (!artwork) {
            return { success: false, error: '작품을 찾을 수 없습니다.' };
        }

        if (artwork.status !== 'approved') {
            const auth = await requireSession();
            const ownerId = artwork.artist_id?._id?.toString();
            const isAllowed =
                auth.ok && (auth.user.role === 'admin' || (ownerId && auth.user.id === ownerId));
            if (!isAllowed) {
                return { success: false, error: '작품을 찾을 수 없습니다.' };
            }
        }

        return { success: true, artwork: JSON.parse(JSON.stringify(artwork)) };
    } catch (error: unknown) {
        console.error("Error fetching artwork by id:", error);
        return { success: false, error: getErrorMessage(error, '작품 조회에 실패했습니다.') };
    }
}

export interface FilterParams {
    category?: string;
    style?: string;
    subject?: string;
    space?: string;
    minPrice?: number;
    maxPrice?: number;
    status?: string | string[];
    sort?: string;
    search?: string;
    artist_id?: string;
    limit?: number;
    page?: number;
}

export async function getArtworks(params: FilterParams = {}) {
    try {
        await dbConnect();

        const query: Record<string, unknown> = {};

        // 비승인 상태 조회는 관리자 또는 본인 작품 조회 파트너에게만 허용
        const wantsNonApproved =
            params.status === 'all' ||
            params.status === 'pending' ||
            params.status === 'rejected' ||
            params.status === 'hidden' ||
            Array.isArray(params.status);

        if (wantsNonApproved) {
            const auth = await requireSession();
            const isAdmin = auth.ok && auth.user.role === 'admin';
            const isOwnerPartner =
                auth.ok &&
                auth.user.role === 'partner' &&
                isValidObjectId(params.artist_id) &&
                params.artist_id === auth.user.id;

            if (isAdmin || isOwnerPartner) {
                if (Array.isArray(params.status)) {
                    const validStatuses = params.status.filter((s) =>
                        ['pending', 'approved', 'rejected', 'hidden'].includes(s)
                    );
                    if (validStatuses.length > 0) query.status = { $in: validStatuses };
                } else if (params.status && params.status !== 'all') {
                    query.status = params.status;
                }
            } else {
                query.status = 'approved';
            }
        } else {
            query.status = 'approved';
        }

        if (isValidObjectId(params.artist_id)) {
            query.artist_id = params.artist_id;
        }

        const category = asCleanString(params.category, 100);
        if (category && category !== 'all' && category !== 'All') {
            query.category = category;
        }

        const style = asCleanString(params.style, 100);
        if (style && style !== 'all' && style !== 'All') {
            query.style = style;
        }

        const subject = asCleanString(params.subject, 100);
        if (subject && subject !== 'all' && subject !== 'All') {
            query.subject = subject;
        }

        const space = asCleanString(params.space, 100);
        if (space && space !== 'all' && space !== 'All') {
            query.space = space;
        }

        const minPrice = parseNonNegativeNumber(params.minPrice);
        const maxPrice = parseNonNegativeNumber(params.maxPrice);
        if (minPrice !== undefined || maxPrice !== undefined) {
            const priceFilter: Record<string, number> = {};
            if (minPrice !== undefined) priceFilter.$gte = minPrice;
            if (maxPrice !== undefined) priceFilter.$lte = maxPrice;
            query.price = priceFilter;
        }

        const search = asCleanString(params.search, 100);
        if (search) {
            const safePattern = escapeRegex(search);
            query.$or = [
                { title: { $regex: safePattern, $options: 'i' } },
                { description: { $regex: safePattern, $options: 'i' } },
                { category: { $regex: safePattern, $options: 'i' } },
            ];
        }

        let sortOption: Record<string, 1 | -1> = { createdAt: -1 };
        if (params.sort === 'price_asc') sortOption = { price: 1 };
        if (params.sort === 'price_desc') sortOption = { price: -1 };

        const safeLimit = Math.min(Math.max(Number(params.limit) || 200, 1), 500);
        const safePage = Math.max(1, Math.floor(Number(params.page) || 1));
        const skip = (safePage - 1) * safeLimit;

        const [artworks, totalCount] = await Promise.all([
            Artwork.find(query)
                .sort(sortOption)
                .skip(skip)
                .limit(safeLimit)
                .populate('artist_id', 'name')
                .lean(),
            Artwork.countDocuments(query),
        ]);

        return {
            success: true,
            artworks: JSON.parse(JSON.stringify(artworks)),
            totalCount,
            page: safePage,
            hasMore: skip + artworks.length < totalCount,
        };
    } catch (error: unknown) {
        console.error("Error fetching artworks:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function updateArtwork(id: string, data: Record<string, unknown>) {
    try {
        const auth = await requirePartnerOrAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 작품 ID입니다." };

        const existing = await Artwork.findById(id)
            .select('artist_id status rental_status title ho width height size firebase_storage_path firebase_image_url')
            .lean<{
                artist_id?: { toString(): string };
                status?: string;
                rental_status?: string;
                title?: string;
                ho?: number;
                width?: number;
                height?: number;
                size?: string;
                firebase_storage_path?: string;
                firebase_image_url?: string;
            } | null>();
        if (!existing) return { success: false, error: "작품을 찾을 수 없습니다." };

        const isOwner = existing.artist_id?.toString() === auth.user.id;
        if (auth.user.role !== 'admin' && !isOwner) {
            return { success: false, error: "본인의 작품만 수정할 수 있습니다." };
        }
        if (
            auth.user.role !== 'admin' &&
            existing.rental_status &&
            ['sold', 'rented', 'processing'].includes(existing.rental_status)
        ) {
            return {
                success: false,
                error: "판매 완료, 렌탈 중 또는 예약 진행 중인 작품은 수정할 수 없습니다. 변경이 필요하면 관리자에게 문의해 주세요.",
            };
        }

        const updateData: Record<string, unknown> = {};
        const textFields = ['title', 'description', 'category', 'style', 'subject', 'season', 'space', 'size', 'year', 'material', 'firebase_storage_path'] as const;
        for (const field of textFields) {
            if (data[field] !== undefined) {
                const val = asCleanString(data[field], 5000);
                if (field === 'firebase_storage_path') {
                    // 빈 문자열로 덮어써 required 스키마 검증에 걸리지 않도록 비어있지 않은 경로만 반영
                    if (val) updateData[field] = val;
                } else if (val !== undefined) {
                    updateData[field] = val;
                } else if (field === 'size' && data[field] === '') {
                    updateData.size = '';
                }
            }
        }

        const numFields = ['width', 'height', 'ho', 'price', 'rental_price'] as const;
        for (const field of numFields) {
            if (data[field] !== undefined) {
                if (data[field] === '' || data[field] === null) {
                    if (field === 'width' || field === 'height' || field === 'ho') {
                        updateData[field] = 0;
                    }
                } else {
                    const num = parseNonNegativeNumber(data[field]);
                    if (num !== undefined) updateData[field] = num;
                }
            }
        }

        // 치수(호수/가로/세로)가 수정되면 size 문자열 자동 재계산 (단, 기존 자유 텍스트 size 보존 지원)
        if (data.ho !== undefined || data.width !== undefined || data.height !== undefined) {
            const nextHo =
                updateData.ho !== undefined ? Number(updateData.ho) : Number(existing.ho || 0);
            const nextWidth =
                updateData.width !== undefined ? Number(updateData.width) : Number(existing.width || 0);
            const nextHeight =
                updateData.height !== undefined ? Number(updateData.height) : Number(existing.height || 0);
            const parts: string[] = [];
            if (nextHo > 0) parts.push(`${nextHo}호`);
            if (nextWidth > 0 && nextHeight > 0) parts.push(`(${nextWidth} x ${nextHeight}cm)`);
            if (parts.length > 0) {
                updateData.size = parts.join(' ');
            } else if (typeof updateData.size === 'string' && updateData.size.length > 0) {
                // 전달된 자유 텍스트 size 유지
            } else if (data.size === '') {
                updateData.size = '';
            }
        }

        if (data.firebase_image_url !== undefined) {
            const safeUrl = sanitizeSafeUrl(data.firebase_image_url);
            if (safeUrl) {
                if (auth.user.role !== 'admin' && !isAllowedManagedStorageTarget(safeUrl, ['artworks'])) {
                    return { success: false, error: "허용되지 않은 작품 이미지 경로입니다." };
                }
                updateData.firebase_image_url = safeUrl;
            }
        }
        if (
            typeof updateData.firebase_storage_path === 'string' &&
            updateData.firebase_storage_path &&
            auth.user.role !== 'admin' &&
            !isAllowedManagedStorageTarget(updateData.firebase_storage_path, ['artworks'])
        ) {
            return { success: false, error: "허용되지 않은 작품 이미지 경로입니다." };
        }
        if (data.vr_url !== undefined) {
            const safeUrl = sanitizeSafeUrl(data.vr_url);
            if (safeUrl !== undefined) updateData.vr_url = safeUrl;
        }

        // 관리자 전용 필드만 별도 허용
        if (auth.user.role === 'admin') {
            if (isValidObjectId(data.artist_id)) updateData.artist_id = data.artist_id;
            if (typeof data.status === 'string' && ['pending', 'approved', 'rejected'].includes(data.status)) {
                updateData.status = data.status;
            }
            if (typeof data.rental_status === 'string' && ['available', 'processing', 'rented', 'unavailable', 'sold'].includes(data.rental_status)) {
                updateData.rental_status = data.rental_status;
            }
            if (typeof data.isCurated === 'boolean') {
                updateData.isCurated = data.isCurated;
            }
        } else if (existing.status === 'rejected') {
            // 반려된 작품을 작가가 수정 저장하면 자동으로 재심사 대기 상태로 전환
            updateData.status = 'pending';
            updateData.rejection_reason = '';
            updateData.rejected_at = null;
        }

        const artwork = await Artwork.findByIdAndUpdate(
            id,
            { $set: updateData },
            { new: true, runValidators: true }
        ).lean();

        // 이미지가 교체된 경우 이전 파일이 artworks/ 폴더이고 타 문서 미참조일 때만 정리
        const prevTarget = existing.firebase_storage_path || existing.firebase_image_url;
        const nextPath = typeof updateData.firebase_storage_path === 'string' ? updateData.firebase_storage_path : '';
        const nextUrl = typeof updateData.firebase_image_url === 'string' ? updateData.firebase_image_url : '';
        if (prevTarget && (nextPath || nextUrl) && prevTarget !== nextPath && prevTarget !== nextUrl) {
            await deleteOwnedObjectIfUnreferenced(prevTarget, ['artworks']);
        }

        if (auth.user.role !== 'admin' && existing.status === 'rejected') {
            await notifyAdmins({
                type: 'system',
                title: '반려 작품 재심사 요청',
                message: `"${(updateData.title as string) || existing.title || '작품'}"이(가) 수정되어 재심사 대기 상태로 전환되었습니다.`,
                link: '/admin?tab=artworks',
            });
        }

        revalidatePath('/');
        revalidatePath('/gallery');
        revalidatePath(`/artwork/${id}`);
        revalidatePath('/admin');
        revalidatePath('/partner');

        return { success: true, artwork: JSON.parse(JSON.stringify(artwork)) };
    } catch (error: unknown) {
        console.error("Error updating artwork:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function deleteArtwork(id: string) {
    try {
        const auth = await requirePartnerOrAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 작품 ID입니다." };

        const existing = await Artwork.findById(id)
            .select('artist_id rental_status firebase_storage_path firebase_image_url')
            .lean<{
                artist_id?: { toString(): string };
                rental_status?: string;
                firebase_storage_path?: string;
                firebase_image_url?: string;
            } | null>();
        if (!existing) return { success: false, error: "작품을 찾을 수 없습니다." };

        const isOwner = existing.artist_id?.toString() === auth.user.id;
        if (auth.user.role !== 'admin' && !isOwner) {
            return { success: false, error: "본인의 작품만 삭제할 수 있습니다." };
        }
        if (
            auth.user.role !== 'admin' &&
            existing.rental_status &&
            ['sold', 'rented', 'processing'].includes(existing.rental_status)
        ) {
            return {
                success: false,
                error: "판매 완료·렌탈 중·예약 진행 중인 작품(오프라인 포함)은 삭제할 수 없습니다. 관리자에게 문의해 주세요.",
            };
        }

        // 활성/연체/승인대기 렌탈 구독 또는 거래·정산 이력이 있는 작품은 삭제 불가
        const [activeSub, anyOrder, settledSub] = await Promise.all([
            Subscription.findOne({
                artwork_id: id,
                status: { $in: ['active', 'overdue', 'pending_approve'] },
            })
                .select('_id')
                .lean(),
            Order.findOne({
                'items.artwork_id': id,
                status: { $in: ['pending_deposit', 'paid', 'shipping', 'completed'] },
            })
                .select('status')
                .lean<{ status: string } | null>(),
            Subscription.findOne({
                artwork_id: id,
                'deposit_history.0': { $exists: true },
            })
                .select('_id')
                .lean(),
        ]);
        if (activeSub) {
            return { success: false, error: "현재 대여(구독·연체 포함) 진행 중인 작품은 삭제할 수 없습니다." };
        }
        if (anyOrder) {
            if (anyOrder.status === 'completed') {
                return {
                    success: false,
                    error: "판매·정산 이력이 완료된 작품은 매출 기록 보존을 위해 삭제할 수 없습니다.",
                };
            }
            return { success: false, error: "진행 중인 주문(입금대기·결제완료·배송중)이 있는 작품은 삭제할 수 없습니다." };
        }
        if (settledSub) {
            return {
                success: false,
                error: "정산 입금 이력이 존재하는 렌탈 작품은 매출 기록 보존을 위해 삭제할 수 없습니다.",
            };
        }

        await Artwork.findByIdAndDelete(id);
        await User.updateMany({ wishlist: id }, { $pull: { wishlist: id } });

        // 소유권 검증이 끝난 작품의 MinIO 파일은 artworks/ 폴더 + 미참조 검증 후 서버에서 직접 삭제
        const storageTarget = existing.firebase_storage_path || existing.firebase_image_url || '';
        const deletedFromStorage = storageTarget
            ? await deleteOwnedObjectIfUnreferenced(storageTarget, ['artworks'])
            : false;

        revalidatePath('/');
        revalidatePath('/gallery');
        revalidatePath('/admin');
        revalidatePath('/partner');

        return { success: true, storagePath: '', deletedFromStorage };
    } catch (error: unknown) {
        console.error("Error deleting artwork:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 파트너용 대시보드 통계 조회 (본인 또는 관리자 전용)
 */
export async function getPartnerStats(artist_id: string) {
    try {
        const auth = await requirePartnerOrAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const targetArtistId =
            auth.user.role === 'admin' && isValidObjectId(artist_id)
                ? artist_id
                : auth.user.id;

        const [total, approved, pending, rejected] = await Promise.all([
            Artwork.countDocuments({ artist_id: targetArtistId }),
            Artwork.countDocuments({ artist_id: targetArtistId, status: 'approved' }),
            Artwork.countDocuments({ artist_id: targetArtistId, status: 'pending' }),
            Artwork.countDocuments({ artist_id: targetArtistId, status: 'rejected' }),
        ]);

        return {
            success: true,
            stats: { total, approved, pending, rejected }
        };
    } catch (error: unknown) {
        console.error("Error fetching partner stats:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}
