'use client';

const MAX_PDF_BYTES = 50 * 1024 * 1024; // 50MB
const DEFAULT_MAX_PAGES = 40;
const DEFAULT_MAX_DIMENSION = 1920;
const DEFAULT_QUALITY = 0.9;

export interface PdfRenderOptions {
    maxPages?: number;
    maxDimension?: number;
    quality?: number;
    onProgress?: (current: number, total: number) => void;
}

export interface PdfRenderResult {
    files: File[];
    totalPages: number;
    truncated: boolean;
}

function sanitizeFileBaseName(name: string): string {
    const withoutExt = name.replace(/\.pdf$/i, '').trim() || 'magazine';
    const cleaned = withoutExt.replace(/[^\w가-힣-]+/g, '_').replace(/^_+|_+$/g, '');
    return (cleaned || 'magazine').slice(0, 60);
}

function canvasToImageBlob(
    canvas: HTMLCanvasElement,
    quality: number
): Promise<{ blob: Blob; ext: 'webp' | 'png'; mime: 'image/webp' | 'image/png' }> {
    return new Promise((resolve, reject) => {
        canvas.toBlob(
            (webpBlob) => {
                if (webpBlob) {
                    resolve({ blob: webpBlob, ext: 'webp', mime: 'image/webp' });
                    return;
                }
                // WebP 인코딩 미지원 브라우저 폴백
                canvas.toBlob((pngBlob) => {
                    if (!pngBlob) {
                        reject(new Error('PDF 페이지를 이미지로 변환하지 못했습니다.'));
                        return;
                    }
                    resolve({ blob: pngBlob, ext: 'png', mime: 'image/png' });
                }, 'image/png');
            },
            'image/webp',
            quality
        );
    });
}

/**
 * 브라우저에서 PDF 각 페이지를 고화질 이미지(WebP) File 배열로 변환합니다.
 * 반드시 클라이언트 컴포넌트 이벤트 핸들러에서만 호출하세요.
 */
export async function renderPdfToImageFiles(
    pdfFile: File,
    options: PdfRenderOptions = {}
): Promise<PdfRenderResult> {
    const {
        maxPages = DEFAULT_MAX_PAGES,
        maxDimension = DEFAULT_MAX_DIMENSION,
        quality = DEFAULT_QUALITY,
        onProgress,
    } = options;

    const lowerName = (pdfFile.name || '').toLowerCase();
    const lowerType = (pdfFile.type || '').toLowerCase();
    if (lowerType !== 'application/pdf' && !lowerName.endsWith('.pdf')) {
        throw new Error('PDF 파일(.pdf)만 선택할 수 있습니다.');
    }

    if (pdfFile.size > MAX_PDF_BYTES) {
        throw new Error('PDF 파일 크기는 50MB를 초과할 수 없습니다.');
    }

    const pdfjsLib = await import('pdfjs-dist');
    pdfjsLib.GlobalWorkerOptions.workerSrc = '/pdf.worker.min.mjs';

    const arrayBuffer = await pdfFile.arrayBuffer();
    const loadingTask = pdfjsLib.getDocument({ data: arrayBuffer });
    const pdf = await loadingTask.promise;

    const totalPages = pdf.numPages;
    if (totalPages === 0) {
        await loadingTask.destroy().catch(() => {});
        throw new Error('PDF에 표시할 페이지가 없습니다.');
    }

    const renderCount = Math.min(totalPages, maxPages);
    const truncated = totalPages > maxPages;
    const baseName = sanitizeFileBaseName(pdfFile.name);
    const files: File[] = [];

    try {
        for (let pageNum = 1; pageNum <= renderCount; pageNum++) {
            const page = await pdf.getPage(pageNum);
            const canvas = document.createElement('canvas');

            try {
                const baseViewport = page.getViewport({ scale: 1 });
                const maxSide = Math.max(baseViewport.width, baseViewport.height, 1);
                const scale = Math.min(3, maxDimension / maxSide);
                const viewport = page.getViewport({ scale });

                canvas.width = Math.max(1, Math.round(viewport.width));
                canvas.height = Math.max(1, Math.round(viewport.height));

                const ctx = canvas.getContext('2d', { alpha: false });
                if (!ctx) {
                    throw new Error('브라우저 캔버스 초기화에 실패했습니다.');
                }

                // 투명 배경 PDF가 검게 변하지 않도록 흰색 배경 채우기
                ctx.fillStyle = '#FFFFFF';
                ctx.fillRect(0, 0, canvas.width, canvas.height);

                await page.render({
                    canvasContext: ctx,
                    viewport,
                    canvas,
                }).promise;

                const { blob, ext, mime } = await canvasToImageBlob(canvas, quality);
                const pageLabel = String(pageNum).padStart(2, '0');
                const file = new File([blob], `${baseName}_p${pageLabel}.${ext}`, {
                    type: mime,
                });
                files.push(file);

                if (onProgress) {
                    onProgress(pageNum, renderCount);
                }
            } finally {
                page.cleanup();
                canvas.width = 0;
                canvas.height = 0;
            }
        }
    } finally {
        await pdf.cleanup().catch(() => {});
        await loadingTask.destroy().catch(() => {});
    }

    return {
        files,
        totalPages,
        truncated,
    };
}
