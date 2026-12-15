import { DeleteObjectCommand } from "@aws-sdk/client-s3";
import dbConnect from "@/lib/mongodb";
import { extractStorageKey, getS3Client, getS3Config } from "@/lib/s3";
import Artwork from "@/models/Artwork";
import LogisticsQuote from "@/models/LogisticsQuote";
import Magazine from "@/models/Magazine";
import Notice from "@/models/Notice";
import User from "@/models/User";

/**
 * URL 또는 storage key가 자체 MinIO 스토리지를 가리키는 경우,
 * 허용된 폴더 접두사(예: ['profiles', 'avatars'] 또는 ['artworks']) 내부인지 검증합니다.
 */
export function isAllowedManagedStorageTarget(
    target: string | null | undefined,
    allowedFolders: readonly string[]
): boolean {
    if (!target || typeof target !== "string") return true;
    const trimmed = target.trim();
    if (!trimmed) return true;

    try {
        const config = getS3Config();
        const key = extractStorageKey(trimmed, config);
        // 외부 호스트(비관리 도메인) URL이면 키 추출이 null → 여기서는 통과(별도 sanitizeSafeUrl에서 검증)
        if (!key) return true;
        return allowedFolders.some((folder) => key.startsWith(`${folder}/`));
    } catch {
        // S3 env 미설정 환경(빌드/로컬 테스트)에서는 상대 경로 접두사만 확인
        if (!/^https?:\/\//i.test(trimmed)) {
            const clean = trimmed.replace(/^\/+/, "");
            return allowedFolders.some((folder) => clean.startsWith(`${folder}/`));
        }
        return true;
    }
}

/**
 * 서버 전용 MinIO 객체 안전 삭제 헬퍼:
 * 1) 반드시 지정된 allowedFolders 접두사 내부 키여야 함
 * 2) 전체 컬렉션(User/Artwork/LogisticsQuote/Magazine/Notice)에 잔여 참조가 0건일 때만 삭제
 * → 타인의 파일 URL을 본인 문서에 넣었다가 지우는 방식으로 전체 버킷을 무단 삭제하는 IDOR 회귀를 원천 차단합니다.
 */
export async function deleteOwnedObjectIfUnreferenced(
    target: string | null | undefined,
    allowedFolders: readonly string[]
): Promise<boolean> {
    if (!target || typeof target !== "string") return false;
    try {
        const { client, config } = getS3Client();
        const key = extractStorageKey(target, config);
        if (!key) return false;

        if (!allowedFolders.some((folder) => key.startsWith(`${folder}/`))) {
            console.warn(`Blocked out-of-scope S3 delete attempt for key: ${key}`);
            return false;
        }

        const conn = await dbConnect();
        if (!conn) return false;

        const publicUrl = `${config.publicBaseUrl}/${key}`;
        const candidates = Array.from(new Set([publicUrl, key, target.trim()].filter(Boolean)));

        const [userRef, artworkRef, logisticsRef, magazineRef, noticeRef] = await Promise.all([
            User.exists({
                $or: [{ avatar_url: { $in: candidates } }, { signature_url: { $in: candidates } }],
            }),
            Artwork.exists({
                $or: [
                    { firebase_storage_path: { $in: [key, target.trim()] } },
                    { firebase_image_url: { $in: candidates } },
                ],
            }),
            LogisticsQuote.exists({
                $or: [
                    { "site_photos.url": { $in: candidates } },
                    { "artworks.photos": { $in: candidates } },
                    { "contract.signature_storage_url": { $in: candidates } },
                ],
            }),
            Magazine.exists({ thumbnail_url: { $in: candidates } }),
            Notice.exists({
                $or: [
                    { "images.path": { $in: [key, target.trim()] } },
                    { "images.url": { $in: candidates } },
                ],
            }),
        ]);

        if (userRef || artworkRef || logisticsRef || magazineRef || noticeRef) {
            return false;
        }

        await client.send(
            new DeleteObjectCommand({
                Bucket: config.bucket,
                Key: key,
            })
        );
        return true;
    } catch (err) {
        console.warn("Safe server S3 delete warning:", err);
        return false;
    }
}
