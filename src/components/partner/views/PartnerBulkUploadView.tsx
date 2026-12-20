"use client";

import React, { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import { createArtwork } from '@/app/actions/artwork';
import {
    ARTWORK_CATEGORIES,
    ARTWORK_STYLES,
    ARTWORK_SUBJECTS,
    ARTWORK_SPACES,
    formatPriceInput,
    parsePriceInput,
} from '@/lib/artwork-form';
import { useToast } from '@/components/common/UIProvider';
import { Upload, Trash2, CheckCircle2, AlertCircle, Loader2, Layers, ImageIcon, Camera } from 'lucide-react';

interface BulkRow {
    id: string;
    file: File;
    preview: string;
    previewError?: boolean;
    title: string;
    category: string;
    ho: string;
    width: string;
    height: string;
    material: string;
    year: string;
    price: string;
    rental_price: string;
    status: 'idle' | 'uploading' | 'done' | 'error';
    errorMsg?: string;
}

export default function PartnerBulkUploadView({
    artistId,
    onAllDone,
}: {
    artistId: string;
    onAllDone?: () => void;
}) {
    const router = useRouter();
    const toast = useToast();
    const inputRef = useRef<HTMLInputElement>(null);
    const [rows, setRows] = useState<BulkRow[]>([]);
    const [defaultStyle, setDefaultStyle] = useState('');
    const [defaultSubject, setDefaultSubject] = useState('');
    const [defaultSpace, setDefaultSpace] = useState('');
    const [isDragging, setIsDragging] = useState(false);
    const [isSubmitting, setIsSubmitting] = useState(false);

    // 언마운트 시 ObjectURL 메모리 해제
    const rowsRef = useRef<BulkRow[]>([]);
    useEffect(() => {
        rowsRef.current = rows;
    }, [rows]);
    useEffect(() => {
        return () => {
            rowsRef.current.forEach((r) => {
                if (r.preview) URL.revokeObjectURL(r.preview);
            });
        };
    }, []);

    const hasPendingRows = rows.some((r) => r.status !== 'done');
    useEffect(() => {
        if (!hasPendingRows) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [hasPendingRows]);

    const handleFilesSelected = (files: FileList | null) => {
        if (!files || files.length === 0) return;
        const remainingSlots = Math.max(0, 30 - rows.length);
        if (remainingSlots === 0) {
            toast.error('한 번에 최대 30점까지 일괄 등록할 수 있습니다.');
            return;
        }
        const allFiles = Array.from(files);
        if (allFiles.length > remainingSlots) {
            toast.info(`최대 30점 제한으로 앞 ${remainingSlots}개 파일만 추가되었습니다.`);
        }
        const picked = allFiles.slice(0, remainingSlots);
        const newRows: BulkRow[] = picked.map((file, idx) => {
            const baseName = file.name.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim();
            const isTiff = /\.tiff?$/i.test(file.name) || file.type === 'image/tiff';
            return {
                id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
                file,
                preview: isTiff ? '' : URL.createObjectURL(file),
                previewError: isTiff,
                title: baseName || `작품 ${rows.length + idx + 1}`,
                category: ARTWORK_CATEGORIES[0],
                ho: '',
                width: '',
                height: '',
                material: '',
                year: String(new Date().getFullYear()),
                price: '',
                rental_price: '',
                status: 'idle',
            };
        });
        setRows((prev) => [...prev, ...newRows]);
    };

    const updateRow = (id: string, field: keyof BulkRow, value: string) => {
        const nextVal =
            field === 'price' || field === 'rental_price' ? formatPriceInput(value) : value;
        setRows((prev) => prev.map((r) => (r.id === id ? { ...r, [field]: nextVal } : r)));
    };

    const removeRow = (id: string) => {
        setRows((prev) => {
            const target = prev.find((r) => r.id === id);
            if (target?.preview) URL.revokeObjectURL(target.preview);
            return prev.filter((r) => r.id !== id);
        });
    };

    const handleUploadAll = async () => {
        const pendingRows = rows.filter((r) => r.status !== 'done');
        if (pendingRows.length === 0) {
            toast.error('등록할 작품 이미지를 먼저 추가해 주세요.');
            return;
        }

        setIsSubmitting(true);
        let successCount = 0;
        let failCount = 0;

        for (const row of pendingRows) {
            if (!row.title.trim()) {
                failCount++;
                setRows((prev) =>
                    prev.map((r) =>
                        r.id === row.id ? { ...r, status: 'error', errorMsg: '작품명을 입력해 주세요.' } : r
                    )
                );
                continue;
            }

            setRows((prev) =>
                prev.map((r) => (r.id === row.id ? { ...r, status: 'uploading', errorMsg: undefined } : r))
            );

            let uploadedPath: string | null = null;
            try {
                const { downloadURL, storagePath } = await uploadImageAsWebP(row.file, 'artworks', {
                    maxSizeMB: 1.5,
                    maxWidthOrHeight: 1920,
                });
                uploadedPath = storagePath;

                const res = await createArtwork({
                    title: row.title.trim(),
                    description: '',
                    artist_id: artistId,
                    category: row.category || ARTWORK_CATEGORIES[0],
                    ...(defaultStyle ? { style: defaultStyle } : {}),
                    ...(defaultSubject ? { subject: defaultSubject } : {}),
                    ...(defaultSpace ? { space: defaultSpace } : {}),
                    ho: row.ho ? Number(row.ho) : undefined,
                    width: row.width ? Number(row.width) : undefined,
                    height: row.height ? Number(row.height) : undefined,
                    material: row.material.trim() || undefined,
                    year: row.year.trim() || undefined,
                    price: parsePriceInput(row.price),
                    rental_price: parsePriceInput(row.rental_price),
                    firebase_image_url: downloadURL,
                    firebase_storage_path: storagePath,
                    status: 'pending',
                    silentNotify: successCount > 0,
                });

                if (res.success) {
                    successCount++;
                    setRows((prev) => prev.map((r) => (r.id === row.id ? { ...r, status: 'done' } : r)));
                } else {
                    failCount++;
                    if (uploadedPath) {
                        deleteStorageFileByUrl(uploadedPath).catch(() => {});
                    }
                    setRows((prev) =>
                        prev.map((r) =>
                            r.id === row.id
                                ? { ...r, status: 'error', errorMsg: res.error || '등록 실패' }
                                : r
                        )
                    );
                }
            } catch (err) {
                failCount++;
                if (uploadedPath) {
                    deleteStorageFileByUrl(uploadedPath).catch(() => {});
                }
                setRows((prev) =>
                    prev.map((r) =>
                        r.id === row.id
                            ? {
                                  ...r,
                                  status: 'error',
                                  errorMsg: err instanceof Error ? err.message : '이미지 업로드 실패',
                              }
                            : r
                    )
                );
            }
        }

        setIsSubmitting(false);
        if (successCount > 0) {
            router.refresh();
            if (failCount > 0) {
                toast.info(`${successCount}점 등록 완료, ${failCount}점 실패 — 실패 행을 확인해 주세요.`);
            } else {
                toast.success(`${successCount}점의 작품이 심사 대기로 일괄 등록되었습니다.`);
                if (onAllDone) {
                    setTimeout(onAllDone, 1000);
                }
            }
        } else if (failCount > 0) {
            toast.error(`${failCount}점 등록에 실패했습니다. 각 행의 오류 메시지를 확인해 주세요.`);
        }
    };

    const doneCount = rows.filter((r) => r.status === 'done').length;

    return (
        <div className="space-y-6">
            <div className="bg-white rounded-3xl border border-gray-100 p-6 sm:p-8 shadow-sm space-y-5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <Layers className="w-5 h-5" /> 다중 작품 한 번에 등록 (최대 30점)
                        </h3>
                        <p className="text-xs sm:text-sm text-gray-600 mt-1">
                            여러 작품 이미지를 한꺼번에 선택하면 자동으로 WebP 경량 압축 후 심사 대기 상태로 일괄 접수됩니다.
                        </p>
                    </div>
                    {rows.length > 0 && (
                        <button
                            type="button"
                            disabled={isSubmitting || doneCount === rows.length}
                            onClick={handleUploadAll}
                            className="px-6 py-3 bg-black text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-gray-800 disabled:bg-gray-300 transition-colors inline-flex items-center justify-center gap-2 shrink-0"
                        >
                            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                            {isSubmitting
                                ? `등록 진행 중 (${doneCount}/${rows.length})`
                                : `${rows.length - doneCount}점 일괄 심사 신청`}
                        </button>
                    )}
                </div>

                {/* 공통 선택 태그 (미지정 시 태그를 붙이지 않음) */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-gray-50 p-4 rounded-2xl border border-gray-100">
                    <div>
                        <label htmlFor="bulk-default-style" className="text-[11px] font-bold text-gray-600 block mb-1">
                            공통 스타일 (선택)
                        </label>
                        <select
                            id="bulk-default-style"
                            disabled={isSubmitting}
                            value={defaultStyle}
                            onChange={(e) => setDefaultStyle(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-medium bg-white border border-gray-200 rounded-xl"
                        >
                            <option value="">미지정</option>
                            {ARTWORK_STYLES.map((s) => (
                                <option key={s} value={s}>{s}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="bulk-default-subject" className="text-[11px] font-bold text-gray-600 block mb-1">
                            공통 주제 (선택)
                        </label>
                        <select
                            id="bulk-default-subject"
                            disabled={isSubmitting}
                            value={defaultSubject}
                            onChange={(e) => setDefaultSubject(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-medium bg-white border border-gray-200 rounded-xl"
                        >
                            <option value="">미지정</option>
                            {ARTWORK_SUBJECTS.map((s) => (
                                <option key={s} value={s}>{s}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="bulk-default-space" className="text-[11px] font-bold text-gray-600 block mb-1">
                            추천 공간 (선택)
                        </label>
                        <select
                            id="bulk-default-space"
                            disabled={isSubmitting}
                            value={defaultSpace}
                            onChange={(e) => setDefaultSpace(e.target.value)}
                            className="w-full px-3 py-2 text-xs font-medium bg-white border border-gray-200 rounded-xl"
                        >
                            <option value="">미지정</option>
                            {ARTWORK_SPACES.map((s) => (
                                <option key={s} value={s}>{s}</option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* 파일 드롭존 */}
                <div
                    onClick={() => !isSubmitting && inputRef.current?.click()}
                    onDragOver={(e) => {
                        e.preventDefault();
                        if (!isSubmitting) setIsDragging(true);
                    }}
                    onDragLeave={() => setIsDragging(false)}
                    onDrop={(e) => {
                        e.preventDefault();
                        setIsDragging(false);
                        if (!isSubmitting) handleFilesSelected(e.dataTransfer.files);
                    }}
                    className={`border-2 border-dashed rounded-2xl p-8 sm:p-10 text-center cursor-pointer transition-colors ${
                        isDragging
                            ? 'border-black bg-gray-100'
                            : 'border-gray-200 hover:border-black bg-gray-50/50'
                    }`}
                >
                    <Upload className="w-8 h-8 text-gray-400 mx-auto mb-3" />
                    <p className="text-sm font-bold text-gray-800">클릭하거나 작품 이미지 여러 장을 이곳에 끌어다 놓으세요</p>
                    <p className="text-xs text-gray-500 mt-1">JPG, PNG, WebP, TIFF 지원 · 파일명이 자동으로 작품 제목 초안으로 입력됩니다</p>
                    <input
                        ref={inputRef}
                        type="file"
                        multiple
                        accept="image/*,.tif,.tiff"
                        className="sr-only"
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => {
                            handleFilesSelected(e.target.files);
                            e.target.value = '';
                        }}
                    />
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <label
                        className={`group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                            isSubmitting ? 'opacity-60 pointer-events-none' : ''
                        }`}
                    >
                        <Camera className="w-4 h-4 text-[#C5A059] group-hover:text-black transition-colors" />
                        사진 촬영
                        <input
                            type="file"
                            accept="image/*"
                            capture="environment"
                            disabled={isSubmitting}
                            onChange={(e) => {
                                handleFilesSelected(e.target.files);
                                e.target.value = '';
                            }}
                            className="sr-only"
                        />
                    </label>
                    <label
                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-300 hover:border-black text-black text-xs font-bold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                            isSubmitting ? 'opacity-60 pointer-events-none' : ''
                        }`}
                    >
                        <ImageIcon className="w-4 h-4 text-[#8C6D2E]" />
                        파일 선택 ({rows.length}/30)
                        <input
                            type="file"
                            multiple
                            accept="image/*,.tif,.tiff"
                            disabled={isSubmitting}
                            onChange={(e) => {
                                handleFilesSelected(e.target.files);
                                e.target.value = '';
                            }}
                            className="sr-only"
                        />
                    </label>
                </div>
            </div>

            {/* 입력 테이블 + 일괄 적용 바 */}
            {rows.length > 0 && (
                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                    <div className="p-4 bg-gray-50/70 border-b border-gray-100 flex flex-wrap items-center gap-2 text-xs">
                        <span className="font-bold text-gray-700 shrink-0">미등록 행 일괄 적용:</span>
                        <select
                            aria-label="전체 행 카테고리 일괄 변경"
                            defaultValue=""
                            disabled={isSubmitting}
                            onChange={(e) => {
                                const val = e.target.value;
                                if (!val) return;
                                setRows((prev) => prev.map((r) => (r.status === 'done' ? r : { ...r, category: val })));
                                e.target.value = '';
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-bold"
                        >
                            <option value="">카테고리 선택…</option>
                            {ARTWORK_CATEGORIES.map((c) => (
                                <option key={c} value={c}>{c}</option>
                            ))}
                        </select>
                        <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => {
                                const curYear = String(new Date().getFullYear());
                                setRows((prev) => prev.map((r) => (r.status === 'done' ? r : { ...r, year: r.year || curYear })));
                            }}
                            className="px-3 py-1.5 rounded-lg bg-white border border-gray-200 hover:border-black font-bold text-gray-700"
                        >
                            올해 연도 일괄 채움
                        </button>
                    </div>
                    {/* 모바일 카드 뷰 (768px 미만) */}
                    <div className="md:hidden divide-y divide-gray-100">
                        {rows.map((row) => (
                            <div
                                key={`m-${row.id}`}
                                className={`p-4 space-y-3 text-xs ${row.status === 'done' ? 'bg-green-50/40' : ''}`}
                            >
                                <div className="flex items-start gap-3">
                                    {row.previewError || !row.preview ? (
                                        <div className="w-16 h-16 bg-gray-100 rounded-xl border border-gray-200 flex flex-col items-center justify-center text-[10px] font-bold text-gray-500 shrink-0">
                                            <ImageIcon className="w-4 h-4 mb-0.5 text-gray-400" />
                                            TIFF
                                        </div>
                                    ) : (
                                        /* eslint-disable-next-line @next/next/no-img-element */
                                        <img
                                            src={row.preview}
                                            alt={row.title}
                                            onError={() =>
                                                setRows((prev) =>
                                                    prev.map((r) =>
                                                        r.id === row.id ? { ...r, previewError: true } : r
                                                    )
                                                )
                                            }
                                            className="w-16 h-16 object-contain bg-gray-100 rounded-xl border border-gray-200 shrink-0"
                                        />
                                    )}
                                    <div className="flex-1 min-w-0 space-y-2">
                                        <input
                                            type="text"
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.title}
                                            onChange={(e) => updateRow(row.id, 'title', e.target.value)}
                                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg font-bold"
                                            placeholder="작품 제목 *"
                                        />
                                        <div className="flex items-center justify-between gap-2">
                                            <select
                                                disabled={row.status === 'done' || isSubmitting}
                                                value={row.category}
                                                onChange={(e) => updateRow(row.id, 'category', e.target.value)}
                                                className="px-2.5 py-1.5 border border-gray-200 rounded-lg bg-white"
                                            >
                                                {ARTWORK_CATEGORIES.map((c) => (
                                                    <option key={c} value={c}>{c}</option>
                                                ))}
                                            </select>
                                            {row.status === 'uploading' ? (
                                                <span className="inline-flex items-center gap-1 text-blue-600 font-bold">
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" /> 등록중
                                                </span>
                                            ) : row.status === 'done' ? (
                                                <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                                                    <CheckCircle2 className="w-3.5 h-3.5" /> 접수됨
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    disabled={isSubmitting}
                                                    onClick={() => removeRow(row.id)}
                                                    aria-label="행 삭제"
                                                    className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            )}
                                        </div>
                                    </div>
                                </div>

                                {row.status === 'error' && row.errorMsg && (
                                    <p className="text-red-600 font-bold flex items-start gap-1 leading-snug bg-red-50 p-2 rounded-lg">
                                        <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                        <span>{row.errorMsg}</span>
                                    </p>
                                )}

                                <div className="grid grid-cols-3 gap-2">
                                    <div>
                                        <span className="block text-[10px] font-bold text-gray-500 mb-0.5">호수</span>
                                        <input
                                            type="number"
                                            min={0}
                                            step="any"
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.ho}
                                            onChange={(e) => updateRow(row.id, 'ho', e.target.value)}
                                            placeholder="호수"
                                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <span className="block text-[10px] font-bold text-gray-500 mb-0.5">가로(cm)</span>
                                        <input
                                            type="number"
                                            min={0}
                                            step="any"
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.width}
                                            onChange={(e) => updateRow(row.id, 'width', e.target.value)}
                                            placeholder="가로"
                                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <span className="block text-[10px] font-bold text-gray-500 mb-0.5">세로(cm)</span>
                                        <input
                                            type="number"
                                            min={0}
                                            step="any"
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.height}
                                            onChange={(e) => updateRow(row.id, 'height', e.target.value)}
                                            placeholder="세로"
                                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <span className="block text-[10px] font-bold text-gray-500 mb-0.5">재료</span>
                                        <input
                                            type="text"
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.material}
                                            onChange={(e) => updateRow(row.id, 'material', e.target.value)}
                                            placeholder="예: 캔버스에 유채"
                                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg"
                                        />
                                    </div>
                                    <div>
                                        <span className="block text-[10px] font-bold text-gray-500 mb-0.5">제작연도</span>
                                        <input
                                            type="text"
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.year}
                                            onChange={(e) => updateRow(row.id, 'year', e.target.value)}
                                            placeholder="예: 2026"
                                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-2">
                                    <div>
                                        <span className="block text-[10px] font-bold text-gray-500 mb-0.5">판매가(원)</span>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.price}
                                            onChange={(e) => updateRow(row.id, 'price', e.target.value)}
                                            placeholder="판매가"
                                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg font-mono"
                                        />
                                    </div>
                                    <div>
                                        <span className="block text-[10px] font-bold text-gray-500 mb-0.5">월 렌탈료(원)</span>
                                        <input
                                            type="text"
                                            inputMode="numeric"
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.rental_price}
                                            onChange={(e) => updateRow(row.id, 'rental_price', e.target.value)}
                                            placeholder="월 렌탈료"
                                            className="w-full px-2.5 py-1.5 border border-gray-200 rounded-lg font-mono"
                                        />
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>

                    {/* 데스크톱 테이블 */}
                    <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left min-w-[960px]">
                        <thead className="bg-gray-50 border-b border-gray-100 text-xs font-bold text-gray-600">
                            <tr>
                                <th className="px-4 py-3.5">이미지</th>
                                <th className="px-3 py-3.5">작품명 *</th>
                                <th className="px-3 py-3.5">카테고리</th>
                                <th className="px-3 py-3.5">호수 / 규격(cm)</th>
                                <th className="px-3 py-3.5">재료 · 연도</th>
                                <th className="px-3 py-3.5">판매가 / 월 렌탈료 (원)</th>
                                <th className="px-4 py-3.5 text-right">상태</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 text-xs">
                            {rows.map((row) => (
                                <tr key={row.id} className={row.status === 'done' ? 'bg-green-50/40' : ''}>
                                    <td className="px-4 py-3">
                                        {row.previewError || !row.preview ? (
                                            <div className="w-14 h-14 bg-gray-100 rounded-lg border border-gray-200 flex flex-col items-center justify-center text-[10px] font-bold text-gray-500">
                                                <ImageIcon className="w-4 h-4 mb-0.5 text-gray-400" />
                                                TIFF
                                            </div>
                                        ) : (
                                            /* eslint-disable-next-line @next/next/no-img-element */
                                            <img
                                                src={row.preview}
                                                alt={row.title}
                                                onError={() =>
                                                    setRows((prev) =>
                                                        prev.map((r) =>
                                                            r.id === row.id ? { ...r, previewError: true } : r
                                                        )
                                                    )
                                                }
                                                className="w-14 h-14 object-contain bg-gray-100 rounded-lg border border-gray-200"
                                            />
                                        )}
                                    </td>
                                    <td className="px-3 py-3">
                                        <input
                                            type="text"
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.title}
                                            onChange={(e) => updateRow(row.id, 'title', e.target.value)}
                                            className="w-44 px-2.5 py-1.5 border border-gray-200 rounded-lg font-bold"
                                            placeholder="작품 제목"
                                        />
                                    </td>
                                    <td className="px-3 py-3">
                                        <select
                                            disabled={row.status === 'done' || isSubmitting}
                                            value={row.category}
                                            onChange={(e) => updateRow(row.id, 'category', e.target.value)}
                                            className="px-2.5 py-1.5 border border-gray-200 rounded-lg bg-white"
                                        >
                                            {ARTWORK_CATEGORIES.map((c) => (
                                                <option key={c} value={c}>{c}</option>
                                            ))}
                                        </select>
                                    </td>
                                    <td className="px-3 py-3">
                                        <div className="flex items-center gap-1">
                                            <input
                                                type="number"
                                                min={0}
                                                step="any"
                                                disabled={row.status === 'done' || isSubmitting}
                                                value={row.ho}
                                                onChange={(e) => updateRow(row.id, 'ho', e.target.value)}
                                                placeholder="호수"
                                                className="w-14 px-2 py-1.5 border border-gray-200 rounded-lg"
                                            />
                                            <input
                                                type="number"
                                                min={0}
                                                step="any"
                                                disabled={row.status === 'done' || isSubmitting}
                                                value={row.width}
                                                onChange={(e) => updateRow(row.id, 'width', e.target.value)}
                                                placeholder="가로"
                                                className="w-14 px-2 py-1.5 border border-gray-200 rounded-lg"
                                            />
                                            <span>×</span>
                                            <input
                                                type="number"
                                                min={0}
                                                step="any"
                                                disabled={row.status === 'done' || isSubmitting}
                                                value={row.height}
                                                onChange={(e) => updateRow(row.id, 'height', e.target.value)}
                                                placeholder="세로"
                                                className="w-14 px-2 py-1.5 border border-gray-200 rounded-lg"
                                            />
                                        </div>
                                    </td>
                                    <td className="px-3 py-3">
                                        <div className="flex gap-1">
                                            <input
                                                type="text"
                                                disabled={row.status === 'done' || isSubmitting}
                                                value={row.material}
                                                onChange={(e) => updateRow(row.id, 'material', e.target.value)}
                                                placeholder="캔버스에 유채"
                                                className="w-28 px-2 py-1.5 border border-gray-200 rounded-lg"
                                            />
                                            <input
                                                type="text"
                                                disabled={row.status === 'done' || isSubmitting}
                                                value={row.year}
                                                onChange={(e) => updateRow(row.id, 'year', e.target.value)}
                                                placeholder="연도"
                                                className="w-16 px-2 py-1.5 border border-gray-200 rounded-lg"
                                            />
                                        </div>
                                    </td>
                                    <td className="px-3 py-3">
                                        <div className="space-y-1">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                disabled={row.status === 'done' || isSubmitting}
                                                value={row.price}
                                                onChange={(e) => updateRow(row.id, 'price', e.target.value)}
                                                placeholder="판매가 (원)"
                                                className="w-36 px-2 py-1 border border-gray-200 rounded-lg block font-mono"
                                            />
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                disabled={row.status === 'done' || isSubmitting}
                                                value={row.rental_price}
                                                onChange={(e) => updateRow(row.id, 'rental_price', e.target.value)}
                                                placeholder="월 렌탈료 (원)"
                                                className="w-36 px-2 py-1 border border-gray-200 rounded-lg block font-mono"
                                            />
                                        </div>
                                    </td>
                                    <td className="px-4 py-3 text-right">
                                        {row.status === 'uploading' ? (
                                            <span className="inline-flex items-center gap-1 text-blue-600 font-bold">
                                                <Loader2 className="w-3.5 h-3.5 animate-spin" /> 등록중
                                            </span>
                                        ) : row.status === 'done' ? (
                                            <span className="inline-flex items-center gap-1 text-emerald-600 font-bold">
                                                <CheckCircle2 className="w-3.5 h-3.5" /> 접수됨
                                            </span>
                                        ) : row.status === 'error' ? (
                                            <div className="flex items-center justify-end gap-1.5">
                                                <span
                                                    className="text-red-600 font-bold inline-flex items-start gap-1 max-w-[240px] whitespace-normal text-left leading-snug"
                                                    title={row.errorMsg}
                                                >
                                                    <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                                                    <span>{row.errorMsg}</span>
                                                </span>
                                                <button
                                                    type="button"
                                                    disabled={isSubmitting}
                                                    onClick={() => removeRow(row.id)}
                                                    aria-label="실패 행 삭제"
                                                    className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                type="button"
                                                disabled={isSubmitting}
                                                onClick={() => removeRow(row.id)}
                                                aria-label="행 삭제"
                                                className="p-1.5 text-gray-400 hover:text-red-600 rounded-lg"
                                            >
                                                <Trash2 className="w-4 h-4" />
                                            </button>
                                        )}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>

                    {/* 하단 고정 일괄 신청 바 */}
                    <div className="sticky bottom-0 z-20 bg-white/95 backdrop-blur border-t border-gray-200 px-4 py-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] flex items-center justify-between gap-3">
                        <span className="text-xs font-bold text-gray-700 tabular-nums">
                            완료 {doneCount} / 전체 {rows.length}점
                        </span>
                        <button
                            type="button"
                            disabled={isSubmitting || doneCount === rows.length}
                            onClick={handleUploadAll}
                            className="px-5 py-2.5 bg-black text-white rounded-xl text-xs font-bold hover:bg-gray-800 disabled:bg-gray-300 transition-colors inline-flex items-center justify-center gap-2 shrink-0"
                        >
                            {isSubmitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                            {isSubmitting
                                ? `등록 진행 중 (${doneCount}/${rows.length})`
                                : `${rows.length - doneCount}점 일괄 심사 신청`}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
}
