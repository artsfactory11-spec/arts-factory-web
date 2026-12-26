"use client";

import React, { useState, useRef, useEffect } from 'react';
import {
    Save,
    Image as ImageIcon,
    Loader2,
    CheckCircle2,
    ChevronLeft,
    ChevronRight,
    Upload,
    Sparkles,
    FileText,
    Images,
    FileUp,
    Trash2,
    Star,
    Rows3,
    GalleryHorizontal,
} from 'lucide-react';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import { renderPdfToImageFiles } from '@/lib/pdf-to-images';
import { createMagazine, updateMagazine } from '@/app/actions/magazine';
import Image from 'next/image';
import { useToast } from '@/components/common/UIProvider';

const MAX_MAGAZINE_PAGES = 40;

const MAGAZINE_TEMPLATES: {
    id: string;
    label: string;
    category: string;
    title: string;
    content: string;
}[] = [
    {
        id: 'curation',
        label: '공간 큐레이션 사례',
        category: 'Story',
        title: '[공간 큐레이션] 기업 라운지와 로비에 어울리는 원화 렌탈 가이드',
        content:
            '공간의 첫인상을 결정짓는 로비와 라운지에 원화 한 점이 더해지면 브랜드의 분위기가 완전히 달라집니다.\n\n1. 공간 규모에 맞는 호수 선정\n- 20~30평대 회의실 및 접견실: 20호~30호 단품 또는 10호 2점 연작\n- 대형 로비 및 복도: 50호~100호 이상의 대형 원화로 시선 집중\n\n2. 계절·전시 주기에 맞춘 교체 운영\n아트팩토리 원화 렌탈은 최소 3개월 약정 후 공간 분위기에 맞춰 작품을 유연하게 교체할 수 있으며, 법인 렌탈 비용은 전액 손금(비용) 처리가 가능합니다.\n\n3. 전문 설치(DP)까지 원스톱\n작품 선정부터 자체 미술품 전용 차량 운송, 레이저 수평 설치까지 한 번에 지원합니다.',
    },
    {
        id: 'interview',
        label: '작가 인터뷰',
        category: 'Interview',
        title: '[작가 노트] 빛과 질감으로 일상의 온도를 담다 — 전속 파트너 작가 인터뷰',
        content:
            '작가의 작업실은 작품이 세상과 만나기 전 가장 치열한 시간이 머무는 공간입니다.\n\nQ. 이번 시리즈에서 가장 중요하게 다룬 주제는 무엇인가요?\nA. 일상 속에서 무심코 지나치는 계절의 결, 그리고 그 안에 머무는 빛의 온도를 캔버스 위에 겹겹이 쌓아 올리고자 했습니다.\n\nQ. 어떤 공간에 작품이 걸리길 바라시나요?\nA. 하루를 시작하고 마무리하는 거실이나, 잠시 숨을 고르는 사무실 라운지에서 편안한 쉼표가 되었으면 합니다.\n\n아트팩토리 갤러리에서 작가님의 전체 포트폴리오와 렌탈·소장 가능 작품을 확인해 보세요.',
    },
    {
        id: 'logistics',
        label: '아트물류 비하인드',
        category: 'Exhibition',
        title: '[아트물류 현장] 대형 원화·유리 액자 전시 반입 및 설치(DP) 체크리스트',
        content:
            '미술품 운송은 일반 화물과 달리 진동·습도·접촉 충격에 대한 세심한 사전 설계가 필수입니다.\n\n1. 반입 동선 사전 점검\n화물 엘리베이터 내경, 출입문 폭, 계단 회전 반경을 사전에 확인해 현장 리스크를 줄입니다.\n\n2. 작품 재질별 맞춤 포장\n캔버스 원화, 유리·아크릴 액자, 입체 조각품에 맞춰 무산지·완충재·전용 크레이트 포장을 적용합니다.\n\n3. 전시장 수평 설치(DP) 및 철수\n레이저 레벨기를 활용한 정밀 설치와 전시 종료 후 원상 철수까지 전문 팀이 안전하게 책임집니다.',
    },
];

export interface IMagazinePage {
    url: string;
    storagePath?: string;
    caption?: string;
}

export interface IMagazine {
    _id?: string;
    title: string;
    content: string;
    summary?: string;
    layoutType?: 'article' | 'image_magazine';
    defaultViewMode?: 'vertical' | 'slide';
    pages?: IMagazinePage[];
    category: string;
    thumbnail_url: string;
    thumbnail_storage_path?: string;
    is_published: boolean;
    createdAt?: string | Date;
}

interface AdminMagazineEditorViewProps {
    initialData?: IMagazine;
    onBack: () => void;
    onSuccess: () => void;
}

