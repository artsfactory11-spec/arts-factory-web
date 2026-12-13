import { NextResponse } from "next/server";
import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import {
    extractStorageKey,
    getClientIp,
    getS3Client,
    verifyDeleteToken,
} from "@/lib/s3";
import { requireSession } from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
    try {
        const body = (await request.json().catch(() => null)) as {
            target?: unknown;
            deleteToken?: unknown;
        } | null;

        const rawTarget = typeof body?.target === "string" ? body.target.trim() : "";
        if (!rawTarget) {
            return NextResponse.json({ success: true, deleted: false });
        }

        const { client, config } = getS3Client();
        const storageKey = extractStorageKey(rawTarget, config);
        if (!storageKey) {
            // 외부 URL이나 레거시 Firebase URL 등은 에러 없이 무시
            return NextResponse.json({ success: true, deleted: false });
        }

        const folder = storageKey.split("/")[0];
        const deleteToken = typeof body?.deleteToken === "string" ? body.deleteToken : undefined;

        let authorized = false;

        // 1) 공개 접수 세션에서 방금 업로드한 파일 삭제용 서명 토큰 확인
        if (deleteToken && verifyDeleteToken(storageKey, deleteToken)) {
            const ip = getClientIp(request);
            const rl = checkRateLimit(`storage_delete:${ip}`, 60, 10 * 60 * 1000);
            if (!rl.allowed) {
                return NextResponse.json(
                    { error: `삭제 요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.` },
                    { status: 429 }
                );
            }
            authorized = true;
        }

        // 2) NextAuth 로그인 세션 권한 확인
        if (!authorized) {
            const auth = await requireSession();
            if (!auth.ok) {
                return NextResponse.json({ error: auth.error }, { status: 401 });
            }

            if (auth.user.role === "admin") {
                authorized = true;
            } else if (
                auth.user.role === "partner" &&
                auth.user.status === "approved" &&
                (folder === "artworks" || folder === "profiles" || folder === "avatars")
            ) {
                authorized = true;
            } else if (folder === "profiles" || folder === "avatars") {
                authorized = true;
            } else {
                return NextResponse.json(
                    { error: "해당 파일을 삭제할 권한이 없습니다." },
                    { status: 403 }
                );
            }
        }

        await client.send(
            new DeleteObjectCommand({
                Bucket: config.bucket,
                Key: storageKey,
            })
        );

        return NextResponse.json({ success: true, deleted: true, storagePath: storageKey });
    } catch (error) {
        console.error("Storage delete error:", error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : "파일 삭제 중 오류가 발생했습니다.",
            },
            { status: 500 }
        );
    }
}
