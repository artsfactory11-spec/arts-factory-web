'use server';

import dbConnect from "@/lib/mongodb";
import Magazine from "@/models/Magazine";
import MagazineComment from "@/models/MagazineComment";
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
            .select('-liked_keys')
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
        const magazine = await Magazine.findById(id)
            .select('-liked_keys')
            .lean<{ is_published?: boolean } | null>();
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

const MAX_MAGAZINE_PAGES = 40;

interface CleanMagazinePage {
    url: string;
    storagePath: string;
    caption: string;
}

function sanitizePages(rawPages: unknown): CleanMagazinePage[] {
    if (!Array.isArray(rawPages)) return [];
    const cleaned: CleanMagazinePage[] = [];
    for (const item of rawPages) {
        if (cleaned.length >= MAX_MAGAZINE_PAGES) break;
        if (!item || typeof item !== 'object') continue;
        const rec = item as Record<string, unknown>;
        const url = sanitizeSafeUrl(rec.url);
        if (!url) continue;
        const storagePath = asCleanString(rec.storagePath, 500) || '';
        const caption = asCleanString(rec.caption, 300) || '';
        cleaned.push({ url, storagePath, caption });
    }
    return cleaned;
}

export async function createMagazine(data: Record<string, unknown>) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const title = asCleanString(data.title, 300);
        const rawLayout = asCleanString(data.layoutType, 30);
        const layoutType: 'article' | 'image_magazine' =
            rawLayout === 'image_magazine' ? 'image_magazine' : 'article';
        const rawViewMode = asCleanString(data.defaultViewMode, 20);
        const defaultViewMode: 'vertical' | 'slide' =
            rawViewMode === 'slide' ? 'slide' : 'vertical';
        const summary = asCleanString(data.summary, 500) || '';
        const content = asCleanString(data.content, 100000) || '';
        const pages = sanitizePages(data.pages);

        let thumbnail_url = sanitizeSafeUrl(data.thumbnail_url) || '';
        let thumbnail_storage_path = asCleanString(data.thumbnail_storage_path, 500) || '';

        if (layoutType === 'image_magazine') {
            if (!title) {
                return { success: false, error: "매거진 제목을 입력해주세요." };
            }
            if (pages.length === 0) {
                return { success: false, error: "이미지 매거진은 최소 1장 이상의 페이지 이미지가 필요합니다." };
            }
            if (!thumbnail_url) {
                thumbnail_url = pages[0].url;
                thumbnail_storage_path = pages[0].storagePath || '';
            }
        } else {
            if (!title || !content || !thumbnail_url) {
                return { success: false, error: "제목, 본문, 썸네일 이미지는 필수입니다." };
            }
        }

        const allowedCategories = ['Notice', 'Interview', 'Story', 'Exhibition'];
        const rawCategory = asCleanString(data.category, 100);
        const category = rawCategory && allowedCategories.includes(rawCategory) ? rawCategory : 'Story';

        const magazine = await Magazine.create({
            title,
            category,
            author: asCleanString(data.author, 100) || 'Arts Factory Admin',
            thumbnail_url,
            thumbnail_storage_path,
            content,
            summary,
            layoutType,
            defaultViewMode,
            pages,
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

        const existing = await Magazine.findById(id)
            .select('layoutType content thumbnail_url thumbnail_storage_path pages')
            .lean<{
                layoutType?: 'article' | 'image_magazine';
                content?: string;
                thumbnail_url?: string;
                thumbnail_storage_path?: string;
                pages?: CleanMagazinePage[];
            } | null>();
        if (!existing) return { success: false, error: "매거진을 찾을 수 없습니다." };

        const updateData: Record<string, unknown> = {};
        const title = asCleanString(data.title, 300);
        if (title) updateData.title = title;
        const subtitle = asCleanString(data.subtitle, 500);
        if (subtitle !== undefined) updateData.subtitle = subtitle;
        const category = asCleanString(data.category, 100);
        if (category) {
            const allowedCategories = ['Notice', 'Interview', 'Story', 'Exhibition'];
            if (allowedCategories.includes(category)) {
                updateData.category = category;
            }
        }
        const author = asCleanString(data.author, 100);
        if (author) updateData.author = author;

        const nextLayoutType: 'article' | 'image_magazine' =
            data.layoutType !== undefined
                ? (asCleanString(data.layoutType, 30) === 'image_magazine' ? 'image_magazine' : 'article')
                : (existing.layoutType === 'image_magazine' ? 'image_magazine' : 'article');
        if (data.layoutType !== undefined) {
            updateData.layoutType = nextLayoutType;
        }

        if (data.defaultViewMode !== undefined) {
            updateData.defaultViewMode =
                asCleanString(data.defaultViewMode, 20) === 'slide' ? 'slide' : 'vertical';
        }

        if (data.summary !== undefined) {
            updateData.summary = asCleanString(data.summary, 500) || '';
        }

        if (data.content !== undefined) {
            updateData.content = typeof data.content === 'string'
                ? data.content.trim().slice(0, 100000)
                : '';
        }

        let nextPages = existing.pages || [];
        if (data.pages !== undefined) {
            nextPages = sanitizePages(data.pages);
            updateData.pages = nextPages;
        }

        let nextThumbUrl = existing.thumbnail_url || '';
        if (data.thumbnail_url !== undefined) {
            const safeThumb = sanitizeSafeUrl(data.thumbnail_url);
            if (safeThumb) {
                nextThumbUrl = safeThumb;
                updateData.thumbnail_url = safeThumb;
            } else if (nextLayoutType === 'image_magazine' && nextPages.length > 0) {
                nextThumbUrl = nextPages[0].url;
                updateData.thumbnail_url = nextPages[0].url;
                updateData.thumbnail_storage_path = nextPages[0].storagePath || '';
            }
        } else if (nextLayoutType === 'image_magazine' && !nextThumbUrl && nextPages.length > 0) {
            nextThumbUrl = nextPages[0].url;
            updateData.thumbnail_url = nextPages[0].url;
            updateData.thumbnail_storage_path = nextPages[0].storagePath || '';
        }

        if (data.thumbnail_storage_path !== undefined && updateData.thumbnail_storage_path === undefined) {
            const pathVal = asCleanString(data.thumbnail_storage_path, 500);
            if (pathVal !== undefined) updateData.thumbnail_storage_path = pathVal;
        }

        // 최종 layoutType 기준 필수 값 검증
        const finalContent =
            updateData.content !== undefined ? String(updateData.content) : (existing.content || '');
        if (nextLayoutType === 'image_magazine') {
            if (nextPages.length === 0) {
                return { success: false, error: "이미지 매거진은 최소 1장 이상의 페이지 이미지가 필요합니다." };
            }
            if (!nextThumbUrl) {
                updateData.thumbnail_url = nextPages[0].url;
                updateData.thumbnail_storage_path = nextPages[0].storagePath || '';
            }
        } else {
            if (!finalContent.trim()) {
                return { success: false, error: "텍스트 기사는 본문 내용이 필수입니다." };
            }
            if (!nextThumbUrl) {
                return { success: false, error: "대표 썸네일 이미지가 필요합니다." };
            }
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

        const deleted = await Magazine.findByIdAndDelete(id).lean<{
            thumbnail_url?: string;
            thumbnail_storage_path?: string;
            pages?: { url?: string; storagePath?: string }[];
        } | null>();
        if (!deleted) return { success: false, error: "매거진을 찾을 수 없습니다." };

        await MagazineComment.deleteMany({ magazine_id: id });

        const storagePathSet = new Set<string>();
        const primaryTarget = deleted.thumbnail_storage_path || deleted.thumbnail_url || '';
        if (primaryTarget) storagePathSet.add(primaryTarget);
        if (Array.isArray(deleted.pages)) {
            for (const page of deleted.pages) {
                const target = page?.storagePath || page?.url || '';
                if (target) storagePathSet.add(target);
            }
        }
        const storagePaths = Array.from(storagePathSet);

        revalidatePath('/');
        revalidatePath('/magazine');
        revalidatePath('/admin');
        return {
            success: true,
            storagePath: primaryTarget,
            storagePaths,
        };
    } catch (error: unknown) {
        console.error("Failed to delete magazine:", error);
        return { success: false, error: getErrorMessage(error, "매거진 삭제에 실패했습니다.") };
    }
}
