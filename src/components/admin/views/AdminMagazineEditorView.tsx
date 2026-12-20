"use client";

import React, { useState, useRef, useEffect } from 'react';
import {
    Save,
    Image as ImageIcon,
    Loader2,
    CheckCircle2,
    ChevronLeft,
    Upload,
    Sparkles
} from 'lucide-react';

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
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import { createMagazine, updateMagazine } from '@/app/actions/magazine';
import Image from 'next/image';
import { useToast } from '@/components/common/UIProvider';

export interface IMagazine {
    _id?: string;
    title: string;
    content: string;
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

export default function AdminMagazineEditorView({ initialData, onBack, onSuccess }: AdminMagazineEditorViewProps) {
    const toast = useToast();
    const [loading, setLoading] = useState(false);
    const [success, setSuccess] = useState(false);
    const [thumbnailPreview, setThumbnailPreview] = useState<string | null>(initialData?.thumbnail_url || null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const [formData, setFormData] = useState({
        title: initialData?.title || '',
        content: initialData?.content || '',
        category: initialData?.category || 'Story',
        thumbnail_url: initialData?.thumbnail_url || '',
        thumbnail_storage_path: initialData?.thumbnail_storage_path || '',
        is_published: initialData?.is_published ?? true,
    });

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value, type } = e.target;
        const val = type === 'checkbox' ? (e.target as HTMLInputElement).checked : value;
        setFormData(prev => ({ ...prev, [name]: val }));
    };

    const uploadedTempPathRef = useRef<string | null>(null);
    const savedRef = useRef(false);

    useEffect(() => {
        return () => {
            if (!savedRef.current && uploadedTempPathRef.current) {
                deleteStorageFileByUrl(uploadedTempPathRef.current).catch(() => {});
            }
        };
    }, []);

    const handleThumbnailUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;

        setLoading(true);
        try {
            const { downloadURL, storagePath } = await uploadImageAsWebP(file, 'magazine', {
                maxSizeMB: 0.8,
                maxWidthOrHeight: 1200
            });

            if (uploadedTempPathRef.current && uploadedTempPathRef.current !== storagePath) {
                deleteStorageFileByUrl(uploadedTempPathRef.current).catch(() => {});
            }
            uploadedTempPathRef.current = storagePath || downloadURL;

            setThumbnailPreview(downloadURL);
            setFormData(prev => ({
                ...prev,
                thumbnail_url: downloadURL,
                thumbnail_storage_path: storagePath,
            }));
        } catch (error) {
            console.error("Image upload failed:", error);
            toast.error("이미지 업로드에 실패했습니다.");
        } finally {
            setLoading(false);
            e.target.value = '';
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!formData.title || !formData.content || !formData.thumbnail_url) {
            toast.error("제목, 내용, 썸네일은 필수 항목입니다.");
            return;
        }

        setLoading(true);
        try {
            const res = (initialData && initialData._id)
                ? await updateMagazine(initialData._id, formData)
                : await createMagazine(formData);

            if (res.success) {
                savedRef.current = true;
                const oldTarget = initialData?.thumbnail_storage_path || initialData?.thumbnail_url;
                const newTarget = formData.thumbnail_storage_path || formData.thumbnail_url;
                if (initialData?._id && oldTarget && oldTarget !== newTarget) {
                    deleteStorageFileByUrl(oldTarget).catch(() => {});
                }
                setSuccess(true);
                toast.success(initialData ? '매거진 기사가 수정되었습니다.' : '매거진 기사가 등록되었습니다.');
                setTimeout(onSuccess, 1000);
            } else {
                toast.error(res.error || "매거진 등록에 실패했습니다.");
            }
        } catch (error) {
            console.error("Failed to save magazine:", error);
            toast.error("서버 오류가 발생했습니다.");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header */}
            <div className="flex items-center justify-between mb-12">
                <button
                    onClick={onBack}
                    className="flex items-center gap-2 text-gray-600 hover:text-black transition-colors font-bold text-sm"
                >
                    <ChevronLeft className="w-5 h-5" /> 목록으로 돌아가기
                </button>
                <div className="flex gap-4">
                    <button
                        type="button"
                        onClick={handleSubmit}
                        disabled={loading || success}
                        className="flex items-center gap-2 px-8 py-4 bg-black text-white rounded-2xl text-sm font-bold hover:bg-gray-800 active:scale-95 transition-all shadow-xl shadow-black/10 disabled:bg-gray-100 disabled:text-gray-600"
                    >
                        {loading ? <Loader2 className="w-4 h-4 animate-spin" /> :
                            success ? <CheckCircle2 className="w-4 h-4 text-green-400" /> :
                                <Save className="w-4 h-4" />}
                        {success ? '저장 완료' : initialData ? '기사 수정하기' : '기사 등록하기'}
                    </button>
                </div>
            </div>

