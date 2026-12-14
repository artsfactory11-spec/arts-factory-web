import { NextResponse } from "next/server";
import { PutObjectCommand } from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import {
    ADMIN_ONLY_FOLDERS,
    ALLOWED_STORAGE_FOLDERS,
    ALLOWED_UPLOAD_MIME_TYPES,
    MAX_PRESIGN_BYTES,
    PARTNER_OR_ADMIN_FOLDERS,
    PRESIGN_EXPIRES_SECONDS,
    PUBLIC_UPLOAD_FOLDERS,
    SESSION_ONLY_FOLDERS,
    STORAGE_CACHE_CONTROL,
    buildStorageKey,
    createDeleteToken,
    getClientIp,
    getS3Client,
} from "@/lib/s3";
import {
    requireAdmin,
    requirePartnerOrAdmin,
    requireSession,
} from "@/lib/auth-guards";
import { checkRateLimit } from "@/lib/rate-limit";

export const runtime = "nodejs";

export async function POST(request: Request) {
    try {
        const body = (await request.json().catch(() => null)) as {
            folder?: unknown;
            fileName?: unknown;
            contentType?: unknown;
            fileSize?: unknown;
        } | null;

        if (!body || typeof body !== "object") {
            return NextResponse.json(
                { error: "잘못된 요청 형식입니다." },
                { status: 400 }
            );
        }

        const rawFolder = typeof body.folder === "string" ? body.folder.trim() : "";
        const cleanFolder = rawFolder.replace(/^\/+|\/+$/g, "").split("/")[0];
        if (!ALLOWED_STORAGE_FOLDERS.has(cleanFolder)) {
            return NextResponse.json(
                { error: `허용되지 않은 업로드 폴더입니다: ${rawFolder}` },
                { status: 400 }
            );
        }

        // 폴더별 권한 및 레이트리밋 검증
        let isPublicFolder = false;
        if (ADMIN_ONLY_FOLDERS.has(cleanFolder)) {
            const auth = await requireAdmin();
            if (!auth.ok) {
                return NextResponse.json({ error: auth.error }, { status: 403 });
            }
        } else if (PARTNER_OR_ADMIN_FOLDERS.has(cleanFolder)) {
            const auth = await requirePartnerOrAdmin();
            if (!auth.ok) {
                return NextResponse.json({ error: auth.error }, { status: 403 });
            }
        } else if (SESSION_ONLY_FOLDERS.has(cleanFolder)) {
            const auth = await requireSession();
            if (!auth.ok) {
                return NextResponse.json({ error: auth.error }, { status: 401 });
            }
        } else if (PUBLIC_UPLOAD_FOLDERS.has(cleanFolder)) {
            isPublicFolder = true;
            const ip = getClientIp(request);
            const rl = checkRateLimit(`storage_presign:${ip}`, 40, 10 * 60 * 1000);
            if (!rl.allowed) {
                return NextResponse.json(
                    {
                        error: `업로드 요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.`,
                    },
                    { status: 429 }
                );
            }
        } else {
            return NextResponse.json({ error: "허용되지 않은 폴더입니다." }, { status: 400 });
        }

        const rawContentType =
            typeof body.contentType === "string" ? body.contentType.trim().toLowerCase() : "";
        const contentType = rawContentType === "image/jpg" ? "image/jpeg" : rawContentType;
        if (!ALLOWED_UPLOAD_MIME_TYPES.has(contentType)) {
            return NextResponse.json(
                { error: "지원하지 않는 이미지 MIME 형식입니다." },
                { status: 400 }
            );
        }

        const fileSize = typeof body.fileSize === "number" ? body.fileSize : Number(body.fileSize);
        if (!Number.isFinite(fileSize) || fileSize <= 0 || fileSize > MAX_PRESIGN_BYTES) {
            return NextResponse.json(
                { error: "업로드 파일 크기가 허용 범위(최대 15MB)를 벗어났습니다." },
                { status: 400 }
            );
        }

        const fileName =
            typeof body.fileName === "string" && body.fileName.trim()
                ? body.fileName.trim().slice(0, 120)
                : "photo.webp";

        const { client, config } = getS3Client();
        const storagePath = buildStorageKey(cleanFolder, fileName, contentType);

        const command = new PutObjectCommand({
            Bucket: config.bucket,
            Key: storagePath,
            ContentType: contentType,
            ContentLength: fileSize,
            CacheControl: STORAGE_CACHE_CONTROL,
        });

        const uploadUrl = await getSignedUrl(client, command, {
            expiresIn: PRESIGN_EXPIRES_SECONDS,
        });

        const downloadURL = `${config.publicBaseUrl}/${storagePath}`;
        // 미저장 임시 업로드 롤백용 서명 토큰(DB 저장 후에는 delete API가 참조 여부로 자동 차단)
        const shouldIssueDeleteToken =
            isPublicFolder ||
            SESSION_ONLY_FOLDERS.has(cleanFolder) ||
            PARTNER_OR_ADMIN_FOLDERS.has(cleanFolder);
        const deleteToken = shouldIssueDeleteToken ? createDeleteToken(storagePath) : undefined;

        return NextResponse.json({
            uploadUrl,
            downloadURL,
            storagePath,
            headers: {
                "Content-Type": contentType,
                "Cache-Control": STORAGE_CACHE_CONTROL,
            },
            ...(deleteToken ? { deleteToken } : {}),
        });
    } catch (error) {
        console.error("Storage presign error:", error);
        return NextResponse.json(
            {
                error:
                    error instanceof Error
                        ? error.message
                        : "업로드 URL 발급 중 오류가 발생했습니다.",
            },
            { status: 500 }
        );
    }
}
