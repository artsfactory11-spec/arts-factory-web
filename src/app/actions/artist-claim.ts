'use server';

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import mongoose from 'mongoose';
import { revalidatePath } from 'next/cache';
import dbConnect from '@/lib/mongodb';
import User, { type IOAuthAccount, type IUser } from '@/models/User';
import ArtistClaimToken from '@/models/ArtistClaimToken';
import Artwork from '@/models/Artwork';
import Inquiry from '@/models/Inquiry';
import LogisticsQuote from '@/models/LogisticsQuote';
import MagazineComment from '@/models/MagazineComment';
import Notification from '@/models/Notification';
import Order from '@/models/Order';
import Subscription from '@/models/Subscription';
import {
    requireAdmin,
    requireSession,
    isValidObjectId,
    asCleanString,
    getErrorMessage,
} from '@/lib/auth-guards';
import { checkRateLimit } from '@/lib/rate-limit';
import { notifyAdmins } from '@/lib/notifications';

const CLAIM_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000; // 7일

function hashClaimToken(rawToken: string): string {
    return crypto.createHash('sha256').update(rawToken).digest('hex');
}

function isVirtualInternalEmail(email?: string | null): boolean {
    if (!email) return false;
    return email.trim().toLowerCase().endsWith('@artsfactory.internal');
}

function getBaseUrl(): string {
    const raw =
        process.env.NEXT_PUBLIC_BASE_URL ||
        process.env.NEXTAUTH_URL ||
        'https://www.artsfactory.co.kr';
    return raw.replace(/\/+$/, '');
}

export interface MergeSummary {
    targetId: string;
    sourceId: string;
    targetName: string;
    targetEmail: string;
    sourceName: string;
    sourceEmail: string;
    inheritedRealEmail: string | null;
    movedArtworks: number;
    movedOrders: number;
    movedInquiries: number;
}

export interface MergeCandidateUser {
    _id: string;
    name: string;
    email: string;
    phone: string;
    role: 'user' | 'partner';
    status: string;
    partnerType: 'artist' | 'logistics' | null;
    isVirtualEmail: boolean;
    artworkCount: number;
    providers: string[];
    createdAt: string;
}

export interface ArtistClaimPreview {
    artistId: string;
    name: string;
    artist_specialty: string;
    avatar_url: string;
    isVirtualEmail: boolean;
    artworkCount: number;
    sampleArtworks: {
        _id: string;
        title: string;
        imageUrl: string;
    }[];
    expiresAt: string;
}

interface RawUserForMerge extends Omit<IUser, '_id'> {
    _id: mongoose.Types.ObjectId;
    password?: string;
}

