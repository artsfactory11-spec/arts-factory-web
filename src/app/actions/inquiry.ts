'use server';

import dbConnect from "@/lib/mongodb";
import Inquiry from "@/models/Inquiry";
import { revalidatePath } from "next/cache";
import { notifyAdmins } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";
import {
    requireAdmin,
    isValidObjectId,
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
    message: vString({ max: 5000, label: '문의 내용' }),
};

export async function createInquiry(data: {
    name: string;
    email: string;
    phone: string;
    organization?: string;
    type: 'purchase' | 'rental' | 'general';
    artwork_id?: string;
    message?: string;
}) {
    try {
        const parsed = validateSchema(data, INQUIRY_SCHEMA);
        if (!parsed.ok) {
            return { success: false, error: parsed.error };
        }
        const { name, email, phone, organization, type, artwork_id: artworkId, message } = parsed.data;

        const rl = checkRateLimit(`inquiry:${email}`, 5, 5 * 60 * 1000);
        if (!rl.allowed) {
            return { success: false, error: `문의 요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.` };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        const inquiry = await Inquiry.create({
            name,
            email,
            phone,
            organization,
            type,
            artwork_id: artworkId,
            message,
            status: 'pending'
        });

        const typeLabel =
            type === 'purchase' ? '구매' : type === 'rental' ? '렌탈' : '일반/물류';

        await notifyAdmins({
            type: 'inquiry',
            title: `새로운 ${typeLabel} 문의가 접수되었습니다.`,
            message: `${name} 고객님으로부터 ${typeLabel} 문의가 도착했습니다.`,
            link: '/admin',
        });

        revalidatePath('/admin');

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
        return { success: true, inquiry: JSON.parse(JSON.stringify(inquiry)) };
    } catch (error: unknown) {
        console.error("Error updating inquiry status:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}
