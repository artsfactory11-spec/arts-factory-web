import dbConnect from "@/lib/mongodb";
import Notification from "@/models/Notification";
import User from "@/models/User";
import { isValidObjectId, sanitizeSafeUrl } from "@/lib/auth-guards";

export type NotificationType =
    | "inquiry"
    | "artwork_approval"
    | "artwork_rejection"
    | "partner_approval"
    | "partner_rejection"
    | "order"
    | "logistics"
    | "system";

export async function createNotificationInternal(data: {
    recipient_id: string;
    sender_id?: string;
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
}) {
    try {
        if (!isValidObjectId(data.recipient_id)) {
            return { success: false, error: "Invalid recipient_id" };
        }
        const conn = await dbConnect();
        if (!conn) return { success: false, error: "Database connection failed" };

        const safeLink = data.link ? sanitizeSafeUrl(data.link) : undefined;
        const safeSenderId = data.sender_id && isValidObjectId(data.sender_id) ? data.sender_id : undefined;

        const notification = await Notification.create({
            recipient_id: data.recipient_id,
            sender_id: safeSenderId,
            type: data.type,
            title: data.title,
            message: data.message,
            link: safeLink,
        });

        return { success: true, notification: JSON.parse(JSON.stringify(notification)) };
    } catch (error) {
        console.error("Error creating internal notification:", error);
        return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
}

export async function notifyAdmins(data: {
    type: NotificationType;
    title: string;
    message: string;
    link?: string;
}) {
    try {
        const conn = await dbConnect();
        if (!conn) return { success: false, error: "Database connection failed" };

        const admins = await User.find({ role: "admin" }).select("_id").lean<{ _id: { toString(): string } }[]>();
        if (admins.length === 0) return { success: true, count: 0 };

        const safeLink = data.link ? sanitizeSafeUrl(data.link) : undefined;

        await Notification.insertMany(
            admins.map((admin) => ({
                recipient_id: admin._id,
                type: data.type,
                title: data.title,
                message: data.message,
                link: safeLink,
            }))
        );

        return { success: true, count: admins.length };
    } catch (error) {
        console.error("Error notifying admins:", error);
        return { success: false, error: error instanceof Error ? error.message : String(error) };
    }
}
