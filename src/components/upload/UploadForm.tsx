'use client';

import React, { useState, useEffect, useRef } from 'react';
import { createArtwork, updateArtwork } from '@/app/actions/artwork';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import {
    ARTWORK_CATEGORIES,
    ARTWORK_STYLES,
    ARTWORK_SUBJECTS,
    ARTWORK_SPACES,
    formatPriceInput,
    parsePriceInput,
} from '@/lib/artwork-form';
import { Upload, Image as ImageIcon, Loader2, CheckCircle2, ChevronDown, ArrowLeft, Camera } from 'lucide-react';
import Image from 'next/image';
import { motion, AnimatePresence } from 'framer-motion';

export interface PartnerArtworkEditData {
    _id: string;
    title: string;
    description?: string;
    category?: string;
    style?: string;
    subject?: string;
    season?: string;
    space?: string;
    size?: string;
    width?: number;
    height?: number;
    ho?: number;
    year?: string;
    material?: string;
    price?: number;
    rental_price?: number;
    status?: string;
    rejection_reason?: string;
    firebase_image_url: string;
    firebase_storage_path?: string;
}

interface UploadFormProps {
    artistId: string;
    initialData?: PartnerArtworkEditData | null;
    hideTitle?: boolean;
    onSuccess?: () => void;
    onCancel?: () => void;
}

