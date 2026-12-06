import imageCompression from 'browser-image-compression';
import { storage } from './firebase';
import { ref, uploadBytesResumable, getDownloadURL, deleteObject } from "firebase/storage";
import UTIF from 'utif';

interface UploadOptions {
    maxSizeMB?: number;
    maxWidthOrHeight?: number;
    initialQuality?: number;
    onProgress?: (progress: number) => void;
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

async function convertTiffToPngFile(tiffFile: File): Promise<File> {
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
        const outputExt = outputMime === 'image/webp' ? 'webp' : outputMime.split('/')[1] || 'webp';

        const rawBase = fileToCompress.name.replace(/\.[^.]+$/, '');
        const baseName = rawBase.replace(/[^a-z0-9]/gi, '_').toLowerCase().slice(0, 40) || 'photo';
        const randomSuffix = Math.random().toString(36).substring(2, 8);
        const storagePath = `${cleanFolder}/${Date.now()}_${randomSuffix}_${baseName}.${outputExt}`;
        const storageRef = ref(storage, storagePath);

        const uploadTask = uploadBytesResumable(storageRef, compressedFile, {
            contentType: outputMime,
            cacheControl: 'public, max-age=31536000, immutable',
        });

        const originalSize = file.size;
        const compressedSize = compressedFile.size;

        return new Promise<{
            downloadURL: string;
            storagePath: string;
            originalSize: number;
            compressedSize: number;
            mimeType: string;
        }>((resolve, reject) => {
            uploadTask.on(
                'state_changed',
                (snapshot) => {
                    const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                    if (onProgress) onProgress(progress);
                },
                (error) => {
                    console.error("Upload failed:", error);
                    reject(error);
                },
                async () => {
                    try {
                        const downloadURL = await getDownloadURL(uploadTask.snapshot.ref);
                        resolve({
                            downloadURL,
                            storagePath,
                            originalSize,
                            compressedSize,
                            mimeType: outputMime,
                        });
                    } catch (err) {
                        reject(err);
                    }
                }
            );
        });
    } catch (error) {
        console.error("WebP conversion or upload error:", error);
        throw error;
    }
}

/**
 * Firebase Storage 다운로드 URL(또는 gs:// URL)에 해당하는 실제 저장 파일을 안전하게 삭제합니다.
 * 이미 삭제된 파일이거나 Firebase Storage URL이 아닌 경우 예외를 던지지 않고 false를 반환합니다.
 */
export async function deleteStorageFileByUrl(downloadUrl?: string | null): Promise<boolean> {
    if (!downloadUrl || typeof downloadUrl !== 'string') return false;
    const trimmed = downloadUrl.trim();
    const isFirebaseUrl =
        trimmed.startsWith('https://firebasestorage.googleapis.com/') ||
        trimmed.startsWith('https://storage.googleapis.com/') ||
        trimmed.startsWith('gs://');
    if (!isFirebaseUrl) return false;

    try {
        const fileRef = ref(storage, trimmed);
        await deleteObject(fileRef);
        return true;
    } catch (error: unknown) {
        const code = (error as { code?: string })?.code;
        if (code !== 'storage/object-not-found') {
            console.warn('Firebase Storage delete warning:', code || error);
        }
        return false;
    }
}

/**
 * 캔버스 서명 등 data:image/... URL을 File로 변환한 뒤 WebP로 압축하여 Firebase Storage에 저장합니다.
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
