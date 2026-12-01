'use server';

import Notification from "@/models/Notification";
import { revalidatePath } from "next/cache";
import { requireSession, isValidObjectId, getErrorMessage } from "@/lib/auth-guards";

export async function getNotifications() {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, notifications: [] };

        const notifications = await Notification.find({ recipient_id: auth.user.id })
            .sort({ createdAt: -1 })
            .limit(20)
            .lean();

        return {
            success: true,
            notifications: JSON.parse(JSON.stringify(notifications))
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error), notifications: [] };
    }
}

export async function markAsRead(notificationId: string) {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(notificationId)) {
            return { success: false, error: '유효하지 않은 알림 ID입니다.' };
        }

        // IDOR 방지: 반드시 본인(recipient_id)의 알림만 읽음 처리
        const updated = await Notification.findOneAndUpdate(
            { _id: notificationId, recipient_id: auth.user.id },
            { isRead: true },
            { new: true }
        );

        if (!updated) {
            return { success: false, error: '알림을 찾을 수 없습니다.' };
        }

        revalidatePath('/');
        return { success: true };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function markAllAsRead() {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        await Notification.updateMany(
            { recipient_id: auth.user.id, isRead: false },
            { isRead: true }
        );

        revalidatePath('/');
        return { success: true };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}
