'use server';

import dbConnect from "@/lib/mongodb";
import Settings from "@/models/Settings";
import LogisticsConfig from "@/models/LogisticsConfig";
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
            'logisticsPhone',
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
            const snsLabels: Record<string, string> = {
                instagram: '인스타그램 링크',
                youtube: '유튜브 링크',
                blog: '네이버 블로그/웹사이트 링크',
                kakaotalk: '카카오톡 채널 링크',
            };
            const sanitizedSns: Record<string, string> = {};
            for (const key of ['instagram', 'youtube', 'blog', 'kakaotalk'] as const) {
                const raw = sns[key];
                if (raw === undefined || raw === null || String(raw).trim() === '') {
                    sanitizedSns[key] = '';
                } else {
                    const safe = sanitizeSafeUrl(raw);
                    if (safe === undefined) {
                        return {
                            success: false,
                            error: `${snsLabels[key]}는 올바른 URL(https://...) 형식으로 입력해 주세요.`,
                        };
                    }
                    sanitizedSns[key] = safe;
                }
            }
            updateData.snsLinks = sanitizedSns;
        }

        const existing = await Settings.findOne({}).select('_id').lean<{ _id: unknown } | null>();
        const filter = existing ? { _id: existing._id } : { key: 'global' };

        const settings = await Settings.findOneAndUpdate(
            filter,
            { $set: updateData },
            { new: true, upsert: true, runValidators: true }
        ).lean();

        if (updateData.logisticsPhone !== undefined) {
            await LogisticsConfig.updateOne(
                { singletonKey: 'default' },
                { $set: { consultPhone: updateData.logisticsPhone } }
            );
        }

        revalidatePath('/');
        revalidatePath('/admin');
        revalidatePath('/admin/settings');
        revalidatePath('/checkout');
        revalidatePath('/logistics');
        revalidatePath('/logistics/calculator');
        revalidatePath('/logistics/track');

        return {
            success: true,
            settings: JSON.parse(JSON.stringify(settings))
        };
    } catch (error: unknown) {
        console.error("Error updating settings:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}
