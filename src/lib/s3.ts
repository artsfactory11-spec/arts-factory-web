import crypto from "crypto";
import { DeleteObjectCommand, S3Client } from "@aws-sdk/client-s3";

export const ALLOWED_STORAGE_FOLDERS = new Set([
    "artworks",
    "magazine",
    "profiles",
    "notices",
    "signatures",
    "avatars",
    "logistics",
]);

export const PUBLIC_UPLOAD_FOLDERS = new Set(["logistics", "signatures"]);
export const ADMIN_ONLY_FOLDERS = new Set(["magazine", "notices"]);
export const PARTNER_OR_ADMIN_FOLDERS = new Set(["artworks"]);
export const SESSION_ONLY_FOLDERS = new Set(["profiles", "avatars"]);

export const ALLOWED_UPLOAD_MIME_TYPES = new Set([
    "image/webp",
    "image/jpeg",
    "image/jpg",
    "image/png",
    "image/gif",
    "image/avif",
]);

export const MAX_PRESIGN_BYTES = 15 * 1024 * 1024; // 15MB compressed limit
export const PRESIGN_EXPIRES_SECONDS = 300; // 5 minutes
export const STORAGE_CACHE_CONTROL = "public, max-age=31536000, immutable";
const DELETE_TOKEN_TTL_MS = 2 * 60 * 60 * 1000; // 2 hours

export interface S3Config {
    endpoint: string;
    region: string;
    bucket: string;
    accessKeyId: string;
    secretAccessKey: string;
    publicBaseUrl: string;
}

let cachedClient: S3Client | null = null;
let cachedSignature = "";

export function getS3Config(): S3Config {
    const endpoint = (process.env.S3_ENDPOINT || "").trim().replace(/\/+$/, "");
    const region = (process.env.S3_REGION || "us-east-1").trim();
    const bucket = (process.env.S3_BUCKET || "artsfactory").trim();
    const accessKeyId = (process.env.S3_ACCESS_KEY_ID || "").trim();
    const secretAccessKey = (process.env.S3_SECRET_ACCESS_KEY || "").trim();
    const rawPublicBase = (process.env.NEXT_PUBLIC_STORAGE_PUBLIC_BASE_URL || "").trim().replace(/\/+$/, "");
    const publicBaseUrl = rawPublicBase || (endpoint ? `${endpoint}/${bucket}` : "");

    if (!endpoint || !bucket || !accessKeyId || !secretAccessKey || !publicBaseUrl) {
        throw new Error(
            "스토리지 환경변수(S3_ENDPOINT, S3_BUCKET, S3_ACCESS_KEY_ID, S3_SECRET_ACCESS_KEY)가 설정되지 않았습니다."
        );
    }

    return {
        endpoint,
        region,
        bucket,
        accessKeyId,
        secretAccessKey,
        publicBaseUrl,
    };
}

export function getS3Client(): { client: S3Client; config: S3Config } {
    const config = getS3Config();
    const sig = `${config.endpoint}|${config.region}|${config.accessKeyId}`;

    if (!cachedClient || cachedSignature !== sig) {
        cachedClient = new S3Client({
            region: config.region,
            endpoint: config.endpoint,
            forcePathStyle: true,
            credentials: {
                accessKeyId: config.accessKeyId,
                secretAccessKey: config.secretAccessKey,
            },
            // AWS SDK v3.729+ 기본 CRC32 체크섬 파라미터로 인한 MinIO Presigned PUT 오류 방지
            requestChecksumCalculation: "WHEN_REQUIRED",
            responseChecksumValidation: "WHEN_REQUIRED",
        });
        cachedSignature = sig;
    }

    return { client: cachedClient, config };
}

export function isValidStorageKey(key: string): boolean {
    if (!key || key.length > 500) return false;
    if (key.startsWith("/") || key.includes("\\") || key.includes("..") || key.includes("?") || key.includes("#")) {
        return false;
    }
    const parts = key.split("/");
    if (parts.length < 2 || parts.some((p) => !p || p === "." || p === "..")) {
        return false;
    }
    return ALLOWED_STORAGE_FOLDERS.has(parts[0]);
}

/**
 * 전체 공개 URL(https://img.<도메인>/artsfactory/...) 또는 상대 저장 경로(artworks/...)에서
 * 안전한 MinIO 객체 키를 추출합니다. 관리 대상이 아닌 외부/레거시 URL은 null을 반환합니다.
 */