async function mergeUserIntoTargetInternal(
    targetId: string,
    sourceId: string
): Promise<{ ok: true; summary: MergeSummary } | { ok: false; error: string }> {
    if (!isValidObjectId(targetId) || !isValidObjectId(sourceId)) {
        return { ok: false, error: '유효하지 않은 계정 ID입니다.' };
    }
    if (targetId === sourceId) {
        return { ok: false, error: '서로 다른 두 계정을 선택해 주세요.' };
    }

    const conn = await dbConnect();
    if (!conn) return { ok: false, error: '데이터베이스 연결에 실패했습니다.' };

    const [targetUser, sourceUser] = await Promise.all([
        User.findById(targetId).select('+password').lean<RawUserForMerge | null>(),
        User.findById(sourceId).select('+password').lean<RawUserForMerge | null>(),
    ]);

    if (!targetUser || targetUser.isDeleted) {
        return { ok: false, error: '유지할 대표 계정을 찾을 수 없거나 이미 삭제된 계정입니다.' };
    }
    if (!sourceUser || sourceUser.isDeleted) {
        return { ok: false, error: '흡수할 계정을 찾을 수 없거나 이미 삭제된 계정입니다.' };
    }
    if (targetUser.role === 'admin' || sourceUser.role === 'admin') {
        return { ok: false, error: '관리자 계정은 병합할 수 없습니다.' };
    }

    const targetIsVirtual = isVirtualInternalEmail(targetUser.email);
    const sourceIsVirtual = isVirtualInternalEmail(sourceUser.email);

    let nextEmail = targetUser.email;
    let inheritedRealEmail: string | null = null;
    if (targetIsVirtual && !sourceIsVirtual && sourceUser.email) {
        nextEmail = sourceUser.email.toLowerCase();
        inheritedRealEmail = nextEmail;
    }

    // OAuth 계정 중복 제거 병합
    const mergedOAuthMap = new Map<string, IOAuthAccount>();
    const addOAuth = (acc?: IOAuthAccount) => {
        if (!acc?.provider || !acc?.providerAccountId) return;
        const key = `${acc.provider}:${acc.providerAccountId}`;
        if (!mergedOAuthMap.has(key)) {
            mergedOAuthMap.set(key, {
                provider: acc.provider,
                providerAccountId: acc.providerAccountId,
                email: acc.email,
                connectedAt: acc.connectedAt || new Date(),
            });
        }
    };
    (targetUser.oauthAccounts || []).forEach(addOAuth);
    (sourceUser.oauthAccounts || []).forEach(addOAuth);

    // 위시리스트 중복 제거 병합
    const wishlistIds = new Set<string>();
    (targetUser.wishlist || []).forEach((id) => wishlistIds.add(id.toString()));
    (sourceUser.wishlist || []).forEach((id) => wishlistIds.add(id.toString()));
    const mergedWishlist = Array.from(wishlistIds)
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
        .map((id) => new mongoose.Types.ObjectId(id));

    const updateSet: Record<string, unknown> = {
        email: nextEmail,
        oauthAccounts: Array.from(mergedOAuthMap.values()),
        wishlist: mergedWishlist,
    };

    // 비밀번호 상속 (대표 계정에 비밀번호가 없거나 가상 이메일을 실제 계정으로 전환할 때)
    if (sourceUser.password && (!targetUser.password || Boolean(inheritedRealEmail))) {
        updateSet.password = sourceUser.password;
        updateSet.mustChangePassword = false;
    }

    // 인증·약관 일시 보완
    if (!targetUser.emailVerified && sourceUser.emailVerified) {
        updateSet.emailVerified = sourceUser.emailVerified;
    }
    if (!targetUser.terms_agreed_at && sourceUser.terms_agreed_at) {
        updateSet.terms_agreed_at = sourceUser.terms_agreed_at;
    }
    if (!targetUser.privacy_agreed_at && sourceUser.privacy_agreed_at) {
        updateSet.privacy_agreed_at = sourceUser.privacy_agreed_at;
    }

    // 대표 계정에 비어 있는 프로필·연락처·정산 정보 보완
    const fillableStringFields = [
        'phone',
        'address',
        'detailAddress',
        'zipCode',
        'avatar_url',
        'signature_url',
        'artist_specialty',
        'artist_bio',
        'activity_region',
        'activity_material',
        'activity_exhibitions',
        'instagram_url',
        'youtube_url',
        'blog_url',
        'tiktok_url',
    ] as const;

    for (const field of fillableStringFields) {
        const currentVal = targetUser[field];
        const sourceVal = sourceUser[field];
        if ((!currentVal || String(currentVal).trim() === '') && sourceVal && String(sourceVal).trim() !== '') {
            updateSet[field] = sourceVal;
        }
    }

    if (!targetUser.settlement_bank?.accountNumber && sourceUser.settlement_bank?.accountNumber) {
        updateSet.settlement_bank = sourceUser.settlement_bank;
    }

    if (!targetUser.logistics_profile?.vehicleNumber && sourceUser.logistics_profile?.vehicleNumber) {
        updateSet.logistics_profile = sourceUser.logistics_profile;
    }

    // 소스 계정이 승인된 파트너였고 타깃이 일반 회원이면 파트너 권한 승격
    if (sourceUser.role === 'partner' && sourceUser.status === 'approved' && targetUser.role !== 'partner') {
        updateSet.role = 'partner';
        updateSet.status = 'approved';
        updateSet.isApproved = true;
        updateSet.partnerType = sourceUser.partnerType || 'artist';
    }

    const sourceObjId = new mongoose.Types.ObjectId(sourceId);
    const targetObjId = new mongoose.Types.ObjectId(targetId);

    // 1) 유니크 이메일 충돌 방지를 위해 source 계정을 먼저 소프트 삭제하고 이메일을 격리
    await User.findByIdAndUpdate(sourceObjId, {
        $set: {
            isDeleted: true,
            deletedAt: new Date(),
            email: `merged_${sourceId}_${Date.now()}@artsfactory.internal`,
            oauthAccounts: [],
            isSpotlight: false,
        },
    });

    // 2) target 계정에 병합된 로그인 수단·프로필 반영
    await User.findByIdAndUpdate(targetObjId, { $set: updateSet });

    // 3) 모든 참조 컬렉션의 ObjectId를 target으로 일괄 이관
    const [
        artworkRes,
        inquiryArtistRes,
        inquiryUserRes,
        ,
        ,
        ,
        ,
        ,
        orderUserRes,
        ,
        ,
        ,
    ] = await Promise.all([
        Artwork.updateMany({ artist_id: sourceObjId }, { $set: { artist_id: targetObjId } }),
        Inquiry.updateMany({ artist_id: sourceObjId }, { $set: { artist_id: targetObjId } }),
        Inquiry.updateMany({ user_id: sourceObjId }, { $set: { user_id: targetObjId } }),
        LogisticsQuote.updateMany({ user_id: sourceObjId }, { $set: { user_id: targetObjId } }),
        LogisticsQuote.updateMany(
            { 'dispatch.assigned_partner_id': sourceObjId },
            { $set: { 'dispatch.assigned_partner_id': targetObjId } }
        ),
        MagazineComment.updateMany({ user_id: sourceObjId }, { $set: { user_id: targetObjId } }),
        Notification.updateMany({ recipient_id: sourceObjId }, { $set: { recipient_id: targetObjId } }),
        Notification.updateMany({ sender_id: sourceObjId }, { $set: { sender_id: targetObjId } }),
        Order.updateMany({ user_id: sourceObjId }, { $set: { user_id: targetObjId } }),
        Order.updateMany({ confirmed_by: sourceObjId }, { $set: { confirmed_by: targetObjId } }),
        Subscription.updateMany({ user_id: sourceObjId }, { $set: { user_id: targetObjId } }),
        ArtistClaimToken.deleteMany({ artistId: sourceObjId }),
    ]);

    return {
        ok: true,
        summary: {
            targetId,
            sourceId,
            targetName: targetUser.name,
            targetEmail: nextEmail,
            sourceName: sourceUser.name,
            sourceEmail: sourceUser.email,
            inheritedRealEmail,
            movedArtworks: artworkRes.modifiedCount || 0,
            movedOrders: orderUserRes.modifiedCount || 0,
            movedInquiries: (inquiryArtistRes.modifiedCount || 0) + (inquiryUserRes.modifiedCount || 0),
        },
    };
}

