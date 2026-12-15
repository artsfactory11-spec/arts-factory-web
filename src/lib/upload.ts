interface UploadOptions {
    maxSizeMB?: number;
    maxWidthOrHeight?: number;
    initialQuality?: number;
    onProgress?: (progress: number) => void;
}

interface PresignResponse {
    uploadUrl: string;
    downloadURL: string;
    storagePath: string;
    headers?: Record<string, string>;
    deleteToken?: string;
    error?: string;
}

const ALLOWED_FOLDERS = new Set(['artworks', 'magazine', 'profiles', 'notices', 'signatures', 'avatars', 'logistics']);
const ALLOWED_MIME_TYPES = new Set([
    'image/jpeg',
    'image/jpg',
    'image/png',
    'image/webp',
    'image/gif',
    'image/tiff',
    'image/avif',
    'image/bmp',
    'image/heic',
    'image/heif',
]);
const ALLOWED_EXT_REGEX = /\.(jpe?g|png|webp|gif|tiff?|avif|bmp|heic|heif)$/i;
const MAX_RAW_FILE_BYTES = 30 * 1024 * 1024; // 30MB raw input limit

// 공개 업로드(비로그인 물류 상담/서명)에서 같은 세션 내 즉시 취소 삭제를 허용하기 위한 서명 토큰 캐시
const recentDeleteTokens = new Map<string, string>();

async function convertTiffToPngFile(tiffFile: File): Promise<File> {
    const utifMod = await import('utif');
    const UTIF = utifMod.default ?? utifMod;
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
            try {
                const buffer = reader.result as ArrayBuffer;
                const ifds = UTIF.decode(buffer);
                if (!ifds || ifds.length === 0) {
                    reject(new Error('유효하지 않은 TIFF 이미지입니다.'));
                    return;
                }
                UTIF.decodeImage(buffer, ifds[0]);
                const rgba = UTIF.toRGBA8(ifds[0]);

                const canvas = document.createElement('canvas');
                canvas.width = ifds[0].width;
                canvas.height = ifds[0].height;
                const ctx = canvas.getContext('2d');
                if (!ctx) {
                    reject(new Error('Failed to get 2d context'));
                    return;
                }

                const imageData = ctx.createImageData(canvas.width, canvas.height);
                imageData.data.set(new Uint8ClampedArray(rgba.buffer));
                ctx.putImageData(imageData, 0, 0);

                canvas.toBlob((blob) => {
                    if (!blob) {
                        reject(new Error('Canvas to Blob conversion failed'));
                        return;
                    }
                    const dotIdx = tiffFile.name.lastIndexOf('.');
                    const nameBase = dotIdx > 0 ? tiffFile.name.substring(0, dotIdx) : tiffFile.name;
                    const newFile = new File([blob], `${nameBase}.png`, { type: 'image/png' });
                    resolve(newFile);
                }, 'image/png');
            } catch (error) {
                reject(error);
            }
        };
        reader.onerror = () => reject(reader.error || new Error('파일 읽기에 실패했습니다.'));
        reader.readAsArrayBuffer(tiffFile);
    });
}

function uploadViaPresignedPut(
    uploadUrl: string,
    file: Blob,
    headers: Record<string, string>,
    onProgress?: (progress: number) => void
): Promise<void> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', uploadUrl, true);

        for (const [key, value] of Object.entries(headers)) {
            xhr.setRequestHeader(key, value);
        }

        xhr.upload.onprogress = (event) => {
            if (onProgress && event.lengthComputable && event.total > 0) {
                const progress = Math.min(100, (event.loaded / event.total) * 100);
                onProgress(progress);
            }
        };

        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                if (onProgress) onProgress(100);
                resolve();
            } else {
                reject(new Error(`스토리지 업로드 실패 (HTTP ${xhr.status})`));
            }
        };

        xhr.onerror = () => {
            reject(new Error('스토리지 서버와 네트워크 연결에 실패했습니다. 잠시 후 다시 시도해 주세요.'));
        };

        xhr.onabort = () => {
            reject(new Error('업로드가 취소되었습니다.'));
        };

        xhr.send(file);
    });
}

