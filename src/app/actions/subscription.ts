'use server';

import Subscription from "@/models/Subscription";
import Artwork from "@/models/Artwork";
import { revalidatePath } from "next/cache";
import { requireAdmin, isValidObjectId, asCleanString, getErrorMessage } from "@/lib/auth-guards";

function addDaysSafe(baseDate: Date, days: number): Date {
    const result = new Date(baseDate.getTime());
    result.setDate(result.getDate() + days);
    return result;
}

export async function getAdminSubscriptions() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, subscriptions: [] };

        const subscriptions = await Subscription.find({})
            .populate('user_id', 'name email')
            .populate('artwork_id', 'title')
            .sort({ createdAt: -1 })
            .limit(300)
            .lean();

        return { success: true, subscriptions: JSON.parse(JSON.stringify(subscriptions)) };
    } catch (error: unknown) {
        console.error("Get Admin Subscriptions Error:", error);
        return {
            success: false,
            error: getErrorMessage(error, "구독 목록 조회에 실패했습니다."),
            subscriptions: [],
        };
    }
}

export async function updateSubscriptionStatus(
    subscriptionId: string,
    status: 'pending_approve' | 'active' | 'overdue' | 'ended' | 'cancelled'
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(subscriptionId)) {
            return { success: false, error: "유효하지 않은 구독 ID입니다." };
        }
        if (!['pending_approve', 'active', 'overdue', 'ended', 'cancelled'].includes(status)) {
            return { success: false, error: "유효하지 않은 구독 상태입니다." };
        }

        const updatePayload: Record<string, unknown> = { status };
        if (status === 'ended' || status === 'cancelled') {
            updatePayload.returned_at = new Date();
        }

        const sub = await Subscription.findByIdAndUpdate(
            subscriptionId,
            { $set: updatePayload },
            { new: true, runValidators: true }
        );
        if (!sub) return { success: false, error: "구독 정보를 찾을 수 없습니다." };

        if (status === 'cancelled' || status === 'ended') {
            await Artwork.findByIdAndUpdate(sub.artwork_id, {
                $set: { rental_status: 'available' },
            });
        } else if (status === 'active') {
            await Artwork.findByIdAndUpdate(sub.artwork_id, {
                $set: { rental_status: 'rented' },
            });
        }

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/gallery');
        return { success: true };
    } catch (error: unknown) {
        console.error("Update Subscription Status Error:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function recordSubscriptionDeposit(
    subscriptionId: string,
    options?: { amount?: number; note?: string; extendMonths?: number }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(subscriptionId)) {
            return { success: false, error: "유효하지 않은 구독 ID입니다." };
        }

        const sub = await Subscription.findById(subscriptionId);
        if (!sub) return { success: false, error: "구독 정보를 찾을 수 없습니다." };

        const now = new Date();
        const paidAmount =
            options?.amount !== undefined && Number.isFinite(options.amount) && options.amount > 0
                ? options.amount
                : Number(sub.monthly_fee) || 0;
        const note = asCleanString(options?.note, 200) || '정기 월 렌탈료 입금 확인';
        const extendMonths =
            options?.extendMonths !== undefined && Number.isFinite(options.extendMonths)
                ? Math.min(Math.max(Math.floor(options.extendMonths), 0), 36)
                : 0;

        const baseDue = sub.next_payment_due && new Date(sub.next_payment_due) > now
            ? new Date(sub.next_payment_due)
            : now;
        const nextDue = addDaysSafe(baseDue, 30);

        const updateSet: Record<string, unknown> = {
            next_payment_due: nextDue,
            status: 'active',
        };

        if (extendMonths > 0) {
            const baseEnd = sub.end_date && new Date(sub.end_date) > now
                ? new Date(sub.end_date)
                : now;
            updateSet.end_date = addDaysSafe(baseEnd, extendMonths * 30);
        }

        await Subscription.findByIdAndUpdate(
            subscriptionId,
            {
                $set: updateSet,
                $push: {
                    deposit_history: {
                        date: now,
                        amount: paidAmount,
                        confirmed_by: auth.user.email,
                        note,
                    },
                },
            },
            { runValidators: true }
        );

        await Artwork.findByIdAndUpdate(sub.artwork_id, {
            $set: { rental_status: 'rented' },
        });

        revalidatePath('/admin');
        revalidatePath('/mypage');
        return { success: true };
    } catch (error: unknown) {
        console.error("Record Subscription Deposit Error:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function extendSubscriptionPeriod(subscriptionId: string, months: number = 3) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(subscriptionId)) {
            return { success: false, error: "유효하지 않은 구독 ID입니다." };
        }
        const safeMonths = Math.min(Math.max(Math.floor(Number(months) || 3), 1), 36);

        const sub = await Subscription.findById(subscriptionId);
        if (!sub) return { success: false, error: "구독 정보를 찾을 수 없습니다." };

        const now = new Date();
        const baseEnd = sub.end_date && new Date(sub.end_date) > now
            ? new Date(sub.end_date)
            : now;

        const wasEnded = sub.status === 'ended';
        sub.end_date = addDaysSafe(baseEnd, safeMonths * 30);
        if (wasEnded) sub.status = 'active';
        await sub.save();

        if (wasEnded && sub.artwork_id) {
            await Artwork.findByIdAndUpdate(sub.artwork_id, {
                $set: { rental_status: 'rented' },
            });
        }

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/gallery');
        return { success: true, endDate: sub.end_date.toISOString() };
    } catch (error: unknown) {
        console.error("Extend Subscription Error:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}