/**
 * 관리자 전용: 작가 전용 1회용 계정 연결(초대) 링크 발급 (7일 유효)
 */
export async function issueArtistClaimLink(artistId: string): Promise<{
    success: boolean;
    error?: string;
    claimUrl?: string;
    artistName?: string;
    artistEmail?: string;
    artworkCount?: number;
    expiresAt?: string;
}> {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(artistId)) {
            return { success: false, error: '유효하지 않은 작가 ID입니다.' };
        }

        const artist = await User.findOne({
            _id: artistId,
            role: 'partner',
            isDeleted: { $ne: true },
        })
            .select('_id name email partnerType')
            .lean<{ _id: mongoose.Types.ObjectId; name: string; email: string; partnerType?: string | null } | null>();

        if (!artist) {
            return { success: false, error: '유효한 작가(파트너) 계정을 찾을 수 없습니다.' };
        }

        const rawToken = crypto.randomBytes(32).toString('hex');
        const tokenHash = hashClaimToken(rawToken);
        const expiresAt = new Date(Date.now() + CLAIM_TOKEN_TTL_MS);

        await ArtistClaimToken.findOneAndUpdate(
            { artistId: artist._id },
            {
                $set: {
                    tokenHash,
                    createdBy: new mongoose.Types.ObjectId(auth.user.id),
                    expiresAt,
                    usedAt: null,
                },
            },
            { upsert: true, new: true }
        );

        const artworkCount = await Artwork.countDocuments({
            artist_id: artist._id,
            isDeleted: { $ne: true },
        });

        const claimUrl = `${getBaseUrl()}/partner/claim/${rawToken}`;

        return {
            success: true,
            claimUrl,
            artistName: artist.name,
            artistEmail: artist.email,
            artworkCount,
            expiresAt: expiresAt.toISOString(),
        };
    } catch (error: unknown) {
        console.error('Issue Artist Claim Link Error:', error);
        return { success: false, error: getErrorMessage(error, '초대 링크 발급에 실패했습니다.') };
    }
}

