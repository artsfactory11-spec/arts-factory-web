'use server';

import dbConnect from "@/lib/mongodb";
import Inquiry from "@/models/Inquiry";
import Artwork from "@/models/Artwork";
import User from "@/models/User";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { notifyAdmins, createNotificationInternal } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import {
    requireAdmin,
    requirePartnerOrAdmin,
    isValidObjectId,
    asCleanString,
    getErrorMessage,
} from "@/lib/auth-guards";
import { validateSchema, vString, vEmail, vEnum, vObjectId } from "@/lib/validation";

const INQUIRY_SCHEMA = {
    name: vString({ required: true, max: 100, label: '성함' }),
    email: vEmail({ required: true, label: '이메일' }),
    phone: vString({ required: true, max: 40, label: '연락처' }),
    organization: vString({ max: 150, label: '소속' }),
    type: vEnum(['purchase', 'rental', 'general'] as const, { required: true, label: '문의 유형' }),
    artwork_id: vObjectId({ label: '작품 ID' }),
    artist_id: vObjectId({ label: '작가 ID' }),
    message: vString({ max: 5000, label: '문의 내용' }),
};

export async function createInquiry(data: {
    name: string;
    email: string;
    phone: string;
    organization?: string;
    type: 'purchase' | 'rental' | 'general';
    artwork_id?: string;
    artist_id?: string;
    message?: string;
}) {
    try {
        const parsed = validateSchema(data, INQUIRY_SCHEMA);
        if (!parsed.ok) {
            return { success: false, error: parsed.error };
        }
        const {
            name,
            email,
            phone,
            organization,
            type,
            artwork_id: artworkId,
            artist_id: explicitArtistId,
            message,
        } = parsed.data;

        const rl = checkRateLimit(`inquiry:${email}`, 5, 5 * 60 * 1000);
        if (!rl.allowed) {
            return { success: false, error: `문의 요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.` };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        const session = await getServerSession(authOptions);
        const validUserId =
            session?.user?.id && isValidObjectId(session.user.id) ? session.user.id : undefined;
        let resolvedArtistId = explicitArtistId;
        if (!resolvedArtistId && artworkId) {
            const art = await Artwork.findById(artworkId)
                .select('artist_id')
                .lean<{ artist_id?: { toString(): string } } | null>();
            if (art?.artist_id) {
                resolvedArtistId = art.artist_id.toString();
            }
        }

        const inquiry = await Inquiry.create({
            name,
            email,
            phone,
            organization,
            type,
            artwork_id: artworkId,
            artist_id: resolvedArtistId,
            user_id: validUserId,
            message,
            status: 'pending'
        });

        const typeLabel =
            type === 'purchase' ? '구매' : type === 'rental' ? '렌탈' : '일반/물류';

        await notifyAdmins({
            type: 'inquiry',
            title: `새로운 ${typeLabel} 문의가 접수되었습니다.`,
            message: `${name} 고객님으로부터 ${typeLabel} 문의가 도착했습니다.`,
            link: '/admin?tab=inquiries',
        });

        // 작가에게 고객 연락처/이름을 제외한 비식별 문의 접수 요약 알림 발송
        if (resolvedArtistId) {
            const isArtistCollab = !artworkId && type === 'general';
            const artistTypeLabel =
                type === 'purchase' ? '구매' : type === 'rental' ? '렌탈' : '협업·일반';
            await createNotificationInternal({
                recipient_id: resolvedArtistId,
                type: 'inquiry',
                title: isArtistCollab
                    ? '작가 협업·섭외 문의가 접수되었습니다.'
                    : `작품 ${artistTypeLabel} 문의가 접수되었습니다.`,
                message: isArtistCollab
                    ? '작가님께 협업·섭외 문의가 접수되어 전담 큐레이터가 상담을 진행 중입니다.'
                    : `작가님 작품에 대한 ${artistTypeLabel} 문의가 접수되어 전담 큐레이터가 상담을 진행 중입니다.`,
                link: '/partner',
            });
        }

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner');

        return { success: true, inquiry: JSON.parse(JSON.stringify(inquiry)) };
    } catch (error: unknown) {
        console.error("Error creating inquiry:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function getInquiries() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, inquiries: [] };

        const inquiries = await Inquiry.find({})
            .sort({ createdAt: -1 })
            .limit(300)
            .populate('artwork_id', 'title')
            .populate('artist_id', 'name')
            .lean();

        return { success: true, inquiries: JSON.parse(JSON.stringify(inquiries)) };
    } catch (error: unknown) {
        console.error("Error fetching inquiries:", error);
        return { success: false, error: getErrorMessage(error), inquiries: [] };
    }
}

export async function updateInquiryStatus(id: string, status: 'pending' | 'contacted' | 'completed') {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 문의 ID입니다." };
        if (!['pending', 'contacted', 'completed'].includes(status)) {
            return { success: false, error: "유효하지 않은 상태 값입니다." };
        }

        const inquiry = await Inquiry.findByIdAndUpdate(
            id,
            { status },
            { new: true, runValidators: true }
        ).lean();

        if (!inquiry) return { success: false, error: "문의를 찾을 수 없습니다." };

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner');
        return { success: true, inquiry: JSON.parse(JSON.stringify(inquiry)) };
    } catch (error: unknown) {
        console.error("Error updating inquiry status:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function replyToInquiry(
    id: string,
    payload: {
        admin_reply: string;
        internal_note?: string;
        status?: 'pending' | 'contacted' | 'completed';
    }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: "유효하지 않은 문의 ID입니다." };

        const replyText = asCleanString(payload.admin_reply, 5000) ?? '';
        const internalNote = asCleanString(payload.internal_note, 3000) ?? '';
        const nextStatus =
            payload.status && ['pending', 'contacted', 'completed'].includes(payload.status)
                ? payload.status
                : replyText
                ? 'completed'
                : undefined;

        const updateData: Record<string, unknown> = {
            admin_reply: replyText,
            internal_note: internalNote,
        };
        if (replyText) {
            updateData.replied_at = new Date();
            updateData.replied_by = auth.user.name || auth.user.email || '관리자';
        }
        if (nextStatus) {
            updateData.status = nextStatus;
        }

        const updated = await Inquiry.findByIdAndUpdate(
            id,
            { $set: updateData },
            { new: true, runValidators: true }
        )
            .populate('artwork_id', 'title')
            .populate('artist_id', 'name')
            .lean<{
                _id: { toString(): string };
                user_id?: { toString(): string } | null;
                email?: string;
                admin_reply?: string;
                replied_at?: Date;
                replied_by?: string;
                internal_note?: string;
                status: 'pending' | 'contacted' | 'completed';
            } | null>();

        if (!updated) return { success: false, error: "문의를 찾을 수 없습니다." };

        // 답변이 작성된 경우 해당 고객 계정이 있으면 사이트 내 알림 발송
        if (replyText) {
            let recipientId = updated.user_id?.toString();
            if (!recipientId && updated.email) {
                const matchedUser = await User.findOne({ email: updated.email.toLowerCase(), isDeleted: { $ne: true } })
                    .select('_id')
                    .lean<{ _id: { toString(): string } } | null>();
                recipientId = matchedUser?._id.toString();
            }
            if (recipientId) {
                await createNotificationInternal({
                    recipient_id: recipientId,
                    type: 'inquiry',
                    title: '1:1 문의에 관리자 답변이 등록되었습니다.',
                    message: replyText.length > 60 ? `${replyText.slice(0, 60)}...` : replyText,
                    link: '/mypage#inquiries',
                });
            }
        }

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner');
        return { success: true, inquiry: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        console.error("Error replying to inquiry:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 파트너(작가) 본인 작품/계정 관련 문의 요약 조회 (고객 연락처·이메일·실명 완전 비공개)
 */
export async function getPartnerInquirySummary(partnerId?: string) {
    try {
        const auth = await requirePartnerOrAdmin();
        if (!auth.ok) return { success: false, error: auth.error, inquiries: [] };

        const targetId =
            auth.user.role === 'admin' && partnerId && isValidObjectId(partnerId)
                ? partnerId
                : auth.user.id;

        const myArtworks = await Artwork.find({ artist_id: targetId })
            .select('_id')
            .lean<{ _id: unknown }[]>();
        const artworkIds = myArtworks.map((a) => a._id);

        const orConditions: Record<string, unknown>[] = [{ artist_id: targetId }];
        if (artworkIds.length > 0) {
            orConditions.push({ artwork_id: { $in: artworkIds } });
        }

        const [rawInquiries, totalCount] = await Promise.all([
            Inquiry.find({ $or: orConditions })
                .select('type status artwork_id createdAt')
                .populate('artwork_id', 'title')
                .sort({ createdAt: -1 })
                .limit(50)
                .lean<{
                    _id: { toString(): string };
                    type: 'purchase' | 'rental' | 'general';
                    status: 'pending' | 'contacted' | 'completed';
                    artwork_id?: { title?: string } | null;
                    createdAt: Date;
                }[]>(),
            Inquiry.countDocuments({ $or: orConditions }),
        ]);

        const safeSummary = rawInquiries.map((inq) => ({
            id: inq._id.toString(),
            type: inq.type,
            status: inq.status,
            artworkTitle: inq.artwork_id?.title || '작가 협업 · 일반 문의',
            createdAt: new Date(inq.createdAt).toISOString(),
        }));

        return { success: true, inquiries: safeSummary, totalCount };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error), inquiries: [] };
    }
}
