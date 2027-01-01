'use server';

import dbConnect from "@/lib/mongodb";
import User from "@/models/User";
import EmailVerification from "@/models/EmailVerification";
import Artwork from "@/models/Artwork";
import Order from "@/models/Order";
import Subscription from "@/models/Subscription";
import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import {
    requireSession,
    requirePartnerOrAdmin,
    isValidObjectId,
    asCleanString,
    sanitizeSafeUrl,
    PUBLIC_ARTIST_PROJECTION,
    SAFE_USER_PROJECTION,
    getErrorMessage,
} from "@/lib/auth-guards";
import { notifyAdmins } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import {
    deleteOwnedObjectIfUnreferenced,
    isAllowedManagedStorageTarget,
} from "@/lib/storage-cleanup";

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// 1. 일반 회원 가입
export async function registerUser(data: {
    name: string;
    email: string;
    password: string;
    agreedTerms?: boolean;
    agreedPrivacy?: boolean;
}) {
    try {
        const name = asCleanString(data.name, 100);
        const rawEmail = asCleanString(data.email, 200);
        const password = typeof data.password === 'string' ? data.password : '';

        if (!name) return { success: false, error: "이름을 입력해 주세요." };
        if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
            return { success: false, error: "올바른 이메일 형식을 입력해 주세요." };
        }
        if (data.agreedTerms !== true || data.agreedPrivacy !== true) {
            return { success: false, error: "필수 이용약관 및 개인정보 수집·이용에 모두 동의해 주세요." };
        }
        const rl = checkRateLimit(`signup:${rawEmail.toLowerCase()}`, 5, 10 * 60 * 1000);
        if (!rl.allowed) {
            return { success: false, error: `가입 시도가 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.` };
        }
        if (password.length < 8) {
            return { success: false, error: "비밀번호는 최소 8자 이상이어야 합니다." };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        const email = rawEmail.toLowerCase();
        const existingUser = await User.findOne({ email }).select('_id').lean();
        if (existingUser) return { success: false, error: "이미 사용 중인 이메일입니다." };

        // 신규 이메일 회원가입 시 6자리 OTP 이메일 인증 필수 확인
        const verification = await EmailVerification.findOne({
            email,
            purpose: 'signup',
            verifiedAt: { $ne: null },
            expiresAt: { $gt: new Date() },
        })
            .select('_id')
            .lean();
        if (!verification) {
            return { success: false, error: "이메일 인증을 먼저 완료해 주세요." };
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const agreedAt = new Date();
        const newUser = await User.create({
            name,
            email,
            password: hashedPassword,
            role: 'user',
            status: 'none',
            emailVerified: agreedAt,
            terms_agreed_at: agreedAt,
            privacy_agreed_at: agreedAt,
        });

        await EmailVerification.deleteOne({ _id: verification._id });

        const safeUser = await User.findById(newUser._id).select(SAFE_USER_PROJECTION).lean();
        return { success: true, user: JSON.parse(JSON.stringify(safeUser)) };
    } catch (error: unknown) {
        console.error("Error registering user:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

// 2. 파트너(작가) 신청 (로그인 본인만 신청 가능)
export async function applyForPartner(userId: string, data: {
    artist_specialty: string;
    activity_region: string;
    artist_bio: string;
    activity_material?: string;
    instagram_url?: string;
    blog_url?: string;
    avatar_url?: string;
    agreedPrivacy?: boolean;
}) {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        if (data.agreedPrivacy !== true) {
            return { success: false, error: "개인정보 수집·이용에 동의해 주세요." };
        }

        // IDOR 방지: 클라이언트 userId 무시하고 세션 본인 ID 강제 사용
        const targetId = auth.user.id;
        if (userId && userId !== targetId && auth.user.role !== 'admin') {
            return { success: false, error: "본인 계정으로만 파트너 신청이 가능합니다." };
        }

        const specialty = asCleanString(data.artist_specialty, 200);
        const region = asCleanString(data.activity_region, 200);
        const bio = asCleanString(data.artist_bio, 5000);

        if (!specialty || !region || !bio) {
            return { success: false, error: "전문 분야, 활동 지역, 작가 소개를 모두 입력해 주세요." };
        }

        const user = await User.findById(targetId)
            .select('role status name avatar_url')
            .lean<{ role: string; status?: string; name: string; avatar_url?: string } | null>();
        if (!user) return { success: false, error: "사용자를 찾을 수 없습니다." };
        if (user.role === 'partner') return { success: false, error: "이미 파트너 권한을 가지고 있습니다." };
        if (user.status === 'pending') return { success: false, error: "이미 파트너 입점 신청이 접수되어 심사 진행 중입니다." };

        const updateFields: Record<string, unknown> = {
            partnerType: 'artist',
            artist_specialty: specialty,
            activity_region: region,
            artist_bio: bio,
            status: 'pending',
        };
        const material = asCleanString(data.activity_material, 200);
        if (material !== undefined) updateFields.activity_material = material;

        if (data.instagram_url !== undefined) {
            const safeInsta = sanitizeSafeUrl(data.instagram_url);
            if (safeInsta === undefined) {
                return { success: false, error: "인스타그램 링크는 올바른 URL(https://...) 형식으로 입력해 주세요." };
            }
            updateFields.instagram_url = safeInsta;
        }
        if (data.blog_url !== undefined) {
            const safeBlog = sanitizeSafeUrl(data.blog_url);
            if (safeBlog === undefined) {
                return { success: false, error: "홈페이지/블로그 링크는 올바른 URL(https://...) 형식으로 입력해 주세요." };
            }
            updateFields.blog_url = safeBlog;
        }
        if (data.avatar_url !== undefined) {
            const safeAvatar = sanitizeSafeUrl(data.avatar_url);
            if (safeAvatar === undefined) {
                return { success: false, error: "대표 이미지 URL 형식이 올바르지 않습니다." };
            }
            if (!isAllowedManagedStorageTarget(safeAvatar, ['profiles', 'avatars'])) {
                return { success: false, error: "허용되지 않은 이미지 경로입니다." };
            }
            updateFields.avatar_url = safeAvatar;
        }

        await User.findByIdAndUpdate(
            targetId,
            { $set: { ...updateFields, privacy_agreed_at: new Date() } },
            { runValidators: true }
        );

        // 기존 아바타 이미지가 변경/삭제되었으면 폴더·참조 검증 후 안전 정리
        if (
            data.avatar_url !== undefined &&
            user.avatar_url &&
            user.avatar_url !== updateFields.avatar_url
        ) {
            await deleteOwnedObjectIfUnreferenced(user.avatar_url, ['profiles', 'avatars']);
        }

        await notifyAdmins({
            type: 'system',
            title: '신규 파트너(작가) 신청',
            message: `${user.name}님이 파트너 입점을 신청했습니다.`,
            link: '/admin?tab=artists',
        });

        revalidatePath('/partner/join');
        revalidatePath('/mypage');
        revalidatePath('/admin');
        return { success: true };
    } catch (error: unknown) {
        console.error("Error applying for partner:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

// 3. 파트너 직접 가입
export async function registerPartner(data: {
    name: string;
    email: string;
    password: string;
    artist_specialty?: string;
    artist_bio?: string;
    activity_region?: string;
    agreedTerms?: boolean;
    agreedPrivacy?: boolean;
}) {
    try {
        const name = asCleanString(data.name, 100);
        const rawEmail = asCleanString(data.email, 200);
        const password = typeof data.password === 'string' ? data.password : '';

        if (!name) return { success: false, error: "이름을 입력해 주세요." };
        if (!rawEmail || !EMAIL_REGEX.test(rawEmail)) {
            return { success: false, error: "올바른 이메일 형식을 입력해 주세요." };
        }
        if (data.agreedTerms !== true || data.agreedPrivacy !== true) {
            return { success: false, error: "필수 이용약관 및 개인정보 수집·이용에 모두 동의해 주세요." };
        }
        const rl = checkRateLimit(`signup:${rawEmail.toLowerCase()}`, 5, 10 * 60 * 1000);
        if (!rl.allowed) {
            return { success: false, error: `가입 시도가 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.` };
        }
        if (password.length < 8) {
            return { success: false, error: "비밀번호는 최소 8자 이상이어야 합니다." };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        const email = rawEmail.toLowerCase();
        const existingUser = await User.findOne({ email }).select('_id').lean();
        if (existingUser) {
            return { success: false, error: "이미 가입된 이메일입니다." };
        }

        const hashedPassword = await bcrypt.hash(password, 10);
        const agreedAt = new Date();

        const newUser = await User.create({
            name,
            email,
            password: hashedPassword,
            artist_specialty: asCleanString(data.artist_specialty, 200),
            artist_bio: asCleanString(data.artist_bio, 5000),
            activity_region: asCleanString(data.activity_region, 200),
            role: 'partner',
            status: 'pending',
            isApproved: false,
            terms_agreed_at: agreedAt,
            privacy_agreed_at: agreedAt,
        });

        const safeUser = await User.findById(newUser._id).select(SAFE_USER_PROJECTION).lean();
        return { success: true, user: JSON.parse(JSON.stringify(safeUser)) };
    } catch (error: unknown) {
        console.error("Error registering partner:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

// 4. 작가/사용자 프로필 수정 (본인 또는 관리자 전용 + 필드 화이트리스트)
export async function updateArtistProfile(userId: string, data: {
    name?: string;
    email?: string;
    phone?: string;
    artist_specialty?: string;
    artist_bio?: string;
    avatar_url?: string;
    signature_url?: string;
    activity_region?: string;
    activity_material?: string;
    activity_exhibitions?: string;
    instagram_url?: string;
    youtube_url?: string;
    blog_url?: string;
    tiktok_url?: string;
    settlement_bank?: {
        bankName?: string;
        accountNumber?: string;
        accountHolder?: string;
        taxType?: 'individual_33' | 'business_vat';
        businessNumber?: string;
    };
}) {
    try {
        const auth = await requirePartnerOrAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(userId)) {
            return { success: false, error: "유효하지 않은 사용자 ID입니다." };
        }
        if (auth.user.id !== userId && auth.user.role !== 'admin') {
            return { success: false, error: "본인의 프로필만 수정할 수 있습니다." };
        }

        const prevUser = await User.findById(userId)
            .select('avatar_url signature_url')
            .lean<{ avatar_url?: string; signature_url?: string } | null>();
        if (!prevUser) return { success: false, error: "사용자를 찾을 수 없습니다." };

        const allowedUpdate: Record<string, unknown> = {};

        const cleanName = asCleanString(data.name, 100);
        if (cleanName !== undefined && cleanName.length > 0) allowedUpdate.name = cleanName;

        // 보안: 이메일 무인증 임의 변경으로 인한 계정/이력 충돌을 방지하기 위해 관리자만 이메일 변경 허용
        if (auth.user.role === 'admin') {
            const rawEmail = asCleanString(data.email, 200);
            if (rawEmail !== undefined && rawEmail.length > 0) {
                if (!EMAIL_REGEX.test(rawEmail)) {
                    return { success: false, error: "올바른 이메일 형식이 아닙니다." };
                }
                const normalizedEmail = rawEmail.toLowerCase();
                const dup = await User.findOne({ email: normalizedEmail, _id: { $ne: userId } })
                    .select('_id')
                    .lean();
                if (dup) return { success: false, error: "이미 사용 중인 이메일입니다." };
                allowedUpdate.email = normalizedEmail;
            }
        }

        const textFields = [
            'phone',
            'artist_specialty',
            'artist_bio',
            'activity_region',
            'activity_material',
            'activity_exhibitions',
        ] as const;
        for (const field of textFields) {
            if (data[field] !== undefined) {
                const val = asCleanString(data[field], 5000);
                if (val !== undefined) allowedUpdate[field] = val;
            }
        }

        const urlFieldLabels: Record<string, string> = {
            avatar_url: '프로필 이미지',
            signature_url: '서명 이미지',
            instagram_url: 'Instagram 링크',
            youtube_url: 'YouTube 링크',
            blog_url: 'Blog / Website 링크',
            tiktok_url: 'TikTok 링크',
        };
        const urlFields = [
            'avatar_url',
            'signature_url',
            'instagram_url',
            'youtube_url',
            'blog_url',
            'tiktok_url',
        ] as const;
        for (const field of urlFields) {
            if (data[field] !== undefined) {
                const safe = sanitizeSafeUrl(data[field]);
                if (safe === undefined) {
                    return {
                        success: false,
                        error: `${urlFieldLabels[field] || field}는 올바른 URL(https://...) 형식으로 입력해 주세요.`,
                    };
                }
                if (
                    (field === 'avatar_url' || field === 'signature_url') &&
                    auth.user.role !== 'admin' &&
                    !isAllowedManagedStorageTarget(safe, ['profiles', 'avatars'])
                ) {
                    return {
                        success: false,
                        error: `${urlFieldLabels[field]}에 허용되지 않은 스토리지 경로가 입력되었습니다.`,
                    };
                }
                allowedUpdate[field] = safe;
            }
        }

        if (data.settlement_bank !== undefined) {
            const sb = data.settlement_bank;
            allowedUpdate.settlement_bank = {
                bankName: asCleanString(sb.bankName, 60) || '',
                accountNumber: asCleanString(sb.accountNumber, 60) || '',
                accountHolder: asCleanString(sb.accountHolder, 60) || '',
                taxType: sb.taxType === 'business_vat' ? 'business_vat' : 'individual_33',
                businessNumber: asCleanString(sb.businessNumber, 40) || '',
            };
        }

        const updatedUser = await User.findByIdAndUpdate(
            userId,
            { $set: allowedUpdate },
            { new: true, runValidators: true }
        ).select(SAFE_USER_PROJECTION).lean();

        if (!updatedUser) {
            return { success: false, error: "사용자를 찾을 수 없습니다." };
        }

        // 교체·제거된 기존 프로필/서명 MinIO 파일 폴더·참조 검증 후 안전 정리
        if (
            data.avatar_url !== undefined &&
            prevUser.avatar_url &&
            prevUser.avatar_url !== allowedUpdate.avatar_url
        ) {
            await deleteOwnedObjectIfUnreferenced(prevUser.avatar_url, ['profiles', 'avatars']);
        }
        if (
            data.signature_url !== undefined &&
            prevUser.signature_url &&
            prevUser.signature_url !== allowedUpdate.signature_url
        ) {
            await deleteOwnedObjectIfUnreferenced(prevUser.signature_url, ['profiles', 'avatars']);
        }

        revalidatePath('/partner');
        revalidatePath('/artists');
        revalidatePath(`/artists/${userId}`);
        revalidatePath('/mypage');

        return { success: true, user: JSON.parse(JSON.stringify(updatedUser)) };
    } catch (error: unknown) {
        console.error("Error updating artist profile:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

// 5. 공개 승인 작가 목록 조회 (비밀번호·PII 제외)
export async function getArtists() {
    try {
        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        const artists = await User.find({
            role: 'partner',
            status: 'approved',
        })
            .select(PUBLIC_ARTIST_PROJECTION)
            .sort({ isSpotlight: -1, createdAt: -1 })
            .limit(200)
            .lean();

        return { success: true, artists: JSON.parse(JSON.stringify(artists)) };
    } catch (error: unknown) {
        console.error("Error fetching artists:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

// 6. 작가 프로필 단건 조회 (본인/관리자는 연락처 포함, 외부는 공개 프로필만)
export async function getArtistProfileById(userId: string) {
    try {
        if (!isValidObjectId(userId)) {
            return { success: false, error: "유효하지 않은 작가 ID입니다." };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        const auth = await requireSession();
        const isSelfOrAdmin = auth.ok && (auth.user.id === userId || auth.user.role === 'admin');

        if (isSelfOrAdmin) {
            const user = await User.findById(userId).select(SAFE_USER_PROJECTION).lean();
            if (!user) return { success: false, error: "작가를 찾을 수 없습니다." };
            return { success: true, artist: JSON.parse(JSON.stringify(user)) };
        }

        const user = await User.findOne({
            _id: userId,
            role: 'partner',
            status: 'approved',
        })
            .select(PUBLIC_ARTIST_PROJECTION)
            .lean();

        if (!user) return { success: false, error: "작가를 찾을 수 없습니다." };

        return { success: true, artist: JSON.parse(JSON.stringify(user)) };
    } catch (error: unknown) {
        console.error("Error fetching artist profile:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

// 7-0. 로그인 회원 기본 배송지·연락처 조회 (/checkout 자동 입력용)
export async function getMyAccountInfo() {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        const user = await User.findById(auth.user.id)
            .select('name email phone zipCode address detailAddress')
            .lean<{
                name?: string;
                email?: string;
                phone?: string;
                zipCode?: string;
                address?: string;
                detailAddress?: string;
            } | null>();

        if (!user) return { success: false, error: "회원 정보를 찾을 수 없습니다." };

        return {
            success: true,
            user: {
                name: user.name || '',
                email: user.email || '',
                phone: user.phone || '',
                zipCode: user.zipCode || '',
                address: user.address || '',
                detailAddress: user.detailAddress || '',
            },
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

// 7. 일반 회원 본인 프로필 수정 (이름/연락처/배송지)
export async function updateMyProfile(data: {
    name?: string;
    phone?: string;
    address?: string;
    detailAddress?: string;
    zipCode?: string;
}) {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        const updateData: Record<string, string> = {};
        const name = asCleanString(data.name, 100);
        if (name && name.length > 0) updateData.name = name;
        const phone = asCleanString(data.phone, 40);
        if (phone !== undefined) updateData.phone = phone;
        const address = asCleanString(data.address, 300);
        if (address !== undefined) updateData.address = address;
        const detailAddress = asCleanString(data.detailAddress, 200);
        if (detailAddress !== undefined) updateData.detailAddress = detailAddress;
        const zipCode = asCleanString(data.zipCode, 20);
        if (zipCode !== undefined) updateData.zipCode = zipCode;

        await User.findByIdAndUpdate(auth.user.id, { $set: updateData }, { runValidators: true });
        revalidatePath('/mypage');
        return { success: true };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

// 8. 비밀번호 변경
export async function changePassword(currentPassword: string, newPassword: string) {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        if (typeof newPassword !== 'string' || newPassword.length < 8) {
            return { success: false, error: "새 비밀번호는 최소 8자 이상이어야 합니다." };
        }

        const user = await User.findById(auth.user.id).select('+password');
        if (!user || !user.password) {
            return { success: false, error: "비밀번호를 변경할 수 없는 계정입니다." };
        }

        const isMatch = await bcrypt.compare(currentPassword || '', user.password);
        if (!isMatch) {
            return { success: false, error: "현재 비밀번호가 일치하지 않습니다." };
        }

        user.password = await bcrypt.hash(newPassword, 10);
        user.mustChangePassword = false;
        await user.save();
        revalidatePath('/mypage');
        return { success: true };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

// 9. 회원탈퇴 (Soft Delete — 주문/정산 이력 무결성 유지)
export async function deleteMyAccount(password: string) {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        if (auth.user.role === 'admin') {
            return { success: false, error: "관리자 계정은 자가 탈퇴할 수 없습니다." };
        }

        const user = await User.findById(auth.user.id).select('+password');
        if (!user) return { success: false, error: "계정을 찾을 수 없습니다." };

        if (user.password) {
            const isMatch = await bcrypt.compare(password || '', user.password);
            if (!isMatch) {
                return { success: false, error: "비밀번호 확인이 일치하지 않습니다." };
            }
        }

        // 본인 이용 중인 렌탈 구독 또는 파트너 소유 작품의 활성 렌탈/주문이 남아 있으면 탈퇴 차단
        const [activeSub, myArtworkIds] = await Promise.all([
            Subscription.findOne({
                user_id: auth.user.id,
                status: { $in: ['active', 'overdue', 'pending_approve'] },
            })
                .select('_id')
                .lean(),
            Artwork.find({ artist_id: auth.user.id }).distinct('_id'),
        ]);
        if (activeSub) {
            return { success: false, error: "이용 중인 렌탈 구독이 있어 탈퇴할 수 없습니다. 고객센터로 반납/해지를 먼저 진행해 주세요." };
        }
        if (myArtworkIds.length > 0) {
            const [ownedActiveSub, ownedActiveOrder] = await Promise.all([
                Subscription.findOne({
                    artwork_id: { $in: myArtworkIds },
                    status: { $in: ['active', 'overdue', 'pending_approve'] },
                })
                    .select('_id')
                    .lean(),
                Order.findOne({
                    'items.artwork_id': { $in: myArtworkIds },
                    status: { $in: ['pending_deposit', 'paid', 'shipping'] },
                })
                    .select('_id')
                    .lean(),
            ]);
            if (ownedActiveSub || ownedActiveOrder) {
                return {
                    success: false,
                    error: "고객에게 렌탈 중이거나 진행 중인 주문이 있는 작품이 있어 탈퇴할 수 없습니다. 고객센터로 먼저 정산을 마무리해 주세요.",
                };
            }
        }

        const prevAvatar = user.avatar_url;
        const prevSignature = user.signature_url;
        const anonymizedEmail = `deleted_${auth.user.id}_${Date.now()}@deleted.local`;
        await User.findByIdAndUpdate(auth.user.id, {
            $set: {
                isDeleted: true,
                deletedAt: new Date(),
                email: anonymizedEmail,
                name: '탈퇴한 회원',
                phone: '',
                address: '',
                detailAddress: '',
                zipCode: '',
                avatar_url: '',
                signature_url: '',
                artist_bio: '',
                instagram_url: '',
                youtube_url: '',
                blog_url: '',
                tiktok_url: '',
                settlement_bank: {
                    bankName: '',
                    accountNumber: '',
                    accountHolder: '',
                    taxType: 'individual_33',
                    businessNumber: '',
                },
                wishlist: [],
                role: 'user',
                status: 'none',
                isApproved: false,
                isSpotlight: false,
            },
        });

        if (prevAvatar) await deleteOwnedObjectIfUnreferenced(prevAvatar, ['profiles', 'avatars']);
        if (prevSignature) await deleteOwnedObjectIfUnreferenced(prevSignature, ['profiles', 'avatars']);

        // 파트너인 경우 보유 작품 비노출 처리
        await Artwork.updateMany(
            { artist_id: auth.user.id },
            { $set: { status: 'rejected', rental_status: 'unavailable' } }
        );

        revalidatePath('/');
        revalidatePath('/artists');
        revalidatePath('/gallery');
        return { success: true };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

// 10. 파트너 실DB 기반 판매/렌탈 정산 현황 조회
export async function getPartnerSalesData(partnerId?: string) {
    try {
        const auth = await requirePartnerOrAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const targetId =
            auth.user.role === 'admin' && partnerId && isValidObjectId(partnerId)
                ? partnerId
                : auth.user.id;

        const [partnerDoc, artworks] = await Promise.all([
            User.findById(targetId)
                .select('name settlement_bank')
                .lean<{
                    name?: string;
                    settlement_bank?: {
                        bankName?: string;
                        accountNumber?: string;
                        accountHolder?: string;
                        taxType?: 'individual_33' | 'business_vat';
                        businessNumber?: string;
                    };
                } | null>(),
            Artwork.find({ artist_id: targetId })
                .select('_id title price rental_price rental_status')
                .lean<{ _id: { toString(): string }; title: string; price: number; rental_price: number; rental_status?: string }[]>(),
        ]);

        const artworkIds = artworks.map((a) => a._id);
        if (artworkIds.length === 0) {
            return {
                success: true,
                partnerName: partnerDoc?.name || '',
                settlementBank: partnerDoc?.settlement_bank || null,
                summary: { totalRevenue: 0, activeRentals: 0, totalSalesCount: 0, pendingSettlement: 0 },
                transactions: [],
            };
        }

        const [orders, subscriptions, activeRentals] = await Promise.all([
            Order.find({
                'items.artwork_id': { $in: artworkIds },
                status: { $in: ['paid', 'shipping', 'completed'] },
            })
                .populate('user_id', 'name')
                .populate('items.artwork_id', 'title')
                .sort({ createdAt: -1 })
                .limit(300)
                .lean<{
                    _id: { toString(): string };
                    order_number?: string;
                    createdAt: Date;
                    status: string;
                    user_id?: { name?: string } | null;
                    shipping_address?: { recipient?: string };
                    items: {
                        artwork_id?: { _id?: { toString(): string }; title?: string } | null;
                        price: number;
                        type: 'purchase' | 'rental';
                    }[];
                }[]>(),
            Subscription.find({
                artwork_id: { $in: artworkIds },
                'deposit_history.1': { $exists: true },
            })
                .populate('user_id', 'name')
                .populate('artwork_id', 'title')
                .limit(300)
                .lean<{
                    _id: { toString(): string };
                    user_id?: { name?: string } | null;
                    guest_name?: string;
                    artwork_id?: { _id?: { toString(): string }; title?: string } | null;
                    deposit_history?: {
                        date: Date;
                        amount: number;
                        note?: string;
                    }[];
                }[]>(),
            Subscription.countDocuments({ artwork_id: { $in: artworkIds }, status: { $in: ['active', 'overdue'] } }),
        ]);

        const maskName = (raw?: string) => {
            const name = (raw || '').trim();
            if (!name) return '고객';
            if (name.length === 1) return `${name}*`;
            return `${name[0]}${'*'.repeat(Math.min(name.length - 1, 2))}`;
        };

        const toKstYmd = (date: Date) =>
            new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Seoul',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
            }).format(date);

        const toKstDisplayDate = (date: Date) =>
            new Intl.DateTimeFormat('ko-KR', {
                timeZone: 'Asia/Seoul',
                year: 'numeric',
                month: 'numeric',
                day: 'numeric',
            }).format(date);

        const artworkIdSet = new Set(artworkIds.map((id) => id.toString()));
        const rawTransactions: {
            id: string;
            orderNumber: string;
            artworkTitle: string;
            type: 'purchase' | 'rental';
            buyer: string;
            amount: number;
            date: string;
            monthKey: string;
            status: string;
            sortTime: number;
        }[] = [];

        let totalRevenue = 0;
        let pendingSettlement = 0;

        for (const order of orders) {
            const dt = new Date(order.createdAt);
            const ymd = toKstYmd(dt);
            const monthKey = ymd.slice(0, 7);
            for (const item of order.items) {
                const artId = item.artwork_id?._id?.toString();
                if (!artId || !artworkIdSet.has(artId)) continue;
                const amount = Number(item.price) || 0;
                totalRevenue += amount;
                if (order.status !== 'completed') {
                    pendingSettlement += amount;
                }
                rawTransactions.push({
                    id: `${order._id.toString()}-${artId}`,
                    orderNumber: order.order_number || order._id.toString().slice(-6).toUpperCase(),
                    artworkTitle: item.artwork_id?.title || '작품 정보 없음',
                    type: item.type,
                    buyer: `${maskName(order.user_id?.name || order.shipping_address?.recipient)} 고객`,
                    amount,
                    date: toKstDisplayDate(dt),
                    monthKey,
                    status: order.status === 'completed' ? '정산 확정 대상 (익월 10일)' : '진행 중 (정산 대기)',
                    sortTime: dt.getTime(),
                });
            }
        }

        // 정기 월 렌탈 2회차 이후 입금 내역 병합 (0번 인덱스는 초기 Order와 동일하므로 중복 제외)
        for (const sub of subscriptions) {
            const history = sub.deposit_history || [];
            const buyerName = `${maskName(sub.user_id?.name || sub.guest_name)} 고객`;
            const title = sub.artwork_id?.title || '작품 정보 없음';
            const subCode = `SUB-${sub._id.toString().slice(-6).toUpperCase()}`;
            for (let idx = 1; idx < history.length; idx++) {
                const dep = history[idx];
                const amount = Number(dep.amount) || 0;
                if (amount <= 0) continue;
                const dt = new Date(dep.date);
                const ymd = toKstYmd(dt);
                const monthKey = ymd.slice(0, 7);
                totalRevenue += amount;
                rawTransactions.push({
                    id: `${sub._id.toString()}-dep-${idx}`,
                    orderNumber: `${subCode} (${idx + 1}회차)`,
                    artworkTitle: title,
                    type: 'rental',
                    buyer: buyerName,
                    amount,
                    date: toKstDisplayDate(dt),
                    monthKey,
                    status: '정산 확정 대상 (익월 10일)',
                    sortTime: dt.getTime(),
                });
            }
        }

        rawTransactions.sort((a, b) => b.sortTime - a.sortTime);
        const transactions = rawTransactions.map((tx) => ({
            id: tx.id,
            orderNumber: tx.orderNumber,
            artworkTitle: tx.artworkTitle,
            type: tx.type,
            buyer: tx.buyer,
            amount: tx.amount,
            date: tx.date,
            monthKey: tx.monthKey,
            status: tx.status,
        }));

        return {
            success: true,
            partnerName: partnerDoc?.name || '',
            settlementBank: partnerDoc?.settlement_bank || null,
            summary: {
                totalRevenue,
                activeRentals,
                totalSalesCount: transactions.length,
                pendingSettlement,
            },
            transactions,
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

// 소셜 로그인 최초 가입자 1회성 필수 약관 동의 및 선택 연락처 저장
export async function completeSocialSignupTerms(data: {
    agreedTerms: boolean;
    agreedPrivacy: boolean;
    phone?: string;
}) {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        if (data.agreedTerms !== true || data.agreedPrivacy !== true) {
            return {
                success: false,
                error: '필수 이용약관 및 개인정보 수집·이용에 모두 동의해 주세요.',
            };
        }

        const agreedAt = new Date();
        const updateFields: Record<string, unknown> = {
            terms_agreed_at: agreedAt,
            privacy_agreed_at: agreedAt,
        };

        const cleanPhone = asCleanString(data.phone, 30);
        if (cleanPhone) {
            updateFields.phone = cleanPhone;
        }

        await User.findByIdAndUpdate(auth.user.id, { $set: updateFields });

        revalidatePath('/mypage');
        return { success: true };
    } catch (error: unknown) {
        console.error('completeSocialSignupTerms error:', error);
        return { success: false, error: getErrorMessage(error) };
    }
}

// 물류차량 파트너 신청 (로그인 본인 전용)
export async function applyForLogisticsPartner(data: {
    companyName: string;
    phone: string;
    vehicleType: string;
    vehicleNumber: string;
    serviceRegions: string[];
    hasLiftGate?: boolean;
    hasCargoInsurance?: boolean;
    bio?: string;
    agreedPrivacy?: boolean;
}) {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        if (data.agreedPrivacy !== true) {
            return { success: false, error: '개인정보 수집·이용에 동의해 주세요.' };
        }

        const companyName = asCleanString(data.companyName, 100);
        const phone = asCleanString(data.phone, 40);
        const vehicleType = asCleanString(data.vehicleType, 100);
        const vehicleNumber = asCleanString(data.vehicleNumber, 40);
        const bio = asCleanString(data.bio, 2000) || '';
        const regions = Array.isArray(data.serviceRegions)
            ? data.serviceRegions
                  .map((r) => asCleanString(r, 40))
                  .filter((r): r is string => Boolean(r))
            : [];

        if (!companyName || !phone || !vehicleType || !vehicleNumber) {
            return {
                success: false,
                error: '업체/기사명, 연락처, 차량 종류, 차량번호를 모두 입력해 주세요.',
            };
        }
        if (regions.length === 0) {
            return { success: false, error: '활동 권역을 최소 1개 이상 선택해 주세요.' };
        }

        const user = await User.findById(auth.user.id)
            .select('role status name')
            .lean<{ role: string; status?: string; name: string } | null>();
        if (!user) return { success: false, error: '사용자를 찾을 수 없습니다.' };
        if (user.role === 'partner') {
            return { success: false, error: '이미 파트너 권한을 가지고 있습니다.' };
        }
        if (user.status === 'pending') {
            return {
                success: false,
                error: '이미 파트너 입점 신청이 접수되어 심사 진행 중입니다.',
            };
        }

        await User.findByIdAndUpdate(
            auth.user.id,
            {
                $set: {
                    partnerType: 'logistics',
                    phone,
                    logistics_profile: {
                        companyName,
                        vehicleType,
                        vehicleNumber,
                        serviceRegions: regions,
                        hasLiftGate: Boolean(data.hasLiftGate),
                        hasCargoInsurance: Boolean(data.hasCargoInsurance),
                        bio,
                    },
                    status: 'pending',
                    privacy_agreed_at: new Date(),
                },
            },
            { runValidators: true }
        );

        await notifyAdmins({
            type: 'system',
            title: '신규 파트너(물류차량) 신청',
            message: `${companyName} (${vehicleType})님이 물류차량 파트너 등록을 신청했습니다.`,
            link: '/admin?tab=artists',
        });

        revalidatePath('/partner/join');
        revalidatePath('/mypage');
        revalidatePath('/admin');
        return { success: true };
    } catch (error: unknown) {
        console.error('applyForLogisticsPartner error:', error);
        return { success: false, error: getErrorMessage(error) };
    }
}