export default function UploadForm({ artistId, initialData, hideTitle = false, onSuccess, onCancel }: UploadFormProps) {
    const isEdit = Boolean(initialData?._id);
    const isRejectedEdit = isEdit && initialData?.status === 'rejected';

    const [file, setFile] = useState<File | null>(null);
    const [preview, setPreview] = useState<string | null>(initialData?.firebase_image_url || null);
    const [isObjectUrl, setIsObjectUrl] = useState(false);
    const [isPreviewLoading, setIsPreviewLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(0);
    const [status, setStatus] = useState<'idle' | 'uploading' | 'success' | 'error'>('idle');
    const [errorMessage, setErrorMessage] = useState('');

    const [formData, setFormData] = useState({
        title: initialData?.title || '',
        description: initialData?.description || '',
        category: initialData?.category || '회화',
        style: initialData?.style || '추상',
        subject: initialData?.subject || '풍경',
        season: initialData?.season || '사계절',
        space: initialData?.space || '거실용',
        size: initialData?.size || '',
        width: initialData?.width ? String(initialData.width) : '',
        height: initialData?.height ? String(initialData.height) : '',
        ho: initialData?.ho ? String(initialData.ho) : '',
        year: initialData?.year || '',
        material: initialData?.material || '',
        price: initialData?.price ? Number(initialData.price).toLocaleString() : '',
        rental_price: initialData?.rental_price ? Number(initialData.rental_price).toLocaleString() : '',
    });

    const fileInputRef = useRef<HTMLInputElement>(null);
    const redirectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

    // 메모리 누수 방지를 위한 로컬 ObjectURL 및 리다이렉트 타이머 해제
    useEffect(() => {
        return () => {
            if (isObjectUrl && preview) URL.revokeObjectURL(preview);
        };
    }, [preview, isObjectUrl]);

    useEffect(() => {
        return () => {
            if (redirectTimerRef.current) clearTimeout(redirectTimerRef.current);
        };
    }, []);

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        if (e.target.files && e.target.files[0]) {
            const selectedFile = e.target.files[0];
            const isTiff = /\.tiff?$/i.test(selectedFile.name) || selectedFile.type === 'image/tiff';
            const isImage = selectedFile.type.startsWith('image/') || isTiff;
            if (!isImage) {
                setErrorMessage('이미지 파일(JPG, PNG, WebP, TIFF 등)만 업로드할 수 있습니다.');
                setStatus('error');
                e.target.value = '';
                return;
            }
            if (selectedFile.size > 30 * 1024 * 1024) {
                setErrorMessage('이미지 파일 용량은 30MB 이하만 업로드할 수 있습니다.');
                setStatus('error');
                e.target.value = '';
                return;
            }

            setFile(selectedFile);
            setIsPreviewLoading(true);
            setErrorMessage('');
            if (status === 'error') setStatus('idle');

            if (isObjectUrl && preview) URL.revokeObjectURL(preview);
            setPreview(null);
            setIsObjectUrl(false);

            try {
                const { default: imageCompression } = await import('browser-image-compression');
                let previewBlob: Blob;
                try {
                    previewBlob = await imageCompression(selectedFile, {
                        maxSizeMB: 0.5,
                        maxWidthOrHeight: 800,
                        useWebWorker: true,
                    });
                } catch {
                    previewBlob = await imageCompression(selectedFile, {
                        maxSizeMB: 0.5,
                        maxWidthOrHeight: 800,
                        useWebWorker: false,
                    });
                }
                const objectUrl = URL.createObjectURL(previewBlob);
                setPreview(objectUrl);
                setIsObjectUrl(true);
            } catch {
                // TIFF 등 브라우저 직접 압축 불가 포맷은 업로드 시 UTIF로 안전 변환됨
                setPreview(null);
                setIsObjectUrl(false);
            } finally {
                setIsPreviewLoading(false);
            }
        }
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;

        if (name === 'price' || name === 'rental_price') {
            setFormData(prev => ({ ...prev, [name]: formatPriceInput(value) }));
        } else {
            setFormData(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!isEdit && !file) return;

        setUploading(true);
        setStatus('uploading');
        setErrorMessage('');

        let uploadedStoragePath: string | null = null;
        try {
            let downloadURL = initialData?.firebase_image_url || '';
            let storagePath = initialData?.firebase_storage_path || '';

            if (file) {
                const uploaded = await uploadImageAsWebP(file, 'artworks', {
                    maxSizeMB: 1,
                    maxWidthOrHeight: 1920,
                    onProgress: (p) => setProgress(p),
                });
                downloadURL = uploaded.downloadURL;
                storagePath = uploaded.storagePath;
                uploadedStoragePath = uploaded.storagePath;
            }

            const numWidth = Number(formData.width) || 0;
            const numHeight = Number(formData.height) || 0;
            const numHo = Number(formData.ho) || 0;
            const computedSizeParts: string[] = [];
            if (numHo > 0) computedSizeParts.push(`${numHo}호`);
            if (numWidth > 0 && numHeight > 0) computedSizeParts.push(`(${numWidth} x ${numHeight}cm)`);
            const hadInitialNumericDims = Boolean(
                Number(initialData?.ho) > 0 || Number(initialData?.width) > 0 || Number(initialData?.height) > 0
            );
            const computedSize =
                computedSizeParts.length > 0
                    ? computedSizeParts.join(' ')
                    : isEdit && !hadInitialNumericDims && initialData?.size
                    ? initialData.size
                    : '';

            const basePayload = {
                ...formData,
                size: computedSize,
                artist_id: artistId,
                price: parsePriceInput(formData.price),
                rental_price: parsePriceInput(formData.rental_price),
                width: numWidth,
                height: numHeight,
                ho: numHo,
            };

            const result = isEdit && initialData?._id
                ? await updateArtwork(initialData._id, {
                      ...basePayload,
                      ...(file
                          ? {
                                firebase_image_url: downloadURL,
                                firebase_storage_path: storagePath,
                            }
                          : {}),
                  })
                : await createArtwork({
                      ...basePayload,
                      firebase_image_url: downloadURL,
                      firebase_storage_path: storagePath,
                  });

            if (result.success) {
                setStatus('success');
                if (!isEdit) {
                    setFile(null);
                    setPreview(null);
                    setIsObjectUrl(false);
                    setFormData({
                        title: '',
                        description: '',
                        category: '회화',
                        style: '추상',
                        subject: '풍경',
                        season: '사계절',
                        space: '거실용',
                        size: '',
                        width: '',
                        height: '',
                        ho: '',
                        year: '',
                        material: '',
                        price: '',
                        rental_price: '',
                    });
                }
                if (onSuccess) {
                    redirectTimerRef.current = setTimeout(() => onSuccess(), 600);
                }
            } else {
                if (uploadedStoragePath) {
                    deleteStorageFileByUrl(uploadedStoragePath).catch(() => {});
                }
                setStatus('error');
                setErrorMessage(result.error || '작품 저장에 실패했습니다.');
            }
        } catch (error: unknown) {
            if (uploadedStoragePath) {
                deleteStorageFileByUrl(uploadedStoragePath).catch(() => {});
            }
            console.error("Submission error:", error);
            setStatus('error');
            setErrorMessage(error instanceof Error ? error.message : '업로드 중 오류가 발생했습니다.');
        } finally {
            setUploading(false);
        }
    };

    const hasImage = Boolean(file || preview);

    return (
        <div className="max-w-2xl mx-auto p-6 bg-white rounded-xl shadow-lg border border-gray-100 mt-4">
            {(!hideTitle || onCancel) && (
                <div className="flex items-center justify-between mb-6 border-b pb-4">
                    {!hideTitle ? (
                        <h2 className="text-2xl sm:text-3xl font-bold text-black tracking-tight">
                            {isEdit ? '작품 정보 수정' : '새 작품 등록'}
                        </h2>
                    ) : (
                        <span className="text-sm font-bold text-gray-600">
                            {isRejectedEdit ? '보완 후 저장하시면 자동으로 재심사가 요청됩니다.' : '작품 정보를 입력해 주세요.'}
                        </span>
                    )}
                    {onCancel && (
                        <button
                            type="button"
                            onClick={onCancel}
                            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-xl transition-colors"
                        >
                            <ArrowLeft className="w-4 h-4" />
                            목록으로
                        </button>
                    )}
                </div>
            )}

            {isRejectedEdit && (
                <div className="mb-6 p-4 rounded-xl bg-red-50 border border-red-200 space-y-1">
                    <p className="text-xs font-black text-red-800">관리자 보완 요청(반려) 사유</p>
                    <p className="text-sm text-red-900 font-medium leading-relaxed">
                        {initialData?.rejection_reason || '작품 이미지 또는 상세 정보를 보완해 다시 제출해 주세요.'}
                    </p>
                    <p className="text-xs text-red-700 pt-1">
                        내용을 수정한 뒤 하단의 <strong>&lsquo;수정 후 재심사 요청하기&rsquo;</strong>를 누르시면 심사 대기 상태로 자동 전환됩니다.
                    </p>
                </div>
            )}

            <form onSubmit={handleSubmit} className="space-y-8">
                {/* 파일 업로드 영역 */}
                <div className="relative border-2 border-dashed border-gray-300 rounded-xl p-6 min-h-[220px] transition-all bg-gray-50/80 group flex items-center justify-center">
                    <input
                        ref={fileInputRef}
                        id="artwork-file-input"
                        title="작품 파일 선택"
                        type="file"
                        onChange={handleFileChange}
                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer z-20"
                        accept="image/*, .tif, .tiff"
                        disabled={uploading}
                    />

                    {hasImage ? (
                        <div className="flex flex-col md:flex-row items-center justify-between w-full h-full gap-8 p-2">
                            <div className="flex-1 text-left space-y-3 z-10">
                                <div className="flex items-center gap-2 text-black mb-1">
                                    <div className="p-2 bg-black rounded-lg">
                                        <ImageIcon className="w-5 h-5 text-white" />
                                    </div>
                                    <span className="font-bold text-lg tracking-tight">
                                        {file ? '선택된 작품 이미지' : '현재 등록된 이미지'}
                                    </span>
                                </div>
                                <div className="space-y-1">
                                    <p className="font-semibold text-gray-900 break-all leading-tight">
                                        {file ? file.name : initialData?.title}
                                    </p>
                                    <p className="text-xs sm:text-sm text-blue-700 font-medium">
                                        {file ? '자동 WebP 최적화 (TIFF 변환 포함) 적용' : '이미지를 변경하려면 클릭하여 새 파일을 선택하세요'}
                                    </p>
                                </div>
                                <div className="pt-2">
                                    <button
                                        type="button"
                                        onClick={(e) => {
                                            e.stopPropagation();
                                            fileInputRef.current?.click();
                                        }}
                                        className="text-xs sm:text-sm px-3 py-1.5 border border-black text-black font-bold uppercase tracking-widest hover:bg-black hover:text-white transition-colors duration-300"
                                    >
                                        파일 변경하기
                                    </button>
                                </div>
                            </div>

                            <div className="relative w-full md:w-48 aspect-square rounded-lg overflow-hidden border-2 border-white shadow-xl ring-1 ring-black/5 flex-shrink-0 bg-white flex items-center justify-center">
                                {isPreviewLoading ? (
                                    <div className="flex flex-col items-center gap-2">
                                        <Loader2 className="w-8 h-8 animate-spin text-gray-500" />
                                        <span className="text-xs text-gray-600 font-medium tracking-tight">이미지 최적화 중...</span>
                                    </div>
                                ) : preview ? (
                                    <>
                                        <Image
                                            src={preview}
                                            alt="Preview"
                                            fill
                                            className="object-cover transition-transform duration-500 group-hover:scale-105"
                                            onError={() => setPreview(null)}
                                            unoptimized={isObjectUrl}
                                            sizes="192px"
                                        />
                                        <div className="absolute inset-0 bg-black/5 pointer-events-none" />
                                        <div className="absolute bottom-1 right-1 bg-black/60 backdrop-blur-sm text-xs text-white px-1.5 py-0.5 rounded">
                                            미리보기
                                        </div>
                                    </>
                                ) : (
                                    <div className="flex flex-col items-center gap-3 p-4 text-center bg-gray-50/50 w-full h-full justify-center">
                                        <div className="p-3 bg-gray-100 rounded-full">
                                            <ImageIcon className="w-6 h-6 text-gray-500" />
                                        </div>
                                        <div className="space-y-1">
                                            <p className="text-xs text-gray-700 font-bold leading-tight">TIFF 등 전문 포맷</p>
                                            <p className="text-xs text-gray-600 leading-tight">등록 시 자동으로 WebP 변환됩니다</p>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center">
                            <Upload className="w-14 h-14 mb-3 text-gray-600 group-hover:text-black transition-colors" />
                            <p className="text-lg font-bold text-gray-900 tracking-tight">이미지 업로드</p>
                            <p className="text-sm text-gray-600 mt-1">이곳을 클릭하여 작품 파일을 선택하세요</p>
                            <p className="text-xs text-gray-500 mt-3 font-light italic">장기 보존과 로딩 속도를 위해 자동으로 WebP 변환이 수행됩니다 (TIFF 지원)</p>
                        </div>
                    )}
                </div>

                {/* 모바일/키보드 빠른 첨부 2버튼 */}
                <div className="flex flex-wrap items-center gap-2 -mt-4">
                    <label
                        className={`group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                            uploading ? 'opacity-60 pointer-events-none' : ''
                        }`}
                    >
                        <Camera className="w-4 h-4 text-[#C5A059] group-hover:text-black transition-colors" />
                        사진 촬영
                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            disabled={uploading}
                            onChange={handleFileChange}
                            className="sr-only"
                        />
                    </label>
                    <label
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-300 hover:border-black text-black text-xs font-bold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                            uploading ? 'opacity-60 pointer-events-none' : ''
                        }`}
                    >
                        <ImageIcon className="w-4 h-4 text-[#8C6D2E]" />
                        파일 선택
                        <input
                            type="file"
                            accept="image/*, .tif, .tiff"
                            disabled={uploading}
                            onChange={handleFileChange}
                            className="sr-only"
                        />
                    </label>
                    <span className="text-[11px] text-gray-500">모바일 후면 카메라 직접 촬영 · WebP 자동 경량 압축</span>
                </div>

                {/* 진행 바 */}
                <AnimatePresence>
                    {uploading && (
                        <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 8 }}
                            exit={{ opacity: 0, height: 0 }}
                            className="w-full bg-gray-100 rounded-full overflow-hidden shadow-inner -mt-4"
                        >
                            <motion.div
                                className="bg-black h-full"
                                initial={{ width: 0 }}
                                animate={{ width: `${progress}%` }}
                                transition={{ type: "spring", damping: 20, stiffness: 100 }}
                            />
                        </motion.div>
                    )}
                </AnimatePresence>

                <div className="space-y-6">
                    <div className="space-y-2.5">
                        <label htmlFor="artwork-title" className="text-sm font-bold text-gray-900 ml-1">작품명</label>
                        <input
                            type="text"
                            id="artwork-title"
                            name="title"
                            value={formData.title}
                            onChange={handleInputChange}
                            required
                            className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium placeholder:text-gray-500 outline-none transition-all bg-white"
                            placeholder="작품 제목을 입력하세요"
                        />
                    </div>

                    <div className="bg-gray-50/50 p-6 rounded-2xl border border-gray-100 space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2.5">
                                <label htmlFor="artwork-category" className="text-sm font-bold text-gray-900 ml-1">1. 장르 및 매체 (Medium)</label>
                                <div className="relative">
                                    <select
                                        id="artwork-category"
                                        name="category"
                                        value={formData.category}
                                        onChange={handleInputChange}
                                        className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium outline-none transition-all bg-white appearance-none cursor-pointer pr-10"
                                    >
                                        {ARTWORK_CATEGORIES.map((c) => <option key={c}>{c}</option>)}
                                    </select>
                                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600 pointer-events-none" />
                                </div>
                            </div>
                            <div className="space-y-2.5">
                                <label htmlFor="artwork-style" className="text-sm font-bold text-gray-900 ml-1">2. 작품 스타일 및 기법 (Style)</label>
                                <div className="relative">
                                    <select
                                        id="artwork-style"
                                        name="style"
                                        value={formData.style}
                                        onChange={handleInputChange}
                                        className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium outline-none transition-all bg-white appearance-none cursor-pointer pr-10"
                                    >
                                        {ARTWORK_STYLES.map((s) => <option key={s}>{s}</option>)}
                                    </select>
                                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600 pointer-events-none" />
                                </div>
                            </div>
                            <div className="space-y-2.5">
                                <label htmlFor="artwork-subject" className="text-sm font-bold text-gray-900 ml-1">3. 소재 및 주제 (Subject)</label>
                                <div className="relative">
                                    <select
                                        id="artwork-subject"
                                        name="subject"
                                        value={formData.subject}
                                        onChange={handleInputChange}
                                        className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium outline-none transition-all bg-white appearance-none cursor-pointer pr-10"
                                    >
                                        {ARTWORK_SUBJECTS.map((s) => <option key={s}>{s}</option>)}
                                    </select>
                                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600 pointer-events-none" />
                                </div>
                            </div>
                            <div className="space-y-2.5">
                                <label htmlFor="artwork-space" className="text-sm font-bold text-gray-900 ml-1">4. 공간 및 인테리어 목적 (Space)</label>
                                <div className="relative">
                                    <select
                                        id="artwork-space"
                                        name="space"
                                        value={formData.space}
                                        onChange={handleInputChange}
                                        className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium outline-none transition-all bg-white appearance-none cursor-pointer pr-10"
                                    >
                                        {ARTWORK_SPACES.map((s) => <option key={s}>{s}</option>)}
                                    </select>
                                    <ChevronDown className="absolute right-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-600 pointer-events-none" />
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-blue-50/20 p-6 rounded-2xl border border-blue-100/50 space-y-6">
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                            <div className="space-y-2.5">
                                <label htmlFor="artwork-width" className="text-sm font-bold text-gray-900 ml-1">가로 (cm)</label>
                                <input type="number" step="any" min="0" id="artwork-width" name="width" value={formData.width} onChange={handleInputChange} className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium placeholder:text-gray-500 outline-none transition-all bg-white" placeholder="예: 53" />
                            </div>
                            <div className="space-y-2.5">
                                <label htmlFor="artwork-height" className="text-sm font-bold text-gray-900 ml-1">세로 (cm)</label>
                                <input type="number" step="any" min="0" id="artwork-height" name="height" value={formData.height} onChange={handleInputChange} className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium placeholder:text-gray-500 outline-none transition-all bg-white" placeholder="예: 45.5" />
                            </div>
                            <div className="space-y-2.5">
                                <label htmlFor="artwork-ho" className="text-sm font-bold text-gray-900 ml-1">호수 (호)</label>
                                <input type="number" step="any" min="0" id="artwork-ho" name="ho" value={formData.ho} onChange={handleInputChange} className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium placeholder:text-gray-500 outline-none transition-all bg-white" placeholder="예: 10" />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="space-y-2.5">
                                <label htmlFor="artwork-year" className="text-sm font-bold text-gray-900 ml-1">제작연도</label>
                                <input type="text" id="artwork-year" name="year" value={formData.year} onChange={handleInputChange} className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium placeholder:text-gray-500 outline-none transition-all bg-white" placeholder="예: 2023" />
                            </div>
                            <div className="space-y-2.5">
                                <label htmlFor="artwork-material" className="text-sm font-bold text-gray-900 ml-1">재료</label>
                                <input type="text" id="artwork-material" name="material" value={formData.material} onChange={handleInputChange} className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium placeholder:text-gray-500 outline-none transition-all bg-white" placeholder="예: 캔버스에 유채" />
                            </div>
                        </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <div className="space-y-2.5">
                            <label htmlFor="artwork-price" className="text-sm font-bold text-gray-900 ml-1">판매가 (₩)</label>
                            <input type="text" inputMode="numeric" id="artwork-price" name="price" value={formData.price} onChange={handleInputChange} className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-semibold outline-none transition-all bg-white" placeholder="0 (별도 문의)" />
                        </div>
                        <div className="space-y-2.5">
                            <label htmlFor="artwork-rental-price" className="text-sm font-bold text-gray-900 ml-1">월 렌탈료 (₩)</label>
                            <input type="text" inputMode="numeric" id="artwork-rental-price" name="rental_price" value={formData.rental_price} onChange={handleInputChange} className="w-full p-3.5 border-2 border-gray-200 rounded-lg focus:border-black text-black font-semibold outline-none transition-all bg-white" placeholder="0 (별도 문의)" />
                        </div>
                    </div>

                    <div className="space-y-2.5">
                        <label htmlFor="artwork-description" className="text-sm font-bold text-gray-900 ml-1">작품 설명</label>
                        <textarea id="artwork-description" name="description" value={formData.description} onChange={handleInputChange} rows={5} className="w-full p-4 border-2 border-gray-200 rounded-lg focus:border-black text-black font-medium placeholder:text-gray-500 outline-none transition-all resize-none" placeholder="작품에 대한 이야기를 들려주세요" />
                    </div>
                </div>

                <div className="space-y-2">
                    <button
                        type="submit"
                        disabled={uploading || status === 'success' || (!isEdit && !file)}
                        className="w-full py-5 bg-black text-white rounded-xl font-bold text-lg hover:bg-gray-800 active:scale-[0.98] transition-all disabled:bg-gray-200 disabled:text-gray-500 disabled:cursor-not-allowed flex items-center justify-center gap-3 shadow-xl hover:shadow-black/20"
                    >
                        {uploading ? (
                            <>
                                <Loader2 className="w-6 h-6 animate-spin" />
                                {isEdit ? '작품 정보를 저장하는 중...' : '작품을 등록하는 중...'}
                            </>
                        ) : status === 'success' ? (
                            <>
                                <CheckCircle2 className="w-6 h-6 text-green-400" />
                                {isRejectedEdit
                                    ? '재심사 요청이 접수되었습니다!'
                                    : isEdit
                                    ? '수정이 완료되었습니다!'
                                    : '등록이 완료되었습니다!'}
                            </>
                        ) : (
                            <>
                                <Upload className="w-5 h-5" />
                                {isRejectedEdit
                                    ? '수정 후 재심사 요청하기'
                                    : isEdit
                                    ? '작품 정보 저장하기'
                                    : '작품 등록하기'}
                            </>
                        )}
                    </button>
                    {!isEdit && !file && (
                        <p className="text-xs text-center text-gray-500">
                            상단에서 작품 이미지를 먼저 선택하면 등록 버튼이 활성화됩니다.
                        </p>
                    )}
                </div>

                {status === 'error' && (
                    <p role="alert" className="text-red-600 text-sm text-center font-medium">
                        {errorMessage || '업로드 중 오류가 발생했습니다. 네트워크를 확인하고 다시 시도해 주세요.'}
                    </p>
                )}
            </form>
        </div>
    );
}
