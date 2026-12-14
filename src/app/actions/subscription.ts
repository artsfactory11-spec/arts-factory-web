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

        const currentSub = await Subscription.findById(subscriptionId).select('artwork_id status').lean<{
            artwork_id?: { toString(): string };
            status: string;
        } | null>();
        if (!currentSub) return { success: false, error: "구독 정보를 찾을 수 없습니다." };

        if ((status === 'active' || status === 'overdue') && currentSub.status !== 'active' && currentSub.status !== 'overdue' && currentSub.artwork_id) {
            const [artworkDoc, conflictSub] = await Promise.all([
                Artwork.findById(currentSub.artwork_id).select('rental_status').lean<{ rental_status?: string } | null>(),
                Subscription.findOne({
                    _id: { $ne: subscriptionId },
                    artwork_id: currentSub.artwork_id,
                    status: { $in: ['active', 'overdue'] },
                })
                    .select('_id')
                    .lean(),
            ]);
            if (artworkDoc?.rental_status === 'sold' || artworkDoc?.rental_status === 'processing' || conflictSub) {
                return {
                    success: false,
                    error: "해당 작품은 현재 판매 완료되었거나 다른 고객에게 대여/예약 중이어서 구독을 활성화할 수 없습니다.",
                };
            }
        }

        const sub = await Subscription.findByIdAndUpdate(
            subscriptionId,
            { $set: updatePayload },
            { new: true, runValidators: true }
        );
        if (!sub) return { success: false, error: "구독 정보를 찾을 수 없습니다." };

        if (status === 'cancelled' || status === 'ended') {
            // 기존에 실제 점유 상태(active/overdue)였던 구독이 종료/해지되고,
            // 타 활성 구독이 없으며 작품이 판매 완료(sold)가 아닐 때만 available로 복구
            const wasOccupying = currentSub.status === 'active' || currentSub.status === 'overdue';
            if (wasOccupying && sub.artwork_id) {
                const [otherActiveSub, artworkDoc] = await Promise.all([
                    Subscription.findOne({
                        _id: { $ne: subscriptionId },
                        artwork_id: sub.artwork_id,
                        status: { $in: ['active', 'overdue'] },
                    })
                        .select('_id')
                        .lean(),
                    Artwork.findById(sub.artwork_id).select('rental_status').lean<{ rental_status?: string } | null>(),
                ]);
                if (!otherActiveSub && artworkDoc?.rental_status !== 'sold') {
                    await Artwork.findByIdAndUpdate(sub.artwork_id, {
                        $set: { rental_status: 'available' },
                    });
                }
            }
        } else if (status === 'active' || status === 'overdue') {
            await Artwork.findByIdAndUpdate(sub.artwork_id, {
                $set: { rental_status: 'rented' },
            });
        }

        revalidatePath('/');
        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner');
        revalidatePath('/gallery');
        if (sub.artwork_id) revalidatePath(`/artwork/${sub.artwork_id.toString()}`);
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

        // 비활성/종료/취소 상태에서 월 입금으로 재활성화되는 경우 타 고객 대여·판매 충돌 검증
        if (sub.status !== 'active' && sub.status !== 'overdue' && sub.artwork_id) {
            const [artworkDoc, conflictSub] = await Promise.all([
                Artwork.findById(sub.artwork_id).select('rental_status').lean<{ rental_status?: string } | null>(),
                Subscription.findOne({
                    _id: { $ne: subscriptionId },
                    artwork_id: sub.artwork_id,
                    status: { $in: ['active', 'overdue'] },
                })
                    .select('_id')
                    .lean(),
            ]);
            if (artworkDoc?.rental_status === 'sold' || artworkDoc?.rental_status === 'processing' || conflictSub) {
                return {
                    success: false,
                    error: "해당 작품은 이미 판매 완료되었거나 다른 고객에게 대여/예약 중이어서 입금 재활성화가 불가합니다.",
                };
            }
        }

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
        revalidatePath('/partner');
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

        // 비활성/종료/취소 상태에서 월 입금으로 재활성화되는 경우 타 고객 대여·판매 충돌 검증
        if (sub.status !== 'active' && sub.status !== 'overdue' && sub.artwork_id) {
            const [artworkDoc, conflictSub] = await Promise.all([
                Artwork.findById(sub.artwork_id).select('rental_status').lean<{ rental_status?: string } | null>(),
                Subscription.findOne({
                    _id: { $ne: subscriptionId },
                    artwork_id: sub.artwork_id,
                    status: { $in: ['active', 'overdue'] },
                })
                    .select('_id')
                    .lean(),
            ]);
            if (artworkDoc?.rental_status === 'sold' || artworkDoc?.rental_status === 'processing' || conflictSub) {
                return {
                    success: false,
                    error: "해당 작품은 이미 판매 완료되었거나 다른 고객에게 대여/예약 중이어서 입금 재활성화가 불가합니다.",
                };
            }
        }

        const now = new Date();
        const baseEnd = sub.end_date && new Date(sub.end_date) > now
            ? new Date(sub.end_date)
            : now;

        const wasEnded = sub.status === 'ended';
        if (wasEnded && sub.artwork_id) {
            const [artworkDoc, conflictSub] = await Promise.all([
                Artwork.findById(sub.artwork_id).select('rental_status').lean<{ rental_status?: string } | null>(),
                Subscription.findOne({
                    _id: { $ne: sub._id },
                    artwork_id: sub.artwork_id,
                    status: { $in: ['active', 'overdue'] },
                })
                    .select('_id')
                    .lean(),
            ]);
            if (artworkDoc?.rental_status === 'sold' || artworkDoc?.rental_status === 'processing' || conflictSub) {
                return {
                    success: false,
                    error: "해당 작품은 현재 판매 완료되었거나 다른 고객에게 대여/예약 중이어서 만료된 구독을 재활성화할 수 없습니다.",
                };
            }
        }
        sub.end_date = addDaysSafe(baseEnd, safeMonths * 30);
        if (wasEnded) sub.status = 'active';
        await sub.save();

        if (wasEnded && sub.artwork_id) {
            await Artwork.findByIdAndUpdate(sub.artwork_id, {
                $set: { rental_status: 'rented' },
            });
        }

        revalidatePath('/');
        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner');
        revalidatePath('/gallery');
        if (sub.artwork_id) revalidatePath(`/artwork/${sub.artwork_id.toString()}`);
        return { success: true, endDate: sub.end_date.toISOString() };
    } catch (error: unknown) {
        console.error("Extend Subscription Error:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}
