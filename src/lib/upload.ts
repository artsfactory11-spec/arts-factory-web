import imageCompression from 'browser-image-compression';
import { storage } from './firebase';
import { ref, uploadBytesResumable, getDownloadURL } from "firebase/storage";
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
]);
const ALLOWED_EXT_REGEX = /\.(jpe?g|png|webp|gif|tiff?)$/i;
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

    const isAllowedMime = file.type ? ALLOWED_MIME_TYPES.has(file.type.toLowerCase()) : false;
    const isAllowedExt = ALLOWED_EXT_REGEX.test(file.name);
    if (!isAllowedMime && !isAllowedExt) {
        throw new Error('지원하지 않는 이미지 형식입니다. (JPG, PNG, WebP, GIF, TIFF만 가능)');
    }

    try {
        let fileToCompress = file;
        const isTiff =
            file.type === 'image/tiff' ||
            file.name.toLowerCase().endsWith('.tif') ||
            file.name.toLowerCase().endsWith('.tiff');

        if (isTiff) {
            fileToCompress = await convertTiffToPngFile(file);
        }

        const compressionOptions = {
            maxSizeMB,
            maxWidthOrHeight,
            initialQuality,
            useWebWorker: true,
            fileType: 'image/webp' as const,
        };

        const compressedFile = await imageCompression(fileToCompress, compressionOptions);
        const outputMime =
            compressedFile.type === 'image/webp'
                ? 'image/webp'
                : compressedFile.type || 'image/webp';
        const outputExt = outputMime === 'image/webp' ? 'webp' : outputMime.split('/')[1] || 'webp';

        const baseName = fileToCompress.name.split('.')[0].replace(/[^a-z0-9]/gi, '_').toLowerCase().slice(0, 40) || 'image';
        const randomSuffix = Math.random().toString(36).substring(2, 8);
        const storagePath = `${cleanFolder}/${Date.now()}_${randomSuffix}_${baseName}.${outputExt}`;
        const storageRef = ref(storage, storagePath);

        const uploadTask = uploadBytesResumable(storageRef, compressedFile, {
            contentType: outputMime,
            cacheControl: 'public, max-age=31536000, immutable',
        });

        return new Promise<{ downloadURL: string; storagePath: string }>((resolve, reject) => {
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
                        resolve({ downloadURL, storagePath });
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
