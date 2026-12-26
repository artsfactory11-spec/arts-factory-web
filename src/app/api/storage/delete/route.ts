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
import dbConnect from "@/lib/mongodb";
import Artwork from "@/models/Artwork";
import User from "@/models/User";
import LogisticsQuote from "@/models/LogisticsQuote";
import Magazine from "@/models/Magazine";
import Notice from "@/models/Notice";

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

        const publicUrl = `${config.publicBaseUrl}/${storageKey}`;
        const folder = storageKey.split("/")[0];
        const deleteToken = typeof body?.deleteToken === "string" ? body.deleteToken : undefined;

        let authorized = false;

        // 1) NextAuth 로그인 세션 확인 (관리자라도 다른 DB 문서에서 여전히 참조 중인 파일은 삭제 차단)
        const auth = await requireSession();
        if (auth.ok && auth.user.role === "admin") {
            const conn = await dbConnect();
            if (!conn) {
                return NextResponse.json({ error: "데이터베이스 연결에 실패했습니다." }, { status: 500 });
            }
            const candidates = Array.from(new Set([publicUrl, storageKey, rawTarget].filter(Boolean)));
            const [refQuote, refArtwork, refUser, refMagazine, refNotice] = await Promise.all([
                LogisticsQuote.exists({
                    $or: [
                        { "site_photos.url": { $in: candidates } },
                        { "artworks.photos": { $in: candidates } },
                        { "contract.signature_storage_url": { $in: candidates } },
                    ],
                }),
                Artwork.exists({
                    $or: [
                        { firebase_storage_path: { $in: [storageKey, rawTarget] } },
                        { firebase_image_url: { $in: candidates } },
                    ],
                }),
                User.exists({
                    $or: [{ avatar_url: { $in: candidates } }, { signature_url: { $in: candidates } }],
                }),
                Magazine.exists({
                    $or: [
                        { thumbnail_url: { $in: candidates } },
                        { thumbnail_storage_path: { $in: [storageKey, rawTarget] } },
                        { "pages.url": { $in: candidates } },
                        { "pages.storagePath": { $in: [storageKey, rawTarget] } },
                    ],
                }),
                Notice.exists({
                    $or: [
                        { "images.path": { $in: [storageKey, rawTarget] } },
                        { "images.url": { $in: candidates } },
                    ],
                }),
            ]);
            if (refQuote || refArtwork || refUser || refMagazine || refNotice) {
                return NextResponse.json({ success: true, deleted: false, skippedReferenced: true });
            }
            authorized = true;
        }

        // 2) 미저장 임시 업로드 취소용 서명 토큰 확인
        //    단, 이미 DB(LogisticsQuote/Artwork/User)에 영구 저장된 파일은 토큰만으로 삭제 불가
        if (!authorized && deleteToken && verifyDeleteToken(storageKey, deleteToken)) {
            const ip = getClientIp(request);
            const rl = checkRateLimit(`storage_delete:${ip}`, 60, 10 * 60 * 1000);
            if (!rl.allowed) {
                return NextResponse.json(
                    { error: `삭제 요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.` },
                    { status: 429 }
                );
            }

            const conn = await dbConnect();
            if (!conn) {
                return NextResponse.json({ error: "데이터베이스 연결에 실패했습니다." }, { status: 500 });
            }

            const [refQuote, refArtwork, refUser] = await Promise.all([
                LogisticsQuote.exists({
                    $or: [
                        { "site_photos.url": publicUrl },
                        { "artworks.photos": publicUrl },
                        { "contract.signature_storage_url": publicUrl },
                    ],
                }),
                Artwork.exists({
                    $or: [{ firebase_storage_path: storageKey }, { firebase_image_url: publicUrl }],
                }),
                User.exists({
                    $or: [{ avatar_url: publicUrl }, { signature_url: publicUrl }],
                }),
            ]);

            if (refQuote || refArtwork || refUser) {
                return NextResponse.json(
                    { error: "이미 저장된 파일은 임시 삭제 토큰으로 제거할 수 없습니다." },
                    { status: 403 }
                );
            }
            authorized = true;
        }

        // 3) 일반/파트너 로그인 세션의 DB 소유권 기반 삭제 검증 (IDOR 차단)
        if (!authorized) {
            if (!auth.ok) {
                return NextResponse.json({ error: auth.error }, { status: 401 });
            }

            const conn = await dbConnect();
            if (!conn) {
                return NextResponse.json({ error: "데이터베이스 연결에 실패했습니다." }, { status: 500 });
            }

            if (folder === "profiles" || folder === "avatars") {
                const [isMine, ownedByOther] = await Promise.all([
                    User.exists({
                        _id: auth.user.id,
                        $or: [{ avatar_url: publicUrl }, { signature_url: publicUrl }],
                    }),
                    User.exists({
                        _id: { $ne: auth.user.id },
                        $or: [{ avatar_url: publicUrl }, { signature_url: publicUrl }],
                    }),
                ]);
                if (isMine && !ownedByOther) {
                    authorized = true;
                }
            } else if (
                folder === "artworks" &&
                auth.user.role === "partner" &&
                auth.user.status === "approved"
            ) {
                const [isMine, ownedByOther] = await Promise.all([
                    Artwork.exists({
                        artist_id: auth.user.id,
                        $or: [{ firebase_storage_path: storageKey }, { firebase_image_url: publicUrl }],
                    }),
                    Artwork.exists({
                        artist_id: { $ne: auth.user.id },
                        $or: [{ firebase_storage_path: storageKey }, { firebase_image_url: publicUrl }],
                    }),
                ]);
                if (isMine && !ownedByOther) {
                    authorized = true;
                }
            }

            if (!authorized) {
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