/**
 * 관리자 전용: 계정 병합 대상 후보 목록 조회 (작품 수·연동 소셜 포함)
 */
export async function getMergeCandidateUsers(): Promise<{
    success: boolean;
    error?: string;
    users: MergeCandidateUser[];
}> {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, users: [] };

        const [users, artworkCounts] = await Promise.all([
            User.find({
                role: { $ne: 'admin' },
                isDeleted: { $ne: true },
            })
                .select('_id name email phone role status partnerType createdAt oauthAccounts')
                .sort({ createdAt: -1 })
                .limit(500)
                .lean<
                    {
                        _id: mongoose.Types.ObjectId;
                        name: string;
                        email: string;
                        phone?: string;
                        role: 'user' | 'partner';
                        status: string;
                        partnerType?: 'artist' | 'logistics' | null;
                        createdAt?: Date;
                        oauthAccounts?: { provider: string }[];
                    }[]
                >(),
            Artwork.aggregate<{ _id: mongoose.Types.ObjectId; count: number }>([
                { $match: { isDeleted: { $ne: true } } },
                { $group: { _id: '$artist_id', count: { $sum: 1 } } },
            ]),
        ]);

        const countMap = new Map<string, number>();
        artworkCounts.forEach((row) => {
            if (row._id) countMap.set(row._id.toString(), row.count);
        });

        const list: MergeCandidateUser[] = (users || []).map((u) => {
            const idStr = u._id.toString();
            return {
                _id: idStr,
                name: u.name || '',
                email: u.email || '',
                phone: u.phone || '',
                role: u.role === 'partner' ? 'partner' : 'user',
                status: u.status || 'none',
                partnerType: u.partnerType || null,
                isVirtualEmail: isVirtualInternalEmail(u.email),
                artworkCount: countMap.get(idStr) || 0,
                providers: Array.isArray(u.oauthAccounts)
                    ? u.oauthAccounts.map((a) => a.provider).filter(Boolean)
                    : [],
                createdAt:
                    u.createdAt instanceof Date ? u.createdAt.toISOString() : new Date().toISOString(),
            };
        });

        return { success: true, users: list };
    } catch (error: unknown) {
        console.error('Get Merge Candidate Users Error:', error);
        return { success: false, error: getErrorMessage(error), users: [] };
    }
}

/**
 * 관리자 전용: 두 계정을 대표 계정(targetId)으로 병합
 */
