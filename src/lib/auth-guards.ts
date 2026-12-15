import { getServerSession } from "next-auth";
import mongoose from "mongoose";
import dbConnect from "@/lib/mongodb";
import User from "@/models/User";
import { authOptions } from "@/lib/auth";

export interface AuthenticatedUser {
    id: string;
    email: string;
    name: string;
    role: "admin" | "partner" | "user";
    status: "pending" | "approved" | "rejected" | "none";
}

export type AuthGuardResult =
    | { ok: true; user: AuthenticatedUser }
    | { ok: false; error: string };

export const PUBLIC_ARTIST_PROJECTION =
    "_id name artist_specialty artist_bio avatar_url signature_url activity_region activity_material activity_exhibitions instagram_url youtube_url blog_url tiktok_url isSpotlight role status createdAt updatedAt";

export const SAFE_USER_PROJECTION = "-password";

export async function requireSession(): Promise<AuthGuardResult> {
    const session = await getServerSession(authOptions);
    const sessionUserId = session?.user?.id;

    if (!session || !sessionUserId || !mongoose.Types.ObjectId.isValid(sessionUserId)) {
        return { ok: false, error: "로그인이 필요합니다." };
    }

    const conn = await dbConnect();
    if (!conn) {
        return { ok: false, error: "데이터베이스 연결에 실패했습니다." };
    }

    const dbUser = await User.findById(sessionUserId)
        .select("_id email name role status isDeleted")
        .lean<{
            _id: mongoose.Types.ObjectId;
            email: string;
            name: string;
            role: "admin" | "partner" | "user";
            status: "pending" | "approved" | "rejected" | "none";
            isDeleted?: boolean;
        } | null>();

    if (!dbUser || dbUser.isDeleted) {
        return { ok: false, error: "유효하지 않거나 탈퇴 처리된 계정입니다. 다시 로그인해 주세요." };
    }

    if (dbUser.role === "partner" && dbUser.status !== "approved") {
        return { ok: false, error: "승인되지 않은 파트너 계정입니다." };
    }

    return {
        ok: true,
        user: {
            id: dbUser._id.toString(),
            email: dbUser.email,
            name: dbUser.name,
            role: dbUser.role,
            status: dbUser.status,
        },
    };
}

export async function requireAdmin(): Promise<AuthGuardResult> {
    const auth = await requireSession();
    if (!auth.ok) return auth;
    if (auth.user.role !== "admin") {
        return { ok: false, error: "관리자 권한이 필요합니다." };
    }
    return auth;
}

export async function requirePartnerOrAdmin(): Promise<AuthGuardResult> {
    const auth = await requireSession();
    if (!auth.ok) return auth;
    const isAllowed =
        auth.user.role === "admin" ||
        (auth.user.role === "partner" && auth.user.status === "approved");
    if (!isAllowed) {
        return { ok: false, error: "승인된 파트너 또는 관리자 권한이 필요합니다." };
    }
    return auth;
}

export function isValidObjectId(id: unknown): id is string {
    return typeof id === "string" && mongoose.Types.ObjectId.isValid(id);
}

export function escapeRegex(value: string): string {
    return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function asCleanString(value: unknown, maxLength = 5000): string | undefined {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    if (!trimmed) return "";
    return trimmed.slice(0, maxLength);
}

export function sanitizeSafeUrl(value: unknown): string | undefined {
    if (typeof value !== "string") return undefined;
    const trimmed = value.trim();
    if (!trimmed) return "";
    if (trimmed.startsWith("/") && !trimmed.startsWith("//")) return trimmed;
    const candidate =
        !/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(trimmed) &&
        /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+([/?#].*)?$/.test(trimmed)
            ? `https://${trimmed}`
            : trimmed;
    try {
        const parsed = new URL(candidate);
        if (
            (parsed.protocol === "http:" || parsed.protocol === "https:") &&
            (parsed.hostname === "localhost" || parsed.hostname.includes("."))
        ) {
            return candidate;
        }
        return undefined;
    } catch {
        return undefined;
    }
}

export function parseNonNegativeNumber(value: unknown): number | undefined {
    if (value === undefined || value === null || value === "") return undefined;
    const num = typeof value === "number" ? value : Number(String(value).replace(/,/g, "").trim());
    if (!Number.isFinite(num) || num < 0) return undefined;
    return num;
}

export function getErrorMessage(error: unknown, fallback = "요청 처리 중 오류가 발생했습니다."): string {
    if (error instanceof Error && error.message) return error.message;
    return fallback;
}
