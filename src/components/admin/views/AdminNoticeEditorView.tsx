'use client';

import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Upload, X, Save, Calendar, AlertCircle } from 'lucide-react';
import { upsertNotice } from '@/app/actions/notice';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import Image from 'next/image';
import { IBaseNotice } from '@/models/Notice';
import { useToast } from '@/components/common/UIProvider';

interface AdminNoticeEditorViewProps {
    initialData?: Partial<IBaseNotice>;
    onBack: () => void;
    onSuccess: () => void;
}

export default function AdminNoticeEditorView({ initialData, onBack, onSuccess }: AdminNoticeEditorViewProps) {
    const toast = useToast();
    const [formData, setFormData] = useState({
        _id: initialData?._id || null,
        title: initialData?.title || '',
        content: initialData?.content || '',
        // 저장 규약(UTC 기준 YYYY-MM-DD → 종료일은 UTC 23:59:59.999)과 동일하게 UTC 날짜로 복원해 수정 저장 시 종료일이 밀리지 않도록 함
        startDate: initialData?.startDate ? new Date(initialData.startDate).toISOString().slice(0, 10) : '',
        endDate: initialData?.endDate ? new Date(initialData.endDate).toISOString().slice(0, 10) : '',
        isActive: initialData?.isActive ?? true,
        priority: initialData?.priority || 0,
        images: initialData?.images || []
    });

    const [loading, setLoading] = useState(false);
    const [uploading, setUploading] = useState(false);
    const [pendingDeleteTargets, setPendingDeleteTargets] = useState<string[]>([]);
    const [newlyUploadedTargets, setNewlyUploadedTargets] = useState<string[]>([]);
    const newlyUploadedRef = useRef<string[]>([]);
    const savedRef = useRef(false);

    useEffect(() => {
        newlyUploadedRef.current = newlyUploadedTargets;
    }, [newlyUploadedTargets]);

    // 저장하지 않고 다른 사이드바 탭 등으로 언마운트 이탈 시 임시 업로드 파일 자동 정리
    useEffect(() => {
        return () => {
            if (!savedRef.current && newlyUploadedRef.current.length > 0) {
                Promise.allSettled(newlyUploadedRef.current.map((target) => deleteStorageFileByUrl(target)));
            }
        };
    }, []);

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;
        if (!files || files.length === 0) return;

        if (formData.images.length + files.length > 10) {
            toast.error('최대 10장까지만 업로드할 수 있습니다.');
            return;
        }

        setUploading(true);
        try {
            const settled = await Promise.allSettled(
                Array.from(files).map(file => uploadImageAsWebP(file, 'notices'))
            );

            const addedImages: { url: string; path: string }[] = [];
            let failedCount = 0;
            for (const item of settled) {
                if (item.status === 'fulfilled') {
                    addedImages.push({ url: item.value.downloadURL, path: item.value.storagePath });
                } else {
                    failedCount += 1;
                }
            }

            if (addedImages.length > 0) {
                setNewlyUploadedTargets(prev => [...prev, ...addedImages.map(img => img.path || img.url)]);
                setFormData(prev => ({
                    ...prev,
                    images: [...prev.images, ...addedImages]
                }));
            }
            if (failedCount > 0) {
                toast.error(
                    addedImages.length > 0
                        ? `${addedImages.length}장 업로드 완료, ${failedCount}장 실패했습니다.`
                        : '이미지 업로드에 실패했습니다.'
                );
            }
        } finally {
            setUploading(false);
            e.target.value = '';
        }
    };

    const removeImage = (index: number) => {
        const target = formData.images[index];
        const key = target?.path || target?.url;
        if (key) {
            // 새로 이번 편집 세션에서 올린 이미지는 즉시 정리, 기존 저장된 이미지는 저장 성공 후에만 삭제
            if (newlyUploadedTargets.includes(key)) {
                deleteStorageFileByUrl(key).catch(() => {});
                setNewlyUploadedTargets(prev => prev.filter(p => p !== key));
            } else {
                setPendingDeleteTargets(prev => (prev.includes(key) ? prev : [...prev, key]));
            }
        }
        setFormData(prev => ({
            ...prev,
            images: prev.images.filter((_: unknown, i: number) => i !== index)
        }));
    };

    const handleCancelBack = () => {
        onBack();
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.title || !formData.content || !formData.startDate || !formData.endDate) {
            toast.error('필수 항목을 모두 입력해주세요.');
            return;
        }

        setLoading(true);
        const res = await upsertNotice({
            _id: formData._id as string || undefined,
            title: formData.title,
            content: formData.content,
            startDate: new Date(formData.startDate),
            endDate: new Date(formData.endDate),
            isActive: formData.isActive,
            priority: formData.priority,
            images: formData.images,
        });
        if (res.success) {
            savedRef.current = true;
            if (pendingDeleteTargets.length > 0) {
                Promise.allSettled(pendingDeleteTargets.map(target => deleteStorageFileByUrl(target)));
            }
            toast.success('공지사항이 저장되었습니다.');
            onSuccess();
        } else {
            toast.error(res.error || '저장에 실패했습니다.');
        }
        setLoading(false);
    };

    return (
        <div className="max-w-4xl mx-auto space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex items-center justify-between">
                <button
                    type="button"
                    onClick={handleCancelBack}
                    className="flex items-center gap-2 text-gray-600 hover:text-black transition-colors group"
                >
                    <div className="w-8 h-8 rounded-full bg-white border border-gray-100 flex items-center justify-center group-hover:bg-black group-hover:text-white transition-all shadow-sm">
                        <ChevronLeft className="w-4 h-4" />
                    </div>
                    <span className="text-xs font-black">목록으로 돌아가기</span>
                </button>
                <button
                    onClick={handleSubmit}
                    disabled={loading || uploading}
                    className="flex items-center gap-2 px-7 py-3 bg-black text-white rounded-2xl text-xs font-black hover:bg-accent hover:text-charcoal transition-all shadow-xl shadow-black/10 disabled:bg-gray-200"
                >
                    {loading ? '저장 중...' : (
                        <>
                            <Save className="w-4 h-4" />
                            공지사항 저장
                        </>
                    )}
                </button>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Left Column: Form Info */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white rounded-3xl p-8 border border-gray-100 shadow-sm space-y-6">
                        <div className="space-y-3">
                            <label htmlFor="notice-title" className="text-xs font-black text-gray-700 ml-1">공지 제목</label>
                            <input
                                id="notice-title"
                                type="text"
                                placeholder="공지사항 제목을 입력해 주세요"
                                value={formData.title}
                                onChange={(e) => setFormData(prev => ({ ...prev, title: e.target.value }))}
                                className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl text-base font-bold focus:ring-2 focus:ring-black/5 transition-all outline-none"
                            />
                        </div>

                        <div className="space-y-3">
                            <label htmlFor="notice-content" className="text-xs font-black text-gray-700 ml-1">상세 내용</label>
                            <textarea
                                id="notice-content"
                                placeholder="공지사항 상세 내용을 입력해 주세요..."
                                rows={10}
                                value={formData.content}
                                onChange={(e) => setFormData(prev => ({ ...prev, content: e.target.value }))}
                                className="w-full px-5 py-3.5 bg-gray-50 border-none rounded-2xl text-base focus:ring-2 focus:ring-black/5 transition-all outline-none resize-none"
                            />
                        </div>
                    </div>

                    {/* Image Multi-upload */}
                    <div className="bg-white rounded-3xl p-8 border border-gray-100 shadow-sm space-y-6">
                        <div>
                            <div className="flex justify-between items-center mb-6">
                                <h3 className="text-sm font-black text-black">첨부 이미지 ({formData.images.length}/10)</h3>
                                <label className="cursor-pointer px-4 py-2 bg-gray-50 text-xs sm:text-sm font-black rounded-xl hover:bg-black hover:text-white transition-all">
                                    <Upload className="w-3 h-3 inline-block mr-2" />
                                    이미지 추가
                                    <input type="file" multiple accept="image/*" onChange={handleImageUpload} className="hidden" />
                                </label>
                            </div>

                            {formData.images.length > 0 ? (
                                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-4">
                                    {formData.images.map((img: IBaseNotice['images'][0], idx: number) => (
                                        <div key={idx} className="aspect-square rounded-2xl bg-gray-50 relative group overflow-hidden border border-gray-100">
                                            <Image src={img.url} alt={`Preview ${idx}`} fill className="object-cover" />
                                            <button
                                                type="button"
                                                onClick={() => removeImage(idx)}
                                                title="이미지 제거"
                                                aria-label="이미지 제거"
                                                className="absolute top-2 right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center shadow"
                                            >
                                                <X className="w-3 h-3" />
                                            </button>
                                            {idx === 0 && (
                                                <div className="absolute bottom-0 left-0 right-0 bg-black/60 text-white text-xs font-black py-1 text-center">대표</div>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="aspect-[4/1] bg-gray-50 rounded-[30px] border-2 border-dashed border-gray-100 flex flex-col items-center justify-center text-gray-500">
                                    <Upload className="w-8 h-8 mb-2 opacity-20" />
                                    <span className="text-xs font-bold opacity-60">전시 포스터 또는 안내 이미지를 등록하세요</span>
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Right Column: Settings */}
                <div className="lg:col-span-1 space-y-6">
                    <div className="bg-gray-900 rounded-3xl p-7 text-white space-y-6 shadow-xl">
                        <div className="flex items-center gap-3 text-accent mb-2">
                            <Calendar className="w-5 h-5" />
                            <h3 className="text-sm font-black text-white">노출 기간 및 설정</h3>
                        </div>

                        <div className="space-y-5">
                            <div className="space-y-2">
                                <label htmlFor="notice-start-date" className="text-xs font-bold text-gray-300 ml-1">노출 시작일</label>
                                <input
                                    id="notice-start-date"
                                    type="date"
                                    title="시작 날짜"
                                    value={formData.startDate}
                                    onChange={(e) => setFormData(prev => ({ ...prev, startDate: e.target.value }))}
                                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-xs font-bold text-white [color-scheme:dark] focus:ring-1 focus:ring-accent transition-all outline-none"
                                />
                            </div>
                            <div className="space-y-2">
                                <label htmlFor="notice-end-date" className="text-xs font-bold text-gray-300 ml-1">노출 종료일</label>
                                <input
                                    id="notice-end-date"
                                    type="date"
                                    title="종료 날짜"
                                    value={formData.endDate}
                                    onChange={(e) => setFormData(prev => ({ ...prev, endDate: e.target.value }))}
                                    className="w-full px-4 py-3 bg-white/10 border border-white/20 rounded-xl text-xs font-bold text-white [color-scheme:dark] focus:ring-1 focus:ring-accent transition-all outline-none"
                                />
                            </div>
                            <div className="pt-4 border-t border-white/10 space-y-4">
                                <div className="flex items-center justify-between">
                                    <label htmlFor="notice-priority" className="text-xs font-bold text-gray-300">노출 우선순위</label>
                                    <input
                                        id="notice-priority"
                                        type="number"
                                        title="노출 우선순위"
                                        value={formData.priority}
                                        onChange={(e) => {
                                            const parsed = parseInt(e.target.value, 10);
                                            setFormData(prev => ({ ...prev, priority: Number.isNaN(parsed) ? 0 : parsed }));
                                        }}
                                        className="w-20 px-3 py-2 bg-white/10 border border-white/20 rounded-lg text-right text-xs font-black text-white outline-none"
                                    />
                                </div>
                                <div className="flex items-center justify-between">
                                    <span className="text-xs font-bold text-gray-300">노출 활성화</span>
                                    <button
                                        type="button"
                                        role="switch"
                                        aria-checked={formData.isActive}
                                        aria-label="공지사항 노출 활성화"
                                        onClick={() => setFormData(prev => ({ ...prev, isActive: !prev.isActive }))}
                                        title={formData.isActive ? '비활성화하기' : '활성화하기'}
                                        className={`w-12 h-6 rounded-full relative transition-colors duration-300 ${formData.isActive ? 'bg-accent' : 'bg-white/20'}`}
                                    >
                                        <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all duration-300 ${formData.isActive ? 'right-1' : 'left-1'}`} />
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="bg-[#F4F1EE] rounded-3xl p-6 border border-gray-200 flex gap-4">
                        <AlertCircle className="w-5 h-5 text-accent shrink-0" />
                        <p className="text-sm text-gray-800 leading-relaxed font-medium">
                            공지사항은 설정된 기간 동안만 홈페이지 모달 형식으로 자동 노출됩니다. 이미지가 없는 경우 텍스트 요약본이 노출됩니다.
                        </p>
                    </div>
                </div>
            </div>
        </div>
    );
}
