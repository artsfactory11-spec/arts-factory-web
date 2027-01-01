'use server';

import Artwork from "@/models/Artwork";
import User, { IUser } from "@/models/User";
import Magazine from "@/models/Magazine";
import Order from "@/models/Order";
import Subscription from "@/models/Subscription";
import Inquiry from "@/models/Inquiry";
import LogisticsQuote from "@/models/LogisticsQuote";
import { revalidatePath } from "next/cache";
import crypto from "crypto";
import bcrypt from "bcryptjs";
import { createNotificationInternal } from "@/lib/notifications";
import {
    requireAdmin,
    isValidObjectId,
    escapeRegex,
    asCleanString,
    sanitizeSafeUrl,
    SAFE_USER_PROJECTION,
    getErrorMessage,
} from "@/lib/auth-guards";
import { getKstDayStartUtc, getKstMonthStartUtc, getKstYmd } from "@/lib/kst";

/**
 * 작품 상태 업데이트 (승인/거절/대기)
 */
export async function updateArtworkStatus(
    id: string,
    status: 'pending' | 'approved' | 'rejected',
    rejectionReason?: string
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 작품 ID입니다." };
        if (!['pending', 'approved', 'rejected'].includes(status)) {
            return { success: false, error: "유효하지 않은 상태 값입니다." };
        }

        const cleanReason = asCleanString(rejectionReason, 500);
        const updatePayload: Record<string, unknown> = { status };
        if (status === 'rejected') {
            updatePayload.rejection_reason = cleanReason || '작품 정보 또는 이미지를 보완해 다시 제출해 주세요.';
            updatePayload.rejected_at = new Date();
        } else if (status === 'approved' || status === 'pending') {
            updatePayload.rejection_reason = '';
            updatePayload.rejected_at = null;
        }

        const artwork = await Artwork.findByIdAndUpdate(
            id,
            { $set: updatePayload },
            { new: true, runValidators: true }
        );

        if (!artwork) return { success: false, error: '작품을 찾을 수 없습니다.' };

        // 승인 또는 거절 시에만 파트너(작가)에게 알림 생성 (pending 되돌림 시 오알림 방지)
        if (status === 'approved' || status === 'rejected') {
            await createNotificationInternal({
                recipient_id: artwork.artist_id.toString(),
                type: status === 'approved' ? 'artwork_approval' : 'artwork_rejection',
                title: status === 'approved' ? '작품이 승인되었습니다!' : '작품 승인이 보완 요청(반려)되었습니다.',
                message:
                    status === 'approved'
                        ? `등록하신 작품 "${artwork.title}"이(가) 승인되어 갤러리에 공개되었습니다.`
                        : `작품 "${artwork.title}" 보완 요청 사유: ${updatePayload.rejection_reason}`,
                link: '/partner?tab=artworks'
            });
        }

        revalidatePath('/admin');
        revalidatePath('/partner');
        revalidatePath('/gallery');
        revalidatePath(`/artwork/${id}`);
        revalidatePath('/');

        return { success: true, artwork: JSON.parse(JSON.stringify(artwork)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 작품 렌탈/판매 상태 업데이트
 */
export async function updateArtworkRentalStatus(
    id: string,
    rental_status: 'available' | 'processing' | 'rented' | 'unavailable' | 'sold'
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 작품 ID입니다." };
        if (!['available', 'processing', 'rented', 'unavailable', 'sold'].includes(rental_status)) {
            return { success: false, error: "유효하지 않은 렌탈 상태 값입니다." };
        }

        const artwork = await Artwork.findByIdAndUpdate(
            id,
            { rental_status },
            { new: true, runValidators: true }
        );

        if (!artwork) return { success: false, error: '작품을 찾을 수 없습니다.' };

        revalidatePath('/admin');
        revalidatePath('/gallery');
        revalidatePath(`/artwork/${id}`);
        revalidatePath('/');

        return { success: true, artwork: JSON.parse(JSON.stringify(artwork)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 작품 추천 상태 토글
 */
export async function toggleArtworkCurated(id: string, isCurated: boolean) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 작품 ID입니다." };

        const artwork = await Artwork.findByIdAndUpdate(
            id,
            { isCurated: Boolean(isCurated) },
            { new: true, runValidators: true }
        );

        if (!artwork) return { success: false, error: '작품을 찾을 수 없습니다.' };

        revalidatePath('/admin');
        revalidatePath('/');

        return { success: true, artwork: JSON.parse(JSON.stringify(artwork)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 아티스트 스포트라이트 상태 토글
 */
export async function toggleArtistSpotlight(id: string, isSpotlight: boolean) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 작가 ID입니다." };

        const spotlightVal = Boolean(isSpotlight);
        if (spotlightVal) {
            await User.updateMany({ isSpotlight: true, _id: { $ne: id } }, { isSpotlight: false });
        }

        const user = await User.findByIdAndUpdate(
            id,
            { isSpotlight: spotlightVal },
            { new: true, runValidators: true }
        ).select(SAFE_USER_PROJECTION).lean();

        if (!user) return { success: false, error: '작가를 찾을 수 없습니다.' };

        revalidatePath('/admin');
        revalidatePath('/artists');
        revalidatePath('/');

        return { success: true, user: JSON.parse(JSON.stringify(user)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 역할(role)별 사용자 목록 조회
 */
export async function getUsersByRole(role: 'partner' | 'admin' | 'user' = 'partner') {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!['partner', 'admin', 'user'].includes(role)) {
            return { success: false, error: "유효하지 않은 역할입니다." };
        }

        const users = await User.find({ role, isDeleted: { $ne: true } })
            .select(SAFE_USER_PROJECTION)
            .sort({ createdAt: -1 })
            .limit(500)
            .lean();

        return {
            success: true,
            users: JSON.parse(JSON.stringify(users))
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 관리자용 대시보드 통계 조회 (실제 DB 집계)
 */
export async function getAdminStats() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const startOfMonth = getKstMonthStartUtc();

        const [totalArtworks, pendingArtworks, totalArtists, pendingArtists, pendingLogistics, revenueAgg] = await Promise.all([
            Artwork.countDocuments({}),
            Artwork.countDocuments({ status: 'pending' }),
            User.countDocuments({ role: 'partner', status: 'approved' }),
            User.countDocuments({ status: 'pending' }),
            LogisticsQuote.countDocuments({ status: 'pending' }),
            Order.aggregate([
                {
                    $match: {
                        status: { $in: ['paid', 'shipping', 'completed'] },
                        createdAt: { $gte: startOfMonth },
                    },
                },
                { $group: { _id: null, total: { $sum: '$total_amount' } } },
            ]),
        ]);

        const monthlyRevenue = revenueAgg[0]?.total ?? 0;

        return {
            success: true,
            stats: {
                totalArtworks,
                pendingArtworks,
                totalArtists,
                pendingArtists,
                pendingLogistics,
                monthlyRevenue,
            }
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 신규 작가(파트너) 등록
 */
export async function createArtist(data: Partial<IUser>) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const name = asCleanString(data.name, 100);
        if (!name) return { success: false, error: "작가 이름은 필수입니다." };

        const rawEmail = asCleanString(data.email, 200);
        let emailToUse: string;
        if (!rawEmail) {
            const timestamp = Date.now();
            const randomStr = Math.random().toString(36).substring(2, 8);
            emailToUse = `no_email_${timestamp}_${randomStr}@artsfactory.internal`;
        } else {
            emailToUse = rawEmail.toLowerCase();
            const existingUser = await User.findOne({ email: emailToUse }).select('_id').lean();
            if (existingUser) {
                return { success: false, error: "이미 등록된 이메일 주소입니다." };
            }
        }

        const urlInputs: Array<[string, string, unknown]> = [
            ['avatar_url', '프로필 이미지 URL', data.avatar_url],
            ['signature_url', '서명 이미지 URL', data.signature_url],
            ['instagram_url', '인스타그램 URL', data.instagram_url],
            ['youtube_url', '유튜브 URL', data.youtube_url],
            ['blog_url', '블로그/웹사이트 URL', data.blog_url],
            ['tiktok_url', '틱톡 URL', data.tiktok_url],
        ];
        const sanitizedUrls: Record<string, string | undefined> = {};
        for (const [key, label, raw] of urlInputs) {
            if (raw !== undefined && raw !== null && String(raw).trim() !== '') {
                const safe = sanitizeSafeUrl(raw);
                if (safe === undefined) {
                    return { success: false, error: `${label}은(는) 올바른 URL(https://...) 형식으로 입력해 주세요.` };
                }
                sanitizedUrls[key] = safe;
            } else {
                sanitizedUrls[key] = '';
            }
        }

        const newUser = await User.create({
            name,
            email: emailToUse,
            phone: asCleanString(data.phone, 40),
            artist_specialty: asCleanString(data.artist_specialty, 200),
            artist_bio: asCleanString(data.artist_bio, 5000),
            avatar_url: sanitizedUrls.avatar_url,
            signature_url: sanitizedUrls.signature_url,
            activity_region: asCleanString(data.activity_region, 200),
            activity_material: asCleanString(data.activity_material, 500),
            activity_exhibitions: asCleanString(data.activity_exhibitions, 5000),
            instagram_url: sanitizedUrls.instagram_url,
            youtube_url: sanitizedUrls.youtube_url,
            blog_url: sanitizedUrls.blog_url,
            tiktok_url: sanitizedUrls.tiktok_url,
            role: 'partner',
            status: 'approved',
            isApproved: true,
        });

        const safeUser = await User.findById(newUser._id).select(SAFE_USER_PROJECTION).lean();

        revalidatePath('/admin');
        revalidatePath('/artists');

        return { success: true, user: JSON.parse(JSON.stringify(safeUser)) };
    } catch (error: unknown) {
        console.error("Error creating artist:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 파트너 신청 승인/거절
 */
export async function updatePartnerStatus(
    id: string,
    status: 'approved' | 'rejected',
    rejectionReason?: string
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 사용자 ID입니다." };
        if (!['approved', 'rejected'].includes(status)) {
            return { success: false, error: "유효하지 않은 상태 값입니다." };
        }

        const existing = await User.findById(id)
            .select('role partnerType')
            .lean<{ role: string; partnerType?: 'artist' | 'logistics' | null } | null>();
        if (!existing) return { success: false, error: '사용자를 찾을 수 없습니다.' };
        if (existing.role === 'admin') {
            return { success: false, error: '관리자 계정의 파트너 상태는 변경할 수 없습니다.' };
        }

        const isLogistics = existing.partnerType === 'logistics';
        const cleanReason = asCleanString(rejectionReason, 500);
        const updateData: Record<string, unknown> = {
            status,
            isApproved: status === 'approved',
            role: status === 'approved' ? 'partner' : 'user',
            ...(status === 'approved' && !existing.partnerType ? { partnerType: 'artist' } : {}),
            ...(status === 'rejected' || isLogistics ? { isSpotlight: false } : {}),
            partner_rejection_reason:
                status === 'rejected'
                    ? cleanReason ||
                      (isLogistics
                          ? '차량 정보 또는 연락처를 보완하여 다시 신청해 주세요.'
                          : '작가 소개 또는 포트폴리오 정보를 보완하여 다시 신청해 주세요.')
                    : '',
        };

        await User.findByIdAndUpdate(id, updateData, { new: true, runValidators: true });

        await createNotificationInternal({
            recipient_id: id,
            type: status === 'approved' ? 'partner_approval' : 'partner_rejection',
            title:
                status === 'approved'
                    ? isLogistics
                        ? '물류차량 파트너 승인이 완료되었습니다!'
                        : '파트너 승인이 완료되었습니다!'
                    : '파트너 신청이 보완 요청(반려)되었습니다.',
            message:
                status === 'approved'
                    ? isLogistics
                        ? '이제 물류 파트너 포털에서 배차 일정과 작업지시서를 확인하실 수 있습니다.'
                        : '이제 아티스트 대시보드에서 작품을 등록하실 수 있습니다.'
                    : `보완 요청 사유: ${updateData.partner_rejection_reason}`,
            link:
                status === 'approved'
                    ? isLogistics
                        ? '/partner/logistics'
                        : '/partner'
                    : isLogistics
                      ? '/partner/join?type=logistics'
                      : '/partner/join',
        });

        revalidatePath('/admin');
        revalidatePath('/artists');
        revalidatePath('/mypage');
        revalidatePath('/partner');
        revalidatePath('/partner/logistics');
        return { success: true };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 관리자 작품 일괄 상태 변경 (승인/대기)
 */
export async function bulkUpdateArtworkStatus(
    ids: string[],
    status: 'approved' | 'pending'
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };
        if (!['approved', 'pending'].includes(status)) {
            return { success: false, error: '유효하지 않은 상태 값입니다.' };
        }
        const validIds = Array.from(new Set((ids || []).filter((id) => isValidObjectId(id)))).slice(0, 100);
        if (validIds.length === 0) return { success: false, error: '선택된 작품이 없습니다.' };

        const newlyApprovedTargets =
            status === 'approved'
                ? await Artwork.find({ _id: { $in: validIds }, status: { $ne: 'approved' } })
                      .select('_id title artist_id')
                      .lean<{ _id: { toString(): string }; title: string; artist_id?: { toString(): string } }[]>()
                : [];

        await Artwork.updateMany(
            { _id: { $in: validIds } },
            { $set: { status, rejection_reason: '', rejected_at: null } }
        );

        if (newlyApprovedTargets.length > 0) {
            await Promise.allSettled(
                newlyApprovedTargets
                    .filter((art) => art.artist_id)
                    .map((art) =>
                        createNotificationInternal({
                            recipient_id: art.artist_id!.toString(),
                            type: 'artwork_approval',
                            title: '작품이 승인되었습니다!',
                            message: `작품 '${art.title}'이(가) 갤러리에 정상적으로 게시되었습니다.`,
                            link: `/artwork/${art._id.toString()}`,
                        })
                    )
            );
        }

        revalidatePath('/admin');
        revalidatePath('/partner');
        revalidatePath('/gallery');
        revalidatePath('/');
        validIds.forEach((id) => revalidatePath(`/artwork/${id}`));
        return { success: true, count: validIds.length };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 관리자 작품 일괄 추천 토글
 */
export async function bulkToggleArtworkCurated(ids: string[], isCurated: boolean) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };
        const validIds = Array.from(new Set((ids || []).filter((id) => isValidObjectId(id)))).slice(0, 100);
        if (validIds.length === 0) return { success: false, error: '선택된 작품이 없습니다.' };

        await Artwork.updateMany({ _id: { $in: validIds } }, { $set: { isCurated: Boolean(isCurated) } });

        revalidatePath('/admin');
        revalidatePath('/');
        return { success: true, count: validIds.length };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 매거진 추천 상태 토글
 */
export async function toggleMagazineFeatured(id: string, isFeatured: boolean) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 매거진 ID입니다." };

        const magazine = await Magazine.findByIdAndUpdate(
            id,
            { isFeatured: Boolean(isFeatured) },
            { new: true, runValidators: true }
        ).lean();

        if (!magazine) return { success: false, error: '매거진을 찾을 수 없습니다.' };

        revalidatePath('/admin');
        revalidatePath('/magazine');
        revalidatePath('/');

        return { success: true, magazine: JSON.parse(JSON.stringify(magazine)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 작가 정보 수정 (허용 필드 화이트리스트 적용 — role/password 변경 불가)
 */
export async function updateArtist(id: string, data: Partial<IUser>) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 작가 ID입니다." };

        const allowedUpdate: Record<string, unknown> = {};

        const cleanName = asCleanString(data.name, 100);
        if (cleanName !== undefined && cleanName.length > 0) allowedUpdate.name = cleanName;

        const rawEmail = asCleanString(data.email, 200);
        if (rawEmail !== undefined && rawEmail.length > 0) {
            const normalizedEmail = rawEmail.toLowerCase();
            const existingUser = await User.findOne({ email: normalizedEmail, _id: { $ne: id } })
                .select('_id')
                .lean();
            if (existingUser) {
                return { success: false, error: "이미 등록된 이메일 주소입니다." };
            }
            allowedUpdate.email = normalizedEmail;
        }

        const stringFields: Array<keyof IUser> = [
            'phone',
            'artist_specialty',
            'artist_bio',
            'activity_region',
            'activity_material',
            'activity_exhibitions',
        ];
        for (const field of stringFields) {
            const val = asCleanString(data[field], 5000);
            if (val !== undefined) allowedUpdate[field] = val;
        }

        const urlFieldLabels: Record<string, string> = {
            avatar_url: '프로필 이미지 URL',
            signature_url: '서명 이미지 URL',
            instagram_url: '인스타그램 URL',
            youtube_url: '유튜브 URL',
            blog_url: '블로그/웹사이트 URL',
            tiktok_url: '틱톡 URL',
        };
        const urlFields: Array<keyof IUser> = [
            'avatar_url',
            'signature_url',
            'instagram_url',
            'youtube_url',
            'blog_url',
            'tiktok_url',
        ];
        for (const field of urlFields) {
            if (data[field] !== undefined) {
                const safe = sanitizeSafeUrl(data[field]);
                if (safe === undefined) {
                    return {
                        success: false,
                        error: `${urlFieldLabels[field] || field}은(는) 올바른 URL(https://...) 형식으로 입력해 주세요.`,
                    };
                }
                allowedUpdate[field] = safe;
            }
        }

        const updatedUser = await User.findByIdAndUpdate(
            id,
            { $set: allowedUpdate },
            { new: true, runValidators: true }
        ).select(SAFE_USER_PROJECTION).lean();

        if (!updatedUser) return { success: false, error: "작가를 찾을 수 없습니다." };

        revalidatePath('/admin');
        revalidatePath('/artists');
        revalidatePath(`/artists/${id}`);

        return { success: true, user: JSON.parse(JSON.stringify(updatedUser)) };
    } catch (error: unknown) {
        console.error("Error updating artist:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 작가(사용자) 삭제 (관리자/본인 보호 및 연결 데이터 무결성 처리)
 */
export async function deleteArtist(id: string) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 사용자 ID입니다." };
        if (auth.user.id === id) {
            return { success: false, error: "현재 로그인된 본인 계정은 삭제할 수 없습니다." };
        }

        const targetUser = await User.findById(id)
            .select('role avatar_url signature_url')
            .lean<{ role: string; avatar_url?: string; signature_url?: string } | null>();
        if (!targetUser) {
            return { success: false, error: "사용자를 찾을 수 없습니다." };
        }
        if (targetUser.role === 'admin') {
            return { success: false, error: "관리자 계정은 이 경로로 삭제할 수 없습니다." };
        }

        // 활성 렌탈 구독이 걸려 있는 작품이 있으면 삭제 차단
        const artistArtworkIds = await Artwork.find({ artist_id: id }).distinct('_id');
        if (artistArtworkIds.length > 0) {
            const activeSub = await Subscription.findOne({
                artwork_id: { $in: artistArtworkIds },
                status: { $in: ['active', 'overdue', 'pending_approve'] },
            }).select('_id').lean();
            if (activeSub) {
                return {
                    success: false,
                    error: "현재 렌탈 구독 중인 작품이 있는 작가는 삭제할 수 없습니다. 먼저 구독을 종료해 주세요.",
                };
            }
            // 연결된 작품은 공개 목록에서 비노출 처리하여 고아 작품 노출 방지
            await Artwork.updateMany(
                { artist_id: id },
                { $set: { status: 'rejected', rental_status: 'unavailable' } }
            );
        }

        await User.findByIdAndDelete(id);

        const deletedUrls = [targetUser.avatar_url, targetUser.signature_url].filter(
            (u): u is string => Boolean(u)
        );

        revalidatePath('/admin');
        revalidatePath('/artists');
        revalidatePath('/gallery');
        revalidatePath('/');

        return { success: true, deletedUrls };
    } catch (error: unknown) {
        console.error("Error deleting artist:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 관리자 대시보드 실DB 기반 주간 추이 및 최근 활동 조회
 */
export async function getAdminAnalytics() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const now = new Date();
        const sevenDaysAgo = getKstDayStartUtc(6, now);

        const thisMonthStart = getKstMonthStartUtc(now);
        const prevMonthRef = new Date(thisMonthStart.getTime() - 24 * 60 * 60 * 1000);
        const lastMonthStart = getKstMonthStartUtc(prevMonthRef);

        const [recentInquiries, recentLogistics, recentArtworks, recentPartners, thisMonthArtworks, lastMonthArtworks] =
            await Promise.all([
                Inquiry.find({ createdAt: { $gte: sevenDaysAgo } })
                    .select('createdAt name type')
                    .sort({ createdAt: -1 })
                    .lean<{ _id: { toString(): string }; createdAt: Date; name: string; type: string }[]>(),
                LogisticsQuote.find({ createdAt: { $gte: sevenDaysAgo } })
                    .select('createdAt organization name total_pieces quote_number')
                    .sort({ createdAt: -1 })
                    .lean<
                        {
                            _id: { toString(): string };
                            createdAt: Date;
                            organization: string;
                            name: string;
                            total_pieces: number;
                            quote_number: string;
                        }[]
                    >(),
                Artwork.find({ createdAt: { $gte: sevenDaysAgo } })
                    .select('createdAt title status')
                    .sort({ createdAt: -1 })
                    .lean<{ _id: { toString(): string }; createdAt: Date; title: string; status: string }[]>(),
                User.find({ status: 'pending', isDeleted: { $ne: true } })
                    .select('createdAt name')
                    .sort({ createdAt: -1 })
                    .limit(5)
                    .lean<{ _id: { toString(): string }; createdAt: Date; name: string }[]>(),
                Artwork.countDocuments({ createdAt: { $gte: thisMonthStart } }),
                Artwork.countDocuments({ createdAt: { $gte: lastMonthStart, $lt: thisMonthStart } }),
            ]);

        const dayLabels = ['일', '월', '화', '수', '목', '금', '토'];
        const dailyMap = new Map<string, { name: string; inquiries: number; artworks: number }>();

        for (let i = 6; i >= 0; i--) {
            const dUtc = getKstDayStartUtc(i, now);
            const key = getKstYmd(dUtc);
            const [y, m, day] = key.split('-').map(Number);
            const dow = new Date(Date.UTC(y, m - 1, day)).getUTCDay();
            dailyMap.set(key, {
                name: `${m}/${day}(${dayLabels[dow]})`,
                inquiries: 0,
                artworks: 0,
            });
        }

        for (const inq of recentInquiries) {
            const key = getKstYmd(new Date(inq.createdAt));
            const bucket = dailyMap.get(key);
            if (bucket) bucket.inquiries += 1;
        }
        for (const logi of recentLogistics) {
            const key = getKstYmd(new Date(logi.createdAt));
            const bucket = dailyMap.get(key);
            if (bucket) bucket.inquiries += 1;
        }
        for (const art of recentArtworks) {
            const key = getKstYmd(new Date(art.createdAt));
            const bucket = dailyMap.get(key);
            if (bucket) bucket.artworks += 1;
        }

        const activities: {
            id: string;
            kind: 'artwork' | 'inquiry' | 'partner' | 'logistics';
            text: string;
            createdAt: string;
        }[] = [
            ...recentLogistics.slice(0, 3).map((l) => ({
                id: `logi-${l._id.toString()}`,
                kind: 'logistics' as const,
                text: `[아트물류] ${l.organization} (${l.name}) 견적 접수 · ${l.total_pieces}점`,
                createdAt: new Date(l.createdAt).toISOString(),
            })),
            ...recentArtworks.slice(0, 3).map((a) => ({
                id: `art-${a._id.toString()}`,
                kind: 'artwork' as const,
                text: `작품 "${a.title}" 등록 (${a.status === 'approved' ? '승인' : a.status === 'pending' ? '심사 대기' : '반려'})`,
                createdAt: new Date(a.createdAt).toISOString(),
            })),
            ...recentInquiries.slice(0, 3).map((inq) => ({
                id: `inq-${inq._id.toString()}`,
                kind: 'inquiry' as const,
                text: `${inq.name}님의 ${inq.type === 'purchase' ? '구매' : inq.type === 'rental' ? '렌탈' : '일반'} 문의 접수`,
                createdAt: new Date(inq.createdAt).toISOString(),
            })),
            ...recentPartners.slice(0, 2).map((p) => ({
                id: `partner-${p._id.toString()}`,
                kind: 'partner' as const,
                text: `${p.name}님의 파트너 입점 신청 대기`,
                createdAt: new Date(p.createdAt).toISOString(),
            })),
        ]
            .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
            .slice(0, 6);

        const growthRate =
            lastMonthArtworks > 0
                ? Math.round(((thisMonthArtworks - lastMonthArtworks) / lastMonthArtworks) * 100)
                : thisMonthArtworks > 0
                ? 100
                : 0;

        return {
            success: true,
            dailyTrends: Array.from(dailyMap.values()),
            activities,
            growthRate,
            thisMonthArtworks,
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 관리자 회원 목록 조회 (일반 회원·파트너 전체, 주문/문의 건수 집계)
 */
export async function getAdminMembers() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, members: [] };

        const [users, orderCounts, inquiryCounts] = await Promise.all([
            User.find({ isDeleted: { $ne: true }, role: { $ne: 'admin' } })
                .select('name email phone role status mustChangePassword address createdAt')
                .sort({ createdAt: -1 })
                .limit(500)
                .lean<{
                    _id: { toString(): string };
                    name: string;
                    email: string;
                    phone?: string;
                    role: 'user' | 'partner';
                    status: string;
                    mustChangePassword?: boolean;
                    address?: string;
                    createdAt: Date;
                }[]>(),
            Order.aggregate<{ _id: { toString(): string }; count: number }>([
                { $match: { user_id: { $ne: null } } },
                { $group: { _id: '$user_id', count: { $sum: 1 } } },
            ]),
            Inquiry.aggregate<{ _id: string; count: number }>([
                { $group: { _id: '$email', count: { $sum: 1 } } },
            ]),
        ]);

        const orderMap = new Map(orderCounts.map((o) => [o._id.toString(), o.count]));
        const inquiryMap = new Map(inquiryCounts.map((i) => [(i._id || '').toLowerCase(), i.count]));

        const members = users.map((u) => ({
            _id: u._id.toString(),
            name: u.name,
            email: u.email,
            phone: u.phone || '',
            role: u.role,
            status: u.status,
            mustChangePassword: Boolean(u.mustChangePassword),
            address: u.address || '',
            orderCount: orderMap.get(u._id.toString()) || 0,
            inquiryCount: inquiryMap.get(u.email.toLowerCase()) || 0,
            createdAt: new Date(u.createdAt).toISOString(),
        }));

        return { success: true, members };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error), members: [] };
    }
}

/**
 * 관리자 원클릭 임시 비밀번호 발급 (10자리 혼동 없는 영문/숫자)
 */
export async function issueTemporaryPassword(userId: string) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(userId)) {
            return { success: false, error: "유효하지 않은 회원 ID입니다." };
        }

        const target = await User.findById(userId)
            .select('role name email isDeleted')
            .lean<{ role: string; name: string; email: string; isDeleted?: boolean } | null>();

        if (!target || target.isDeleted) {
            return { success: false, error: "존재하지 않거나 탈퇴한 회원입니다." };
        }
        if (target.role === 'admin') {
            return { success: false, error: "관리자 계정은 이 기능으로 초기화할 수 없습니다." };
        }

        const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
        const bytes = crypto.randomBytes(10);
        let tempPassword = '';
        for (let i = 0; i < 10; i++) {
            tempPassword += alphabet[bytes[i] % alphabet.length];
        }

        const hashedPassword = await bcrypt.hash(tempPassword, 10);
        await User.findByIdAndUpdate(userId, {
            $set: {
                password: hashedPassword,
                mustChangePassword: true,
            },
        });

        await createNotificationInternal({
            recipient_id: userId,
            type: 'system',
            title: '임시 비밀번호가 발급되었습니다.',
            message: '로그인 후 마이페이지에서 새 비밀번호로 변경해 주세요.',
            link: '/mypage',
        });

        revalidatePath('/admin');
        return {
            success: true,
            tempPassword,
            memberName: target.name,
            memberEmail: target.email,
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 관리자 작품 전체 서버 검색 · 필터 · 페이지네이션 (300건 제한 해소)
 */
export async function getAdminArtworks(params: {
    page?: number;
    limit?: number;
    search?: string;
    status?: 'all' | 'pending' | 'approved' | 'rejected';
    rentalStatus?: 'all' | 'available' | 'processing' | 'rented' | 'unavailable' | 'sold';
    exportAll?: boolean;
} = {}) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) {
            return { success: false, error: auth.error, artworks: [], totalCount: 0, page: 1, totalPages: 1 };
        }

        const query: Record<string, unknown> = { isDeleted: { $ne: true } };
        if (params.status && params.status !== 'all') {
            query.status = params.status;
        }
        if (params.rentalStatus && params.rentalStatus !== 'all') {
            query.rental_status = params.rentalStatus;
        }

        const cleanSearch = asCleanString(params.search, 120);
        if (cleanSearch) {
            const safeRegex = escapeRegex(cleanSearch);
            const matchedArtists = await User.find({ name: { $regex: safeRegex, $options: 'i' } })
                .select('_id')
                .limit(100)
                .lean<{ _id: unknown }[]>();
            const artistIds = matchedArtists.map((u) => u._id);

            const orConds: Record<string, unknown>[] = [
                { title: { $regex: safeRegex, $options: 'i' } },
                { category: { $regex: safeRegex, $options: 'i' } },
                { material: { $regex: safeRegex, $options: 'i' } },
            ];
            if (artistIds.length > 0) {
                orConds.push({ artist_id: { $in: artistIds } });
            }
            query.$or = orConds;
        }

        const totalCount = await Artwork.countDocuments(query);

        if (params.exportAll) {
            const allRows = await Artwork.find(query)
                .sort({ createdAt: -1 })
                .limit(5000)
                .populate('artist_id', 'name')
                .lean();
            return {
                success: true,
                artworks: JSON.parse(JSON.stringify(allRows)),
                totalCount,
                page: 1,
                totalPages: 1,
            };
        }

        const limit = Math.min(Math.max(Number(params.limit) || 50, 10), 100);
        const totalPages = Math.max(1, Math.ceil(totalCount / limit));
        const page = Math.min(Math.max(Number(params.page) || 1, 1), totalPages);
        const skip = (page - 1) * limit;

        const artworks = await Artwork.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate('artist_id', 'name')
            .lean();

        return {
            success: true,
            artworks: JSON.parse(JSON.stringify(artworks)),
            totalCount,
            page,
            totalPages,
        };
    } catch (error: unknown) {
        return {
            success: false,
            error: getErrorMessage(error),
            artworks: [],
            totalCount: 0,
            page: 1,
            totalPages: 1,
        };
    }
}