export async function uploadImageAsWebP(
    file: File,
    folder: string,
    options: UploadOptions = {}
) {
    const {
        maxSizeMB = 1,
        maxWidthOrHeight = 1920,
        initialQuality = 0.82,
        onProgress
    } = options;

    const cleanFolder = folder.replace(/^\/+|\/+$/g, '').split('/')[0];
    if (!ALLOWED_FOLDERS.has(cleanFolder)) {
        throw new Error(`허용되지 않은 업로드 폴더입니다: ${folder}`);
    }

    if (file.size > MAX_RAW_FILE_BYTES) {
        throw new Error('파일 크기는 30MB를 초과할 수 없습니다.');
    }

    const lowerMime = (file.type || '').toLowerCase();
    const isAllowedMime = lowerMime
        ? ALLOWED_MIME_TYPES.has(lowerMime) || lowerMime.startsWith('image/')
        : false;
    const isAllowedExt = ALLOWED_EXT_REGEX.test(file.name);
    const isExtensionlessMobileCapture = !lowerMime && !file.name.includes('.');
    if (!isAllowedMime && !isAllowedExt && !isExtensionlessMobileCapture) {
        throw new Error('지원하지 않는 이미지 형식입니다. (JPG, PNG, WebP, GIF, TIFF 등 이미지 파일만 가능)');
    }

    const isHeic =
        lowerMime === 'image/heic' ||
        lowerMime === 'image/heif' ||
        /\.(heic|heif)$/i.test(file.name);

    try {
        let fileToCompress = file;
        const isTiff =
            lowerMime === 'image/tiff' ||
            file.name.toLowerCase().endsWith('.tif') ||
            file.name.toLowerCase().endsWith('.tiff');

        if (isTiff) {
            fileToCompress = await convertTiffToPngFile(file);
        }

        const baseCompressionOptions = {
            maxSizeMB,
            maxWidthOrHeight,
            initialQuality,
            fileType: 'image/webp' as const,
            exifOrientation: undefined,
        };

        const { default: imageCompression } = await import('browser-image-compression');
        let compressedFile: File;
        try {
            compressedFile = await imageCompression(fileToCompress, {
                ...baseCompressionOptions,
                useWebWorker: true,
            });
        } catch (workerErr) {
            // 카카오톡·네이버 인앱 브라우저 등 WebWorker 제한 환경 폴백
            try {
                compressedFile = await imageCompression(fileToCompress, {
                    ...baseCompressionOptions,
                    useWebWorker: false,
                });
            } catch {
                if (isHeic) {
                    throw new Error(
                        '이 브라우저에서 HEIC 원본 파일을 직접 변환할 수 없습니다. 아이폰 카메라 설정을 "높은 호환성(JPG)"으로 변경하거나 JPG/PNG 파일로 업로드해 주세요.'
                    );
                }
                throw workerErr;
            }
        }

        const outputMime =
            compressedFile.type === 'image/webp'
                ? 'image/webp'
                : compressedFile.type || 'image/webp';

        const presignRes = await fetch('/api/storage/presign', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                folder: cleanFolder,
                fileName: fileToCompress.name || 'photo.webp',
                contentType: outputMime,
                fileSize: compressedFile.size,
            }),
        });

        const presignData = (await presignRes.json().catch(() => ({}))) as PresignResponse;
        if (!presignRes.ok || !presignData.uploadUrl || !presignData.downloadURL || !presignData.storagePath) {
            throw new Error(presignData.error || `업로드 권한 발급에 실패했습니다. (HTTP ${presignRes.status})`);
        }

        const uploadHeaders = presignData.headers || {
            'Content-Type': outputMime,
            'Cache-Control': 'public, max-age=31536000, immutable',
        };

        await uploadViaPresignedPut(
            presignData.uploadUrl,
            compressedFile,
            uploadHeaders,
            onProgress
        );

        if (presignData.deleteToken) {
            recentDeleteTokens.set(presignData.downloadURL, presignData.deleteToken);
            recentDeleteTokens.set(presignData.storagePath, presignData.deleteToken);
        }

        return {
            downloadURL: presignData.downloadURL,
            storagePath: presignData.storagePath,
            originalSize: file.size,
            compressedSize: compressedFile.size,
            mimeType: outputMime,
        };
    } catch (error) {
        console.error('WebP conversion or upload error:', error);
        throw error;
    }
}

function isManagedStorageTarget(target: string): boolean {
    if (
        target.startsWith('https://firebasestorage.googleapis.com/') ||
        target.startsWith('https://storage.googleapis.com/') ||
        target.startsWith('gs://')
    ) {
        return false;
    }

    if (target.startsWith('http://') || target.startsWith('https://')) {
        const publicBase = (process.env.NEXT_PUBLIC_STORAGE_PUBLIC_BASE_URL || '').trim().replace(/\/+$/, '');
        if (publicBase && target.startsWith(`${publicBase}/`)) {
            return true;
        }
        return target.startsWith('https://img.artsfactory.co.kr/artsfactory/');
    }

    const firstSegment = target.replace(/^\/+/, '').split('/')[0];
    return ALLOWED_FOLDERS.has(firstSegment);
}

/**
 * 자체 MinIO 스토리지 URL 또는 상대 경로(예: artworks/...)에 해당하는 실제 저장 파일을 안전하게 삭제합니다.
 * 관리 대상이 아닌 외부/레거시 URL이거나 이미 삭제된 파일인 경우 예외를 던지지 않고 false를 반환합니다.
 */
export async function deleteStorageFileByUrl(downloadUrlOrPath?: string | null): Promise<boolean> {
    if (!downloadUrlOrPath || typeof downloadUrlOrPath !== 'string') return false;
    const trimmed = downloadUrlOrPath.trim();
    if (!trimmed || !isManagedStorageTarget(trimmed)) return false;

    try {
        const deleteToken = recentDeleteTokens.get(trimmed);
        const res = await fetch('/api/storage/delete', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
                target: trimmed,
                ...(deleteToken ? { deleteToken } : {}),
            }),
        });

        if (!res.ok) {
            console.warn('Storage delete warning:', res.status);
            return false;
        }

        const data = (await res.json().catch(() => ({}))) as { deleted?: boolean };
        if (deleteToken) {
            recentDeleteTokens.delete(trimmed);
        }
        return Boolean(data.deleted);
    } catch (error: unknown) {
        console.warn('Storage delete warning:', error);
        return false;
    }
}

/**
 * 캔버스 서명 등 data:image/... URL을 File로 변환한 뒤 WebP로 압축하여 자체 스토리지에 저장합니다.
 */
export async function uploadDataUrlAsWebP(
    dataUrl: string,
    folder: string,
    fileNameBase = 'signature',
    options: UploadOptions = {}
) {
    const res = await fetch(dataUrl);
    const blob = await res.blob();
    const ext = blob.type === 'image/png' ? 'png' : 'jpg';
    const file = new File([blob], `${fileNameBase}.${ext}`, {
        type: blob.type || 'image/png',
    });
    return uploadImageAsWebP(file, folder, {
        maxSizeMB: 0.3,
        maxWidthOrHeight: 1200,
        initialQuality: 0.9,
        ...options,
    });
}