export function extractStorageKey(input: string, config: S3Config): string | null {
    const trimmed = input.trim();
    if (!trimmed) return null;

    if (
        trimmed.startsWith("https://firebasestorage.googleapis.com/") ||
        trimmed.startsWith("https://storage.googleapis.com/") ||
        trimmed.startsWith("gs://")
    ) {
        return null;
    }

    if (trimmed.startsWith("http://") || trimmed.startsWith("https://")) {
        const prefixes = Array.from(
            new Set([
                `${config.publicBaseUrl}/`,
                `${config.endpoint}/${config.bucket}/`,
            ])
        );
        for (const prefix of prefixes) {
            if (trimmed.startsWith(prefix)) {
                const rawPath = trimmed.slice(prefix.length).split(/[?#]/)[0];
                try {
                    const decoded = decodeURIComponent(rawPath);
                    return isValidStorageKey(decoded) ? decoded : null;
                } catch {
                    return null;
                }
            }
        }
        return null;
    }

    const normalized = trimmed.replace(/^\/+/, "");
    return isValidStorageKey(normalized) ? normalized : null;
}

export function buildStorageKey(folder: string, fileName: string, contentType: string): string {
    const cleanFolder = folder.replace(/^\/+|\/+$/g, "").split("/")[0];
    if (!ALLOWED_STORAGE_FOLDERS.has(cleanFolder)) {
        throw new Error(`허용되지 않은 업로드 폴더입니다: ${folder}`);
    }

    const rawBase = fileName.replace(/\.[^.]+$/, "");
    const safeBase = rawBase.replace(/[^a-z0-9]/gi, "_").toLowerCase().slice(0, 40) || "photo";
    const randomHex = crypto.randomBytes(4).toString("hex");

    const mimeToExt: Record<string, string> = {
        "image/webp": "webp",
        "image/jpeg": "jpg",
        "image/jpg": "jpg",
        "image/png": "png",
        "image/gif": "gif",
        "image/avif": "avif",
    };
    const ext = mimeToExt[contentType.toLowerCase()] || "webp";

    return `${cleanFolder}/${Date.now()}_${randomHex}_${safeBase}.${ext}`;
}

function getSigningSecret(): string {
    const secret = (process.env.S3_SECRET_ACCESS_KEY || process.env.NEXTAUTH_SECRET || "").trim();
    if (!secret) {
        throw new Error("서명 키가 설정되지 않았습니다.");
    }
    return secret;
}

export function createDeleteToken(storageKey: string): string {
    const exp = Date.now() + DELETE_TOKEN_TTL_MS;
    const payload = `${storageKey}|${exp}`;
    const sig = crypto.createHmac("sha256", getSigningSecret()).update(payload).digest("hex");
    return `${exp}.${sig}`;
}

export function verifyDeleteToken(storageKey: string, token?: string | null): boolean {
    if (!token || typeof token !== "string") return false;
    const dotIdx = token.indexOf(".");
    if (dotIdx <= 0) return false;

    const expStr = token.slice(0, dotIdx);
    const sigHex = token.slice(dotIdx + 1);
    const exp = Number(expStr);
    if (!Number.isFinite(exp) || exp < Date.now()) return false;
    if (!/^[a-f0-9]{64}$/i.test(sigHex)) return false;

    try {
        const expectedHex = crypto
            .createHmac("sha256", getSigningSecret())
            .update(`${storageKey}|${expStr}`)
            .digest("hex");
        const a = Buffer.from(sigHex, "hex");
        const b = Buffer.from(expectedHex, "hex");
        return a.length === b.length && crypto.timingSafeEqual(a, b);
    } catch {
        return false;
    }
}

export function getClientIp(request: Request): string {
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
        const first = forwarded.split(",")[0]?.trim();
        if (first) return first;
    }
    const realIp = request.headers.get("x-real-ip")?.trim();
    if (realIp) return realIp;
    return "unknown";
}

/**
 * 서버 전용 MinIO 객체 안전 삭제 헬퍼 (소유권 검증이 완료된 서버 액션에서만 호출)
 */
export async function deleteObjectByTarget(target?: string | null): Promise<boolean> {
    if (!target || typeof target !== "string") return false;
    try {
        const { client, config } = getS3Client();
        const key = extractStorageKey(target, config);
        if (!key) return false;
        await client.send(
            new DeleteObjectCommand({
                Bucket: config.bucket,
                Key: key,
            })
        );
        return true;
    } catch (err) {
        console.warn("Server S3 delete warning:", err);
        return false;
    }
}
