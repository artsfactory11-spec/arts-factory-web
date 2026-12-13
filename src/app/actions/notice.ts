'use server';

import dbConnect from "@/lib/mongodb";
import Notice, { IBaseNotice } from "@/models/Notice";
import { revalidatePath } from "next/cache";
import {
    requireAdmin,
    requireSession,
    isValidObjectId,
    asCleanString,
    sanitizeSafeUrl,
    getErrorMessage,
} from "@/lib/auth-guards";

/**
 * 모든 공지사항 조회 (관리자 전용)
 */
export async function getNotices() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, notices: [] };

        const notices = await Notice.find({}).sort({ createdAt: -1 }).limit(200).lean();
        return { success: true, notices: JSON.parse(JSON.stringify(notices)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 현재 유효한 공지사항 조회 (사용자 공개용)
 */
export async function getActiveNotices() {
    try {
        await dbConnect();
        const now = new Date();
        // KST 오늘 날짜 기준(YYYY-MM-DD가 UTC 00:00:00으로 저장되므로 KST 당일 00:00~23:59 모두 노출되도록 보정)
        const kstYmd = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Seoul',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(now);
        const startOfTodayKstAsUtc = new Date(`${kstYmd}T00:00:00.000Z`);
        const endOfTodayKstAsUtc = new Date(`${kstYmd}T23:59:59.999Z`);

        const notices = await Notice.find({
            isActive: true,
            startDate: { $lte: endOfTodayKstAsUtc },
            endDate: { $gte: startOfTodayKstAsUtc },
        })
            .sort({ priority: -1, createdAt: -1 })
            .limit(50)
            .lean();

        return { success: true, notices: JSON.parse(JSON.stringify(notices)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 단일 공지사항 상세 조회
 */
export async function getNoticeById(id: string) {
    try {
        if (!isValidObjectId(id)) {
            return { success: false, error: "유효하지 않은 공지사항 ID입니다." };
        }

        await dbConnect();
        const notice = await Notice.findById(id).lean<{ isActive?: boolean } | null>();
        if (!notice) return { success: false, error: "공지사항을 찾을 수 없습니다." };

        if (!notice.isActive) {
            const auth = await requireSession();
            if (!auth.ok || auth.user.role !== 'admin') {
                return { success: false, error: "공지사항을 찾을 수 없습니다." };
            }
        }

        return { success: true, notice: JSON.parse(JSON.stringify(notice)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 공지사항 생성/수정 (관리자 전용)
 */
export async function upsertNotice(data: IBaseNotice) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const title = asCleanString(data.title, 300);
        const content = asCleanString(data.content, 50000);
        if (!title || !content) {
            return { success: false, error: "공지사항 제목과 내용은 필수입니다." };
        }

        const startDate = new Date(data.startDate);
        const endDate = new Date(data.endDate);
        if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
            return { success: false, error: "올바른 게시 기간을 입력해 주세요." };
        }
        // 종료일을 해당 일자의 끝(23:59:59.999)으로 정규화하여 당일 공지가 즉시 만료되지 않도록 보정
        if (
            endDate.getUTCHours() === 0 &&
            endDate.getUTCMinutes() === 0 &&
            endDate.getUTCSeconds() === 0
        ) {
            endDate.setUTCHours(23, 59, 59, 999);
        }
        if (endDate < startDate) {
            return { success: false, error: "종료일은 시작일 이후여야 합니다." };
        }

        const safeImages = Array.isArray(data.images)
            ? data.images
                  .map((img) => {
                      const safeUrl = sanitizeSafeUrl(img?.url);
                      const safePath = asCleanString(img?.path, 500) || '';
                      return safeUrl ? { url: safeUrl, path: safePath } : null;
                  })
                  .filter((img): img is { url: string; path: string } => Boolean(img))
            : [];

        const priority = Number.isFinite(Number(data.priority)) ? Number(data.priority) : 0;

        const payload = {
            title,
            content,
            images: safeImages,
            isActive: data.isActive !== undefined ? Boolean(data.isActive) : true,
            startDate,
            endDate,
            priority,
        };

        let notice;
        if (data._id) {
            if (!isValidObjectId(data._id)) {
                return { success: false, error: "유효하지 않은 공지사항 ID입니다." };
            }
            notice = await Notice.findByIdAndUpdate(
                data._id,
                { $set: payload },
                { new: true, runValidators: true }
            ).lean();
            if (!notice) {
                return { success: false, error: "수정할 공지사항을 찾을 수 없습니다." };
            }
        } else {
            notice = await Notice.create(payload);
        }

        revalidatePath('/admin');
        revalidatePath('/');
        revalidatePath('/magazine');

        return { success: true, notice: JSON.parse(JSON.stringify(notice)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 공지사항 삭제 (관리자 전용)
 */
export async function deleteNotice(id: string) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) {
            return { success: false, error: "유효하지 않은 공지사항 ID입니다." };
        }

        const deleted = await Notice.findByIdAndDelete(id).lean<{ images?: { path?: string }[] } | null>();
        if (!deleted) return { success: false, error: "공지사항을 찾을 수 없습니다." };

        const imagePaths = Array.isArray(deleted.images)
            ? deleted.images.map((img) => img.path).filter((p): p is string => Boolean(p))
            : [];

        revalidatePath('/admin');
        revalidatePath('/');
        revalidatePath('/magazine');
        return { success: true, imagePaths };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 공지사항 상태 토글 (관리자 전용)
 */
export async function toggleNoticeActive(id: string, isActive: boolean) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) {
            return { success: false, error: "유효하지 않은 공지사항 ID입니다." };
        }

        const updated = await Notice.findByIdAndUpdate(
            id,
            { isActive: Boolean(isActive) },
            { new: true, runValidators: true }
        );
        if (!updated) return { success: false, error: "공지사항을 찾을 수 없습니다." };

        revalidatePath('/admin');
        revalidatePath('/');
        revalidatePath('/magazine');
        return { success: true };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}