            <form onSubmit={handleSubmit} className="space-y-8">
                {/* 초안 템플릿 빠른 불러오기 (신규 작성 시) */}
                {!initialData?._id && (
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
                                        toast.success(`"${tpl.label}" 초안이 적용되었습니다. 썸네일을 등록해 발행하세요.`);
                                    }}
                                    className="px-3.5 py-1.5 bg-white border border-gray-200 hover:border-black rounded-full text-xs font-bold text-charcoal transition-colors"
                                >
                                    {tpl.label}
                                </button>
                            ))}
                        </div>
                    </div>
                )}

                {/* Thumbnail Upload Zone */}
                <div
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full aspect-[21/9] bg-gray-50 rounded-3xl border-2 border-dashed border-gray-100 flex flex-col items-center justify-center cursor-pointer hover:bg-white hover:border-black/10 transition-all overflow-hidden relative group"
                >
                    {thumbnailPreview ? (
                        <>
                            <Image src={thumbnailPreview} alt="Thumbnail Preview" fill className="object-cover" />
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center">
                                <p className="text-white font-bold flex items-center gap-2">
                                    <Upload className="w-5 h-5" /> 이미지 교체하기
                                </p>
                            </div>
                        </>
                    ) : (
                        <div className="text-center space-y-4">
                            <div className="w-16 h-16 bg-white rounded-3xl flex items-center justify-center mx-auto shadow-sm">
                                <ImageIcon className="w-8 h-8 text-gray-500" />
                            </div>
                            <div className="space-y-1">
                                <p className="font-bold text-gray-900">대표 썸네일 이미지 등록</p>
                                <p className="text-xs text-gray-600">권장 사이즈: 1200 x 515 (WebP 지원)</p>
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

                <div className="bg-white p-5 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6 sm:space-y-8">
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                        <div className="space-y-2.5">
                            <label htmlFor="category" className="text-sm font-bold text-gray-900 ml-1">카테고리 설정</label>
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
                        <div className="flex items-center justify-end pt-8">
                            <label htmlFor="is_published" className="flex items-center gap-3 cursor-pointer group focus-within:ring-2 focus-within:ring-offset-2 focus-within:ring-black rounded-full px-1 py-0.5">
                                <input
                                    id="is_published"
                                    type="checkbox"
                                    name="is_published"
                                    checked={formData.is_published}
                                    onChange={handleInputChange}
                                    className="sr-only"
                                />
                                <div className={`w-12 h-6 rounded-full transition-all relative ${formData.is_published ? 'bg-black' : 'bg-gray-200'}`}>
                                    <div className={`absolute top-1 w-4 h-4 bg-white rounded-full transition-all ${formData.is_published ? 'left-7' : 'left-1'}`} />
                                </div>
                                <span className={`text-sm font-bold ${formData.is_published ? 'text-black' : 'text-gray-600'}`}>
                                    {formData.is_published ? '기사 공개' : '비공개 저장'}
                                </span>
                            </label>
                        </div>
                    </div>

                    <div className="space-y-2.5">
                        <label htmlFor="title" className="text-sm font-bold text-gray-900 ml-1">기사 제목</label>
                        <input
                            id="title"
                            type="text"
                            name="title"
                            value={formData.title}
                            onChange={handleInputChange}
                            placeholder="전달하고 싶은 소식의 제목을 입력하세요."
                            className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-gray-900 font-bold text-xl transition-all outline-none shadow-sm"
                        />
                    </div>

                    <div className="space-y-2.5">
                        <label htmlFor="content" className="text-sm font-bold text-gray-900 ml-1">기사 본문 내용</label>
                        <textarea
                            id="content"
                            name="content"
                            value={formData.content}
                            onChange={handleInputChange}
                            rows={15}
                            placeholder="여기에 소식을 작성하세요. (HTML 지원)"
                            className="w-full px-6 py-6 bg-gray-50 border-2 border-transparent rounded-3xl focus:bg-white focus:border-black text-gray-900 font-medium transition-all outline-none shadow-sm resize-none leading-relaxed"
                        />
                        <p className="text-xs text-gray-600 ml-2 italic">* 추후 에디터(WYSIWYG) 라이브러리를 통해 고도화될 예정입니다.</p>
                    </div>
                </div>
            </form>
        </div>
    );
}