export default function AdminMagazineEditorView({
    initialData,
    onBack,
    onSuccess,
}: AdminMagazineEditorViewProps) {
    const toast = useToast();
    const [loading, setLoading] = useState(false);
    const [uploadStatus, setUploadStatus] = useState<string | null>(null);
    const [success, setSuccess] = useState(false);
    const [isDragging, setIsDragging] = useState(false);

    const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(
        initialData?.thumbnail_url || null
    );
    const fileInputRef = useRef<HTMLInputElement>(null);
    const multiImageInputRef = useRef<HTMLInputElement>(null);
    const pdfInputRef = useRef<HTMLInputElement>(null);

    const [formData, setFormData] = useState<{
        title: string;
        content: string;
        summary: string;
        layoutType: 'article' | 'image_magazine';
        defaultViewMode: 'vertical' | 'slide';
        pages: IMagazinePage[];
        category: string;
        thumbnail_url: string;
        thumbnail_storage_path: string;
        is_published: boolean;
    }>({
        title: initialData?.title || '',
        content: initialData?.content || '',
        summary: initialData?.summary || '',
        layoutType: initialData?.layoutType === 'image_magazine' ? 'image_magazine' : 'article',
        defaultViewMode: initialData?.defaultViewMode === 'slide' ? 'slide' : 'vertical',
        pages: Array.isArray(initialData?.pages)
            ? initialData.pages.map((p) => ({
                  url: p.url,
                  storagePath: p.storagePath || '',
                  caption: p.caption || '',
              }))
            : [],
        category: initialData?.category || 'Story',
        thumbnail_url: initialData?.thumbnail_url || '',
        thumbnail_storage_path: initialData?.thumbnail_storage_path || '',
        is_published: initialData?.is_published ?? true,
    });

    const isImageMagazine = formData.layoutType === 'image_magazine';

    const uploadedTempPathsRef = useRef<Set<string>>(new Set());
    const savedRef = useRef(false);

    useEffect(() => {
        const tempPaths = uploadedTempPathsRef.current;
        return () => {
            if (!savedRef.current && tempPaths.size > 0) {
                for (const target of tempPaths) {
                    deleteStorageFileByUrl(target).catch(() => {});
                }
            }
        };
    }, []);

    const handleInputChange = (
        e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>
    ) => {
        const { name, value, type } = e.target;
        const val = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;
        setFormData((prev) => ({ ...prev, [name]: val }));
    };

    const handleThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setLoading(true);
        setUploadStatus('대표 썸네일 업로드 중...');
        try {
            const { downloadURL, storagePath } = await uploadImageAsWebP(file, 'magazine', {
                maxSizeMB: 1.5,
                maxWidthOrHeight: 1920,
                initialQuality: 0.9,
            });

            const newTarget = storagePath || downloadURL;
            uploadedTempPathsRef.current.add(newTarget);

            setThumbnailPreview(downloadURL);
            setFormData((prev) => ({
                ...prev,
                thumbnail_url: downloadURL,
                thumbnail_storage_path: storagePath,
            }));
            toast.success('대표 썸네일이 등록되었습니다.');
        } catch (error) {
            console.error('Image upload failed:', error);
            toast.error('이미지 업로드에 실패했습니다.');
        } finally {
            setLoading(false);
            setUploadStatus(null);
            e.target.value = '';
        }
    };

    const uploadPageFilesSequentially = async (files: File[], label: string) => {
        if (files.length === 0) return;

        const remaining = MAX_MAGAZINE_PAGES - formData.pages.length;
        if (remaining <= 0) {
            toast.error(`매거진 페이지는 최대 ${MAX_MAGAZINE_PAGES}장까지 등록할 수 있습니다.`);
            return;
        }

        const targets = files.slice(0, remaining);
        if (files.length > remaining) {
            toast.error(`최대 ${MAX_MAGAZINE_PAGES}장 제한으로 앞 ${remaining}장만 추가됩니다.`);
        }

        const uploaded: IMagazinePage[] = [];
        for (let i = 0; i < targets.length; i++) {
            const file = targets[i];
            setUploadStatus(`${label} 업로드 중... (${i + 1}/${targets.length})`);
            try {
                const { downloadURL, storagePath } = await uploadImageAsWebP(file, 'magazine', {
                    maxSizeMB: 1.5,
                    maxWidthOrHeight: 1920,
                    initialQuality: 0.9,
                });
                const tempKey = storagePath || downloadURL;
                uploadedTempPathsRef.current.add(tempKey);
                uploaded.push({
                    url: downloadURL,
                    storagePath: storagePath || '',
                    caption: '',
                });
            } catch (err) {
                console.error('Page upload failed:', err);
                toast.error(`${i + 1}번째 이미지 업로드에 실패했습니다.`);
            }
        }

        if (uploaded.length > 0) {
            setFormData((prev) => {
                const nextPages = [...prev.pages, ...uploaded];
                const shouldSetThumb = !prev.thumbnail_url;
                const nextThumbUrl = shouldSetThumb ? uploaded[0].url : prev.thumbnail_url;
                const nextThumbPath = shouldSetThumb
                    ? uploaded[0].storagePath || ''
                    : prev.thumbnail_storage_path;
                if (shouldSetThumb) {
                    setThumbnailPreview(nextThumbUrl);
                }
                return {
                    ...prev,
                    pages: nextPages,
                    thumbnail_url: nextThumbUrl,
                    thumbnail_storage_path: nextThumbPath,
                };
            });
            toast.success(`${uploaded.length}페이지가 추가되었습니다.`);
        }
    };

    const handleMultiImageUpload = async (files: FileList | File[] | null) => {
        if (!files || files.length === 0) return;
        const imageFiles = Array.from(files).filter((f) => {
            const type = (f.type || '').toLowerCase();
            return type.startsWith('image/') || /\.(jpe?g|png|webp|gif|tiff?|avif|bmp|heic|heif)$/i.test(f.name);
        });
        if (imageFiles.length === 0) {
            toast.error('이미지 파일만 선택해 주세요.');
            return;
        }

        setLoading(true);
        try {
            await uploadPageFilesSequentially(imageFiles, '이미지');
        } finally {
            setLoading(false);
            setUploadStatus(null);
            if (multiImageInputRef.current) multiImageInputRef.current.value = '';
        }
    };

    const handlePdfUpload = async (pdfFile: File | null | undefined) => {
        if (!pdfFile) return;

        const remaining = MAX_MAGAZINE_PAGES - formData.pages.length;
        if (remaining <= 0) {
            toast.error(`매거진 페이지는 최대 ${MAX_MAGAZINE_PAGES}장까지 등록할 수 있습니다.`);
            if (pdfInputRef.current) pdfInputRef.current.value = '';
            return;
        }

        setLoading(true);
        setUploadStatus('PDF 파일을 분석하고 있습니다...');
        try {
            const { files, totalPages, truncated } = await renderPdfToImageFiles(pdfFile, {
                maxPages: remaining,
                maxDimension: 1920,
                quality: 0.9,
                onProgress: (current, total) => {
                    setUploadStatus(`PDF 페이지 변환 중... (${current}/${total})`);
                },
            });

            if (truncated) {
                toast.error(
                    `전체 ${totalPages}페이지 중 최대 한도(${MAX_MAGAZINE_PAGES}장)에 맞춰 ${files.length}페이지만 변환했습니다.`
                );
            }

            await uploadPageFilesSequentially(files, 'PDF 페이지');
        } catch (err) {
            console.error('PDF import failed:', err);
            const message =
                err instanceof Error
                    ? err.message
                    : 'PDF 변환 중 오류가 발생했습니다.';
            toast.error(message);
        } finally {
            setLoading(false);
            setUploadStatus(null);
            if (pdfInputRef.current) pdfInputRef.current.value = '';
        }
    };

    const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
        e.preventDefault();
        setIsDragging(false);
        if (loading) return;

        const droppedFiles = Array.from(e.dataTransfer.files || []);
        if (droppedFiles.length === 0) return;

        const pdfFile = droppedFiles.find(
            (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf')
        );
        if (pdfFile) {
            await handlePdfUpload(pdfFile);
            return;
        }

        await handleMultiImageUpload(droppedFiles);
    };

    const handleMovePage = (index: number, direction: -1 | 1) => {
        const targetIndex = index + direction;
        setFormData((prev) => {
            if (targetIndex < 0 || targetIndex >= prev.pages.length) return prev;
            const nextPages = [...prev.pages];
            const [moved] = nextPages.splice(index, 1);
            nextPages.splice(targetIndex, 0, moved);
            return { ...prev, pages: nextPages };
        });
    };

    const handleSetAsCover = (page: IMagazinePage) => {
        setThumbnailPreview(page.url);
        setFormData((prev) => ({
            ...prev,
            thumbnail_url: page.url,
            thumbnail_storage_path: page.storagePath || '',
        }));
        toast.success('선택한 페이지가 대표 썸네일(표지)로 지정되었습니다.');
    };

    const handleRemovePage = (index: number) => {
        setFormData((prev) => {
            const removed = prev.pages[index];
            const nextPages = prev.pages.filter((_, i) => i !== index);
            let nextThumbUrl = prev.thumbnail_url;
            let nextThumbPath = prev.thumbnail_storage_path;

            if (removed && prev.thumbnail_url === removed.url) {
                if (nextPages.length > 0) {
                    nextThumbUrl = nextPages[0].url;
                    nextThumbPath = nextPages[0].storagePath || '';
                } else {
                    nextThumbUrl = '';
                    nextThumbPath = '';
                }
                setThumbnailPreview(nextThumbUrl || null);
            }

            return {
                ...prev,
                pages: nextPages,
                thumbnail_url: nextThumbUrl,
                thumbnail_storage_path: nextThumbPath,
            };
        });
    };

    const handleCaptionChange = (index: number, caption: string) => {
        setFormData((prev) => {
            const nextPages = prev.pages.map((p, i) =>
                i === index ? { ...p, caption } : p
            );
            return { ...prev, pages: nextPages };
        });
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();

        if (!formData.title.trim()) {
            toast.error('제목을 입력해 주세요.');
            return;
        }

        if (isImageMagazine) {
            if (formData.pages.length === 0) {
                toast.error('이미지 매거진은 최소 1장 이상의 페이지 이미지가 필요합니다.');
                return;
            }
        } else {
            if (!formData.content.trim() || !formData.thumbnail_url) {
                toast.error('제목, 내용, 대표 썸네일은 필수 항목입니다.');
                return;
            }
        }

        const payload = {
            ...formData,
            thumbnail_url: isImageMagazine
                ? formData.thumbnail_url || formData.pages[0]?.url || ''
                : formData.thumbnail_url,
            thumbnail_storage_path: isImageMagazine
                ? formData.thumbnail_url
                    ? formData.thumbnail_storage_path
                    : formData.pages[0]?.storagePath || ''
                : formData.thumbnail_storage_path,
        };

        setLoading(true);
        try {
            const res =
                initialData && initialData._id
                    ? await updateMagazine(initialData._id, payload)
                    : await createMagazine(payload);

            if (res.success) {
                savedRef.current = true;

                // 최종 저장에서 참조하는 스토리지 키 집합
                const keptTargets = new Set<string>();
                const savedThumb = payload.thumbnail_storage_path || payload.thumbnail_url;
                if (savedThumb) keptTargets.add(savedThumb);
                for (const p of payload.pages) {
                    const key = p.storagePath || p.url;
                    if (key) keptTargets.add(key);
                }

                // 기존 문서 및 이번 세션 임시 업로드 중 더 이상 쓰지 않는 파일 정리
                const orphanCandidates = new Set<string>(uploadedTempPathsRef.current);
                if (initialData?._id) {
                    const oldThumb = initialData.thumbnail_storage_path || initialData.thumbnail_url;
                    if (oldThumb) orphanCandidates.add(oldThumb);
                    if (Array.isArray(initialData.pages)) {
                        for (const p of initialData.pages) {
                            const key = p.storagePath || p.url;
                            if (key) orphanCandidates.add(key);
                        }
                    }
                }

                for (const target of orphanCandidates) {
                    if (!keptTargets.has(target)) {
                        deleteStorageFileByUrl(target).catch(() => {});
                    }
                }

                setSuccess(true);
                toast.success(
                    initialData ? '매거진 기사가 수정되었습니다.' : '매거진 기사가 등록되었습니다.'
                );
                setTimeout(onSuccess, 900);
            } else {
                toast.error(res.error || '매거진 등록에 실패했습니다.');
            }
        } catch (error) {
            console.error('Failed to save magazine:', error);
            toast.error('서버 오류가 발생했습니다.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex flex-wrap items-center justify-between gap-4 mb-8 sm:mb-10">
                <button
                    type="button"
                    onClick={onBack}
                    className="flex items-center gap-2 text-gray-600 hover:text-black transition-colors font-bold text-sm"
                >
                    <ChevronLeft className="w-5 h-5" /> 목록으로 돌아가기
                </button>
                <div className="flex items-center gap-3">
                    {uploadStatus && (
                        <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-[#F4F1EE] border border-[#C5A059]/30 text-xs font-bold text-[#9e7c38]">
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            {uploadStatus}
                        </span>
                    )}
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={loading || success}
                        className="flex items-center gap-2 px-6 sm:px-8 py-3.5 sm:py-4 bg-black text-white rounded-2xl text-sm font-bold hover:bg-gray-800 active:scale-95 transition-all shadow-xl shadow-black/10 disabled:bg-gray-100 disabled:text-gray-600"
                    >
                        {loading ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                        ) : success ? (
                            <CheckCircle2 className="w-4 h-4 text-green-400" />
                        ) : (
                            <Save className="w-4 h-4" />
                        )}
                        {success
                            ? '저장 완료'
                            : initialData
                              ? '매거진 수정하기'
                              : isImageMagazine
                                ? '매거진 등록하기'
                                : '기사 등록하기'}
                    </button>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-8">
                {/* 작성 모드 선택 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 sm:gap-4">
                    <button
                        type="button"
                        onClick={() =>
                            setFormData((prev) => ({ ...prev, layoutType: 'article' }))
                        }
                        aria-pressed={!isImageMagazine}
                        className={`p-5 rounded-3xl border-2 text-left transition-all flex items-start gap-4 ${
                            !isImageMagazine
                                ? 'border-black bg-black text-white shadow-lg shadow-black/10'
                                : 'border-gray-100 bg-white text-gray-800 hover:border-gray-300'
                        }`}
                    >
                        <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                                !isImageMagazine ? 'bg-white/15 text-white' : 'bg-gray-100 text-gray-700'
                            }`}
                        >
                            <FileText className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                            <p className="font-bold text-sm">텍스트 기사</p>
                            <p
                                className={`text-xs leading-relaxed ${
                                    !isImageMagazine ? 'text-gray-300' : 'text-gray-500'
                                }`}
                            >
                                대표 썸네일 1장과 에디토리얼 본문 글로 작성
                            </p>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() =>
                            setFormData((prev) => ({ ...prev, layoutType: 'image_magazine' }))
                        }
                        aria-pressed={isImageMagazine}
                        className={`p-5 rounded-3xl border-2 text-left transition-all flex items-start gap-4 ${
                            isImageMagazine
                                ? 'border-black bg-black text-white shadow-lg shadow-black/10'
                                : 'border-gray-100 bg-white text-gray-800 hover:border-gray-300'
                        }`}
                    >
                        <div
                            className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                                isImageMagazine ? 'bg-[#C5A059] text-black' : 'bg-[#F4F1EE] text-[#9e7c38]'
                            }`}
                        >
                            <Images className="w-5 h-5" />
                        </div>
                        <div className="space-y-1">
                            <p className="font-bold text-sm">이미지 매거진 (슬라이드 · PDF)</p>
                            <p
                                className={`text-xs leading-relaxed ${
                                    isImageMagazine ? 'text-gray-300' : 'text-gray-500'
                                }`}
                            >
                                완성된 16:9 이미지 다중 업로드 또는 PDF 자동 변환
                            </p>
                        </div>
                    </button>
                </div>

                {/* 초안 템플릿 빠른 불러오기 (텍스트 기사 신규 작성 시) */}
                {!initialData?._id && !isImageMagazine && (
                    <div className="bg-[#F4F1EE]/80 border border-[#C5A059]/30 rounded-3xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="flex items-center gap-2 text-xs font-bold text-[#9e7c38]">
                            <Sparkles className="w-4 h-4 shrink-0" />
                            <span>빠른 초안 템플릿 불러오기 (제목·본문 자동 채움)</span>
                        </div>
                        <div className="flex flex-wrap gap-2">
                            {MAGAZINE_TEMPLATES.map((tpl) => (
                                <button
                                    key={tpl.id}
                                    type="button"
                                    onClick={() => {
                                        setFormData((prev) => ({
                                            ...prev,
                                            category: tpl.category,
                                            title: tpl.title,
                                            content: tpl.content,
                                        }));
                                        toast.success(
                                            `"${tpl.label}" 초안이 적용되었습니다. 썸네일을 등록해 발행하세요.`
                                        );
                                    }}
                                    className="px-3.5 py-1.5 bg-white border border-gray-200 hover:border-black rounded-full text-xs font-bold text-charcoal transition-colors"
                                >
                                    {tpl.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* 이미지 매거진 전용: 다중 이미지 & PDF 업로드 + 페이지 관리 */}
                {isImageMagazine && (
                    <div className="bg-white p-5 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                            <div>
                                <h3 className="text-base font-bold text-gray-900">
                                    매거진 페이지 등록 ({formData.pages.length} / {MAX_MAGAZINE_PAGES})
                                </h3>
                                <p className="text-xs text-gray-500 mt-1">
                                    최대 1920px 고화질 WebP로 자동 변환되어 작은 글씨도 선명하게 유지됩니다.
                                </p>
                            </div>
                        </div>

                        {/* 드래그&드롭 업로드 영역 */}
                        <div
                            onDragOver={(e) => {
                                e.preventDefault();
                                setIsDragging(true);
                            }}
                            onDragLeave={() => setIsDragging(false)}
                            onDrop={handleDrop}
                            className={`rounded-3xl border-2 border-dashed p-6 sm:p-10 text-center transition-all ${
                                isDragging
                                    ? 'border-[#C5A059] bg-[#F4F1EE]/80'
                                    : 'border-gray-200 bg-gray-50/70 hover:border-gray-300'
                            }`}
                        >
                            <div className="w-14 h-14 bg-white rounded-2xl shadow-sm flex items-center justify-center mx-auto mb-4">
                                <Upload className="w-6 h-6 text-gray-700" />
                            </div>
                            <p className="text-sm font-bold text-gray-900 mb-1">
                                여러 장의 슬라이드 이미지 또는 PDF 1개를 끌어다 놓으세요
                            </p>
                            <p className="text-xs text-gray-500 mb-6">
                                첫 번째 이미지가 자동으로 대표 썸네일(표지)로 지정됩니다. (JPG, PNG, WebP, PDF 지원)
                            </p>

                            <div className="flex flex-wrap items-center justify-center gap-3">
                                <button
                                    type="button"
                                    disabled={loading}
                                    onClick={() => multiImageInputRef.current?.click()}
                                    className="inline-flex items-center gap-2 px-5 py-3 bg-black text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-gray-800 transition-colors disabled:opacity-40"
                                >
                                    <Images className="w-4 h-4" />
                                    이미지 다중 업로드
                                </button>
                                <button
                                    type="button"
                                    disabled={loading}
                                    onClick={() => pdfInputRef.current?.click()}
                                    className="inline-flex items-center gap-2 px-5 py-3 bg-white border border-gray-300 text-gray-900 rounded-xl text-xs sm:text-sm font-bold hover:border-black transition-colors disabled:opacity-40"
                                >
                                    <FileUp className="w-4 h-4 text-[#9e7c38]" />
                                    PDF 파일로 불러오기
                                </button>
                            </div>

                            <input
                                ref={multiImageInputRef}
                                type="file"
                                accept="image/*"
                                multiple
                                className="hidden"
                                onChange={(e) => handleMultiImageUpload(e.target.files)}
                            />
                            <input
                                ref={pdfInputRef}
                                type="file"
                                accept="application/pdf,.pdf"
                                className="hidden"
                                onChange={(e) => handlePdfUpload(e.target.files?.[0])}
                            />
                        </div>

                        {/* 업로드된 페이지 관리 그리드 */}
                        {formData.pages.length > 0 && (
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
                                {formData.pages.map((page, idx) => {
                                    const isCover = formData.thumbnail_url === page.url;
                                    return (
                                        <div
                                            key={`${page.url}-${idx}`}
                                            className={`rounded-2xl border p-3 space-y-2.5 bg-white transition-all ${
                                                isCover
                                                    ? 'border-[#C5A059] ring-2 ring-[#C5A059]/20'
                                                    : 'border-gray-100 hover:border-gray-300'
                                            }`}
                                        >
                                            <div className="relative aspect-[16/9] rounded-xl overflow-hidden bg-[#F7F6F3] border border-black/5">
                                                <Image
                                                    src={page.url}
                                                    alt={`페이지 ${idx + 1}`}
                                                    fill
                                                    sizes="(max-width: 640px) 100vw, 300px"
                                                    className="object-contain"
                                                />
                                                <span className="absolute top-2 left-2 px-2 py-0.5 rounded-md bg-black/75 text-white text-[11px] font-bold tabular-nums">
                                                    {String(idx + 1).padStart(2, '0')}
                                                </span>
                                                {isCover && (
                                                    <span className="absolute top-2 right-2 px-2 py-0.5 rounded-md bg-[#C5A059] text-black text-[11px] font-black inline-flex items-center gap-1">
                                                        <Star className="w-3 h-3 fill-current" /> 표지
                                                    </span>
                                                )}
                                            </div>

                                            <input
                                                type="text"
                                                value={page.caption || ''}
                                                onChange={(e) => handleCaptionChange(idx, e.target.value)}
                                                placeholder="페이지 설명 (선택)"
                                                className="w-full px-3 py-1.5 bg-gray-50 border border-gray-100 rounded-lg text-xs text-gray-800 focus:bg-white focus:border-black outline-none transition-colors"
                                            />

                                            <div className="flex items-center justify-between gap-1.5">
                                                <div className="flex items-center gap-1">
                                                    <button
                                                        type="button"
                                                        disabled={idx === 0}
                                                        onClick={() => handleMovePage(idx, -1)}
                                                        aria-label={`${idx + 1}페이지 앞으로 이동`}
                                                        className="p-1.5 rounded-lg bg-gray-50 text-gray-700 hover:bg-gray-200 disabled:opacity-30"
                                                    >
                                                        <ChevronLeft className="w-3.5 h-3.5" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={idx === formData.pages.length - 1}
                                                        onClick={() => handleMovePage(idx, 1)}
                                                        aria-label={`${idx + 1}페이지 뒤로 이동`}
                                                        className="p-1.5 rounded-lg bg-gray-50 text-gray-700 hover:bg-gray-200 disabled:opacity-30"
                                                    >
                                                        <ChevronRight className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>

                                                <div className="flex items-center gap-1">
                                                    {!isCover && (
                                                        <button
                                                            type="button"
                                                            onClick={() => handleSetAsCover(page)}
                                                            className="px-2 py-1 rounded-lg bg-[#F4F1EE] text-[#9e7c38] hover:bg-[#e8e1d7] text-[11px] font-bold"
                                                        >
                                                            표지로 지정
                                                        </button>
                                                    )}
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemovePage(idx)}
                                                        aria-label={`${idx + 1}페이지 삭제`}
                                                        className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-500 hover:text-white transition-colors"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* 기본 보기 방식 선택 */}
                        <div className="pt-4 border-t border-gray-100 space-y-2.5">
                            <p className="text-sm font-bold text-gray-900">방문자 기본 보기 방식</p>
                            <p className="text-xs text-gray-500">
                                방문자는 상세 페이지에서 언제든 [연속 보기 / 슬라이드 보기]를 자유롭게 전환할 수 있습니다.
                            </p>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                                <button
                                    type="button"
                                    aria-pressed={formData.defaultViewMode === 'vertical'}
                                    onClick={() =>
                                        setFormData((prev) => ({ ...prev, defaultViewMode: 'vertical' }))
                                    }
                                    className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl border text-left transition-all ${
                                        formData.defaultViewMode === 'vertical'
                                            ? 'border-black bg-black text-white'
                                            : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'
                                    }`}
                                >
                                    <Rows3 className="w-4 h-4 shrink-0" />
                                    <div>
                                        <p className="text-xs font-bold">세로 연속 보기 (추천)</p>
                                        <p
                                            className={`text-[11px] ${
                                                formData.defaultViewMode === 'vertical'
                                                    ? 'text-gray-300'
                                                    : 'text-gray-500'
                                            }`}
                                        >
                                            스크롤하며 매거진을 끊김 없이 감상
                                        </p>
                                    </div>
                                </button>

                                <button
                                    type="button"
                                    aria-pressed={formData.defaultViewMode === 'slide'}
                                    onClick={() =>
                                        setFormData((prev) => ({ ...prev, defaultViewMode: 'slide' }))
                                    }
                                    className={`flex items-center gap-3 px-4 py-3.5 rounded-2xl border text-left transition-all ${
                                        formData.defaultViewMode === 'slide'
                                            ? 'border-black bg-black text-white'
                                            : 'border-gray-200 bg-white text-gray-700 hover:border-gray-400'
                                    }`}
                                >
                                    <GalleryHorizontal className="w-4 h-4 shrink-0" />
                                    <div>
                                        <p className="text-xs font-bold">가로 슬라이드 보기</p>
                                        <p
                                            className={`text-[11px] ${
                                                formData.defaultViewMode === 'slide'
                                                    ? 'text-gray-300'
                                                    : 'text-gray-500'
                                            }`}
                                        >
                                            카드뉴스처럼 한 장씩 넘겨 보기
                                        </p>
                                    </div>
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* 대표 썸네일 업로드 (텍스트 기사: 필수 / 이미지 매거진: 별도 지정 시 교체) */}
                <div className="space-y-2">
                    {isImageMagazine && (
                        <div className="flex items-center justify-between px-1">
                            <span className="text-xs font-bold text-gray-700">
                                대표 썸네일 미리보기 (기본: 표지 1번 페이지)
                            </span>
                            <span className="text-[11px] text-gray-500">
                                클릭 시 별도 썸네일 이미지로 교체 가능
                            </span>
                        </div>
                    )}
                    <div
                        onClick={() => fileInputRef.current?.click()}
                        className={`w-full rounded-3xl border-2 border-dashed flex flex-col items-center justify-center cursor-pointer transition-all overflow-hidden relative group ${
                            isImageMagazine
                                ? 'aspect-[16/9] max-w-2xl bg-[#F7F6F3] border-gray-200 hover:border-black/30'
                                : 'aspect-[21/9] bg-gray-50 border-gray-100 hover:bg-white hover:border-black/10'
                        }`}
                    >
                        {thumbnailPreview ? (
                            <>
                                <Image
                                    src={thumbnailPreview}
                                    alt="Thumbnail Preview"
                                    fill
                                    className={isImageMagazine ? 'object-contain' : 'object-cover'}
                                />
                                <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                    <p className="text-white font-bold flex items-center gap-2 text-sm">
                                        <Upload className="w-5 h-5" /> 대표 썸네일 교체하기
                                    </p>
                                </div>
                            </>
                        ) : (
                            <div className="text-center space-y-4 px-4">
                                <div className="w-16 h-16 bg-white rounded-3xl flex items-center justify-center mx-auto shadow-sm">
                                    <ImageIcon className="w-8 h-8 text-gray-500" />
                                </div>
                                <div className="space-y-1">
                                    <p className="font-bold text-gray-900">
                                        {isImageMagazine
                                            ? '별도 대표 썸네일 등록 (선택)'
                                            : '대표 썸네일 이미지 등록'}
                                    </p>
                                    <p className="text-xs text-gray-600">
                                        {isImageMagazine
                                            ? '비워두면 1번 페이지가 자동으로 표지가 됩니다. (권장: 16:9)'
                                            : '권장 사이즈: 1200 x 515 (WebP 자동 변환)'}
                                    </p>
                                </div>
                            </div>
                        )}
                        <input
                            id="thumbnail_input"
                            type="file"
                            ref={fileInputRef}
                            className="hidden"
                            accept="image/*"
                            onClick={(e) => e.stopPropagation()}
                            onChange={handleThumbnailUpload}
                            title="썸네일 이미지 업로드"
                        />
                    </div>
                </div>

                {/* 공통 메타 정보 */}
                <div className="bg-white p-5 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6 sm:space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-2.5">
                            <label htmlFor="category" className="text-sm font-bold text-gray-900 ml-1">
                                카테고리 설정
                            </label>
                            <select
                                id="category"
                                name="category"
                                value={formData.category}
                                onChange={handleInputChange}
                                className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-gray-900 font-medium transition-all outline-none shadow-sm appearance-none"
                                title="매거진 카테고리 선택"
                            >
                                <option value="Story">Story</option>
                                <option value="Notice">Notice</option>
                                <option value="Interview">Interview</option>
                                <option value="Exhibition">Exhibition</option>
                            </select>
                        </div>
                        <div className="flex items-center justify-start md:justify-end md:pt-8">
                            <label
                                htmlFor="is_published"
                                className="flex items-center gap-3 cursor-pointer group focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-black rounded-full px-1 py-0.5"
                            >
                                <input
                                    id="is_published"
                                    type="checkbox"
                                    name="is_published"
                                    checked={formData.is_published}
                                    onChange={handleInputChange}
                                    className="sr-only"
                                />
                                <div
                                    className={`w-12 h-6 rounded-full transition-all relative ${
                                        formData.is_published ? 'bg-black' : 'bg-gray-200'
                                    }`}
                                >
                                    <div
                                        className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${
                                            formData.is_published ? 'left-7' : 'left-1'
                                        }`}
                                    />
                                </div>
                                <span
                                    className={`text-sm font-bold ${
                                        formData.is_published ? 'text-black' : 'text-gray-600'
                                    }`}
                                >
                                    {formData.is_published ? '기사 공개' : '비공개 저장'}
                                </span>
                            </label>
                        </div>
                    </div>

                    <div className="space-y-2.5">
                        <label htmlFor="title" className="text-sm font-bold text-gray-900 ml-1">
                            {isImageMagazine ? '매거진 제목' : '기사 제목'}
                        </label>
                        <input
                            id="title"
                            type="text"
                            name="title"
                            value={formData.title}
                            onChange={handleInputChange}
                            placeholder="전달하고 싶은 소식의 제목을 입력하세요."
                            className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-gray-900 font-bold text-lg sm:text-xl transition-all outline-none shadow-sm"
                        />
                    </div>

                    {isImageMagazine && (
                        <div className="space-y-2.5">
                            <label htmlFor="summary" className="text-sm font-bold text-gray-900 ml-1">
                                한 줄 요약문 (선택 — 검색·공유 미리보기용)
                            </label>
                            <input
                                id="summary"
                                type="text"
                                name="summary"
                                value={formData.summary}
                                onChange={handleInputChange}
                                maxLength={500}
                                placeholder="예: TV조선 <다음 생은 없으니까> 속 예술공장 작가 11인의 공간 큐레이션 이야기"
                                className="w-full px-5 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-gray-900 text-sm font-medium transition-all outline-none shadow-sm"
                            />
                        </div>
                    )}

                    <div className="space-y-2.5">
                        <label htmlFor="content" className="text-sm font-bold text-gray-900 ml-1">
                            {isImageMagazine ? '추가 본문 메모 (선택)' : '기사 본문 내용'}
                        </label>
                        <textarea
                            id="content"
                            name="content"
                            value={formData.content}
                            onChange={handleInputChange}
                            rows={isImageMagazine ? 6 : 15}
                            placeholder={
                                isImageMagazine
                                    ? '비워두셔도 등록됩니다. 매거진 하단에 함께 표시할 텍스트나 링크가 있다면 작성하세요. (HTML 지원)'
                                    : '여기에 소식을 작성하세요. (HTML 지원)'
                            }
                            className="w-full px-6 py-6 bg-gray-50 border-2 border-transparent rounded-3xl focus:bg-white focus:border-black text-gray-900 font-medium transition-all outline-none shadow-sm resize-none leading-relaxed"
                        />
                        {!isImageMagazine && (
                            <p className="text-xs text-gray-600 ml-2 italic">
                                * 추후 에디터(WYSIWYG) 라이브러리를 통해 고도화될 예정입니다.
                            </p>
                        )}
                    </div>
                </div>
            </form>
        </div>
    );
}
