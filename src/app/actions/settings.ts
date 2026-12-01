'use server';

import dbConnect from "@/lib/mongodb";
import Settings from "@/models/Settings";
import { revalidatePath } from "next/cache";
import { requireAdmin, asCleanString, sanitizeSafeUrl, getErrorMessage } from "@/lib/auth-guards";

/**
 * 플랫폼 설정 정보 조회 (공개 읽기)
 */
export async function getSettings() {
    try {
        const conn = await dbConnect();
        if (!conn) return { success: false, error: "Database connection failed." };

        let settings = await Settings.findOne({}).lean();

        if (!settings) {
            const created = await Settings.findOneAndUpdate(
                { key: 'global' },
                { $setOnInsert: { key: 'global' } },
                { new: true, upsert: true }
            ).lean();
            settings = created;
        }

        return {
            success: true,
            settings: JSON.parse(JSON.stringify(settings))
        };
    } catch (error: unknown) {
        console.error("Error fetching settings:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 플랫폼 설정 정보 업데이트 (관리자 전용 + 필드 화이트리스트)
 */
export async function updateSettings(data: Record<string, unknown>) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const allowedFields = [
            'siteName',
            'siteDescription',
            'companyName',
            'representative',
            'businessNumber',
            'mailOrderNumber',
            'address',
            'phone',
            'fax',
            'email',
            'bankName',
            'accountNumber',
            'accountHolder',
            'operationHours',
        ] as const;

        const updateData: Record<string, unknown> = {};
        for (const field of allowedFields) {
            if (data[field] !== undefined) {
                const val = asCleanString(data[field], 500);
                if (val !== undefined) updateData[field] = val;
            }
        }

        if (data.snsLinks && typeof data.snsLinks === 'object' && !Array.isArray(data.snsLinks)) {
            const sns = data.snsLinks as Record<string, unknown>;
            updateData.snsLinks = {
                instagram: sanitizeSafeUrl(sns.instagram) ?? '',
                youtube: sanitizeSafeUrl(sns.youtube) ?? '',
                blog: sanitizeSafeUrl(sns.blog) ?? '',
                kakaotalk: sanitizeSafeUrl(sns.kakaotalk) ?? '',
            };
        }

        const existing = await Settings.findOne({}).select('_id').lean<{ _id: unknown } | null>();
        const filter = existing ? { _id: existing._id } : { key: 'global' };

        const settings = await Settings.findOneAndUpdate(
            filter,
            { $set: updateData },
            { new: true, upsert: true, runValidators: true }
        ).lean();

        revalidatePath('/');
        revalidatePath('/admin');
        revalidatePath('/admin/settings');
        revalidatePath('/checkout');

        return {
            success: true,
            settings: JSON.parse(JSON.stringify(settings))
        };
    } catch (error: unknown) {
        console.error("Error updating settings:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}