export async function mergeAccountsAdmin(
    targetId: string,
    sourceId: string
): Promise<{ success: boolean; error?: string; summary?: MergeSummary }> {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const result = await mergeUserIntoTargetInternal(targetId, sourceId);
        if (!result.ok) {
            return { success: false, error: result.error };
        }

        revalidatePath('/admin');
        revalidatePath('/artists');
        revalidatePath(`/artists/${targetId}`);
        revalidatePath('/gallery');
        revalidatePath('/partner');
        revalidatePath('/mypage');

        return { success: true, summary: result.summary };
    } catch (error: unknown) {
        console.error('Merge Accounts Admin Error:', error);
        return { success: false, error: getErrorMessage(error, '계정 병합 중 오류가 발생했습니다.') };
    }
}

/**
 * 공개(토큰 검증): 작가 계정 연결 초대 페이지 미리보기
 */
export async function getArtistClaimPreview(rawToken: string): Promise<{
    success: boolean;
    error?: string;
    reason?: 'invalid' | 'expired' | 'used' | 'not_found';
    preview?: ArtistClaimPreview;
}> {
    try {
        const cleanToken = typeof rawToken === 'string' ? rawToken.trim().toLowerCase() : '';
        if (!/^[a-f0-9]{64}$/.test(cleanToken)) {
            return { success: false, reason: 'invalid', error: '유효하지 않은 초대 링크입니다.' };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const tokenHash = hashClaimToken(cleanToken);
        const tokenDoc = await ArtistClaimToken.findOne({ tokenHash }).lean<{
            _id: mongoose.Types.ObjectId;
            artistId: mongoose.Types.ObjectId;
            expiresAt: Date;
            usedAt?: Date | null;
        } | null>();

        if (!tokenDoc) {
            return { success: false, reason: 'invalid', error: '유효하지 않거나 만료된 초대 링크입니다.' };
        }
        if (tokenDoc.usedAt) {
            return { success: false, reason: 'used', error: '이미 계정 연결이 완료된 초대 링크입니다.' };
        }
        if (new Date(tokenDoc.expiresAt).getTime() <= Date.now()) {
            return { success: false, reason: 'expired', error: '유효기간(7일)이 만료된 초대 링크입니다. 관리자에게 재발급을 요청해 주세요.' };
        }

        const artist = await User.findOne({
            _id: tokenDoc.artistId,
            isDeleted: { $ne: true },
        })
            .select('_id name email artist_specialty avatar_url')
            .lean<{
                _id: mongoose.Types.ObjectId;
                name: string;
                email: string;
                artist_specialty?: string;
                avatar_url?: string;
            } | null>();

        if (!artist) {
            return { success: false, reason: 'not_found', error: '대상 작가 계정을 찾을 수 없습니다.' };
        }

        const [artworkCount, sampleDocs] = await Promise.all([
            Artwork.countDocuments({ artist_id: artist._id, isDeleted: { $ne: true } }),
            Artwork.find({ artist_id: artist._id, isDeleted: { $ne: true } })
                .select('_id title firebase_image_url')
                .sort({ createdAt: -1 })
                .limit(4)
                .lean<{ _id: mongoose.Types.ObjectId; title: string; firebase_image_url: string }[]>(),
        ]);

        return {
            success: true,
            preview: {
                artistId: artist._id.toString(),
                name: artist.name,
                artist_specialty: artist.artist_specialty || '',
                avatar_url: artist.avatar_url || '',
                isVirtualEmail: isVirtualInternalEmail(artist.email),
                artworkCount,
                sampleArtworks: (sampleDocs || []).map((a) => ({
                    _id: a._id.toString(),
                    title: a.title,
                    imageUrl: a.firebase_image_url,
                })),
                expiresAt: new Date(tokenDoc.expiresAt).toISOString(),
            },
        };
    } catch (error: unknown) {
        console.error('Get Artist Claim Preview Error:', error);
        return { success: false, error: getErrorMessage(error, '초대 정보를 불러오지 못했습니다.') };
    }
}

/**
 * 로그인된 현재 세션 계정(소셜·일반)을 초대 대상 작가 계정으로 연결(병합)
 */
export async function claimArtistWithCurrentSession(
    rawToken: string,
    agreedTerms: boolean
): Promise<{
    success: boolean;
    error?: string;
    artistName?: string;
    email?: string;
    alreadyLinked?: boolean;
}> {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        if (auth.user.role === 'admin') {
            return {
                success: false,
                error: '관리자 계정으로는 작가 연결을 진행할 수 없습니다. 로그아웃 후 작가님 본인 계정으로 진행해 주세요.',
            };
        }

        const cleanToken = typeof rawToken === 'string' ? rawToken.trim().toLowerCase() : '';
        if (!/^[a-f0-9]{64}$/.test(cleanToken)) {
            return { success: false, error: '유효하지 않은 초대 링크입니다.' };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const tokenHash = hashClaimToken(cleanToken);
        const tokenDoc = await ArtistClaimToken.findOne({
            tokenHash,
            usedAt: null,
            expiresAt: { $gt: new Date() },
        }).lean<{ _id: mongoose.Types.ObjectId; artistId: mongoose.Types.ObjectId } | null>();

        if (!tokenDoc) {
            return { success: false, error: '유효하지 않거나 이미 사용·만료된 초대 링크입니다.' };
        }

        const sessionUser = await User.findById(auth.user.id)
            .select('terms_agreed_at email name')
            .lean<{ terms_agreed_at?: Date; email: string; name: string } | null>();
        if (!sessionUser) {
            return { success: false, error: '로그인된 회원 정보를 찾을 수 없습니다.' };
        }
        if (!sessionUser.terms_agreed_at && !agreedTerms) {
            return { success: false, error: '서비스 이용약관 및 개인정보처리방침에 동의해 주세요.' };
        }

        const artistId = tokenDoc.artistId.toString();
        if (auth.user.id === artistId) {
            await ArtistClaimToken.updateOne({ _id: tokenDoc._id }, { $set: { usedAt: new Date() } });
            return {
                success: true,
                alreadyLinked: true,
                artistName: sessionUser.name,
                email: sessionUser.email,
            };
        }

        const merged = await mergeUserIntoTargetInternal(artistId, auth.user.id);
        if (!merged.ok) {
            return { success: false, error: merged.error };
        }

        // 약관 동의 일시 보완 & 토큰 1회 사용 완료 처리
        const now = new Date();
        await Promise.all([
            User.findByIdAndUpdate(artistId, {
                $set: {
                    terms_agreed_at: now,
                    privacy_agreed_at: now,
                },
            }),
            ArtistClaimToken.updateOne({ _id: tokenDoc._id }, { $set: { usedAt: now } }),
        ]);

        await notifyAdmins({
            type: 'system',
            title: `${merged.summary.targetName} 작가님이 본인 계정 연결을 완료했습니다.`,
            message: `연결 계정: ${merged.summary.targetEmail} (초대 링크 사용 완료)`,
            link: '/admin?tab=artists',
        });

        revalidatePath('/admin');
        revalidatePath('/partner');
        revalidatePath('/mypage');
        revalidatePath(`/artists/${artistId}`);

        return {
            success: true,
            artistName: merged.summary.targetName,
            email: merged.summary.targetEmail,
        };
    } catch (error: unknown) {
        console.error('Claim Artist With Session Error:', error);
        return { success: false, error: getErrorMessage(error, '계정 연결 중 오류가 발생했습니다.') };
    }
}

/**
 * 비로그인 상태에서 이메일+비밀번호를 직접 설정해 작가 계정 인수
 */
export async function claimArtistWithEmailPassword(
    rawToken: string,
    payload: {
        email: string;
        password: string;
        phone?: string;
        agreedTerms: boolean;
    }
): Promise<{
    success: boolean;
    error?: string;
    artistName?: string;
    email?: string;
}> {
    try {
        const cleanToken = typeof rawToken === 'string' ? rawToken.trim().toLowerCase() : '';
        if (!/^[a-f0-9]{64}$/.test(cleanToken)) {
            return { success: false, error: '유효하지 않은 초대 링크입니다.' };
        }

        const tokenHash = hashClaimToken(cleanToken);
        const rl = checkRateLimit(`claim_email:${tokenHash.slice(0, 12)}`, 10, 10 * 60 * 1000);
        if (!rl.allowed) {
            return {
                success: false,
                error: `요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.`,
            };
        }

        if (!payload.agreedTerms) {
            return { success: false, error: '서비스 이용약관 및 개인정보처리방침에 동의해 주세요.' };
        }

        const email = (asCleanString(payload.email, 200) || '').toLowerCase();
        const password = typeof payload.password === 'string' ? payload.password : '';
        const phone = asCleanString(payload.phone, 40) || '';

        if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || isVirtualInternalEmail(email)) {
            return { success: false, error: '올바른 실제 이메일 주소를 입력해 주세요.' };
        }
        if (password.length < 8) {
            return { success: false, error: '비밀번호는 최소 8자 이상으로 설정해 주세요.' };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const tokenDoc = await ArtistClaimToken.findOne({
            tokenHash,
            usedAt: null,
            expiresAt: { $gt: new Date() },
        }).lean<{ _id: mongoose.Types.ObjectId; artistId: mongoose.Types.ObjectId } | null>();

        if (!tokenDoc) {
            return { success: false, error: '유효하지 않거나 이미 사용·만료된 초대 링크입니다.' };
        }

        const duplicateUser = await User.findOne({
            email,
            _id: { $ne: tokenDoc.artistId },
        })
            .select('_id isDeleted')
            .lean<{ _id: mongoose.Types.ObjectId; isDeleted?: boolean } | null>();

        if (duplicateUser) {
            return {
                success: false,
                error: duplicateUser.isDeleted
                    ? '이전에 탈퇴/병합된 이메일입니다. 다른 이메일을 사용해 주세요.'
                    : '이미 가입된 이메일입니다. 위에서 해당 계정으로 먼저 로그인한 뒤 연결 버튼을 눌러주세요.',
            };
        }

        const hashedPassword = await bcrypt.hash(password, 12);
        const now = new Date();
        const updateSet: Record<string, unknown> = {
            email,
            password: hashedPassword,
            emailVerified: now,
            mustChangePassword: false,
            terms_agreed_at: now,
            privacy_agreed_at: now,
        };
        if (phone) {
            updateSet.phone = phone;
        }

        const updatedArtist = await User.findOneAndUpdate(
            { _id: tokenDoc.artistId, isDeleted: { $ne: true } },
            { $set: updateSet },
            { new: true }
        )
            .select('name email')
            .lean<{ name: string; email: string } | null>();

        if (!updatedArtist) {
            return { success: false, error: '대상 작가 계정을 찾을 수 없습니다.' };
        }

        await ArtistClaimToken.updateOne({ _id: tokenDoc._id }, { $set: { usedAt: now } });

        await notifyAdmins({
            type: 'system',
            title: `${updatedArtist.name} 작가님이 이메일·비밀번호 연결을 완료했습니다.`,
            message: `연결 이메일: ${updatedArtist.email} (초대 링크 사용 완료)`,
            link: '/admin?tab=artists',
        });

        revalidatePath('/admin');
        revalidatePath('/partner');
        revalidatePath('/mypage');
        revalidatePath(`/artists/${tokenDoc.artistId.toString()}`);

        return {
            success: true,
            artistName: updatedArtist.name,
            email: updatedArtist.email,
        };
    } catch (error: unknown) {
        console.error('Claim Artist With Email Error:', error);
        const errCode = (error as { code?: number })?.code;
        if (errCode === 11000) {
            return {
                success: false,
                error: '이미 사용 중인 이메일입니다. 다른 이메일을 입력하거나 해당 계정으로 먼저 로그인해 주세요.',
            };
        }
        return { success: false, error: getErrorMessage(error, '계정 설정에 실패했습니다.') };
    }
}
