'use server';

import dbConnect from "@/lib/mongodb";
import Magazine from "@/models/Magazine";
import { revalidatePath } from "next/cache";
import {
    requireAdmin,
    requireSession,
    isValidObjectId,
    asCleanString,
    sanitizeSafeUrl,
    getErrorMessage,
} from "@/lib/auth-guards";

export async function getMagazines() {
    try {
        await dbConnect();
        const magazines = await Magazine.find({ is_published: true })
            .sort({ createdAt: -1 })
            .limit(100)
            .lean();
        return { success: true, magazines: JSON.parse(JSON.stringify(magazines)) };
    } catch (error: unknown) {
        console.error("Failed to fetch magazines:", error);
        return { success: false, error: "매거진을 불러오는 데 실패했습니다." };
    }
}

export async function getAllMagazinesAdmin() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, magazines: [] };

        const magazines = await Magazine.find()
            .sort({ createdAt: -1 })
            .limit(200)
            .lean();
        return { success: true, magazines: JSON.parse(JSON.stringify(magazines)) };
    } catch (error: unknown) {
        console.error("Failed to fetch admin magazines:", error);
        return { success: false, error: "매거진 목록을 불러오는 데 실패했습니다." };
    }
}

export async function getMagazineById(id: string, options?: { incrementView?: boolean }) {
    try {
        if (!isValidObjectId(id)) {
            return { success: false, error: "유효하지 않은 매거진 ID입니다." };
        }

        await dbConnect();
        const magazine = await Magazine.findById(id).lean<{ is_published?: boolean } | null>();
        if (!magazine) return { success: false, error: "매거진을 찾을 수 없습니다." };

        if (!magazine.is_published) {
            const auth = await requireSession();
            if (!auth.ok || auth.user.role !== 'admin') {
                return { success: false, error: "매거진을 찾을 수 없습니다." };
            }
        }

        if (options?.incrementView) {
            await Magazine.findByIdAndUpdate(id, { $inc: { view_count: 1 } });
        }

        return { success: true, magazine: JSON.parse(JSON.stringify(magazine)) };
    } catch (error: unknown) {
        console.error("Failed to fetch magazine:", error);
        return { success: false, error: "매거진을 불러오는 데 실패했습니다." };
    }
}

export async function createMagazine(data: Record<string, unknown>) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const title = asCleanString(data.title, 300);
        const content = asCleanString(data.content, 100000);
        const thumbnail_url = sanitizeSafeUrl(data.thumbnail_url);

        if (!title || !content || !thumbnail_url) {
            return { success: false, error: "제목, 본문, 썸네일 이미지는 필수입니다." };
        }

        const allowedCategories = ['Notice', 'Interview', 'Story', 'Exhibition'];
        const rawCategory = asCleanString(data.category, 100);
        const category = rawCategory && allowedCategories.includes(rawCategory) ? rawCategory : 'Story';

        const magazine = await Magazine.create({
            title,
            category,
            author: asCleanString(data.author, 100) || 'Arts Factory Admin',
            thumbnail_url,
            thumbnail_storage_path: asCleanString(data.thumbnail_storage_path, 500) || '',
            content,
            is_published: data.is_published !== undefined ? Boolean(data.is_published) : true,
            isFeatured: Boolean(data.isFeatured),
        });

        revalidatePath('/');
        revalidatePath('/magazine');
        revalidatePath('/admin');
        return { success: true, magazine: JSON.parse(JSON.stringify(magazine)) };
    } catch (error: unknown) {
        console.error("Failed to create magazine:", error);
        return { success: false, error: getErrorMessage(error, "매거진 등록에 실패했습니다.") };
    }
}

export async function updateMagazine(id: string, data: Record<string, unknown>) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) {
            return { success: false, error: "유효하지 않은 매거진 ID입니다." };
        }

        const updateData: Record<string, unknown> = {};
        const title = asCleanString(data.title, 300);
        if (title) updateData.title = title;
        const subtitle = asCleanString(data.subtitle, 500);
        if (subtitle !== undefined) updateData.subtitle = subtitle;
        const category = asCleanString(data.category, 100);
        if (category) updateData.category = category;
        const author = asCleanString(data.author, 100);
        if (author) updateData.author = author;
        const content = asCleanString(data.content, 100000);
        if (content) updateData.content = content;
        if (data.thumbnail_url !== undefined) {
            const safeThumb = sanitizeSafeUrl(data.thumbnail_url);
            if (safeThumb) updateData.thumbnail_url = safeThumb;
        }
        if (data.thumbnail_storage_path !== undefined) {
            const pathVal = asCleanString(data.thumbnail_storage_path, 500);
            if (pathVal !== undefined) updateData.thumbnail_storage_path = pathVal;
        }
        if (Array.isArray(data.tags)) {
            updateData.tags = data.tags
                .map((t) => asCleanString(t, 50))
                .filter((t): t is string => Boolean(t));
        }
        if (typeof data.is_published === 'boolean') updateData.is_published = data.is_published;
        if (typeof data.isFeatured === 'boolean') updateData.isFeatured = data.isFeatured;

        const magazine = await Magazine.findByIdAndUpdate(
            id,
            { $set: updateData },
            { new: true, runValidators: true }
        ).lean();

        if (!magazine) return { success: false, error: "매거진을 찾을 수 없습니다." };

        revalidatePath('/');
        revalidatePath('/magazine');
        revalidatePath(`/magazine/${id}`);
        revalidatePath('/admin');
        return { success: true, magazine: JSON.parse(JSON.stringify(magazine)) };
    } catch (error: unknown) {
        console.error("Failed to update magazine:", error);
        return { success: false, error: getErrorMessage(error, "매거진 수정에 실패했습니다.") };
    }
}

export async function deleteMagazine(id: string) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) {
            return { success: false, error: "유효하지 않은 매거진 ID입니다." };
        }

        const deleted = await Magazine.findByIdAndDelete(id).lean<{ thumbnail_storage_path?: string } | null>();
        if (!deleted) return { success: false, error: "매거진을 찾을 수 없습니다." };

        revalidatePath('/');
        revalidatePath('/magazine');
        revalidatePath('/admin');
        return { success: true, storagePath: deleted.thumbnail_storage_path || '' };
    } catch (error: unknown) {
        console.error("Failed to delete magazine:", error);
        return { success: false, error: getErrorMessage(error, "매거진 삭제에 실패했습니다.") };
    }
}
