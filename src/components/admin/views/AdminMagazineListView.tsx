"use client";

import React, { useState, useEffect } from 'react';
import Image from 'next/image';
import {
    Plus,
    Search,
    Edit2,
    Trash2,
    Eye,
    Clock,
    CheckCircle2,
    XCircle,
    Star,
    Loader2
} from 'lucide-react';
import { getAllMagazinesAdmin, deleteMagazine } from '@/app/actions/magazine';
import { toggleMagazineFeatured } from '@/app/actions/admin';
import { deleteStorageFileByUrl } from '@/lib/upload';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import type { IMagazine } from './AdminMagazineEditorView';

interface MagazineListItem extends IMagazine {
    _id: string;
    view_count?: number;
    isFeatured?: boolean;
    createdAt: string | Date;
}

interface AdminMagazineListViewProps {
    onEdit: (magazine: MagazineListItem) => void;
    onCreate: () => void;
}

export default function AdminMagazineListView({ onEdit, onCreate }: AdminMagazineListViewProps) {
    const toast = useToast();
    const confirm = useConfirm();
    const [magazines, setMagazines] = useState<MagazineListItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [loadingId, setLoadingId] = useState<string | null>(null);

    const fetchMagazines = async () => {
        setLoading(true);
        const res = await getAllMagazinesAdmin();
        if (res.success && Array.isArray(res.magazines)) {
            setMagazines(res.magazines as MagazineListItem[]);
        }
        setLoading(false);
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            fetchMagazines();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const handleDelete = async (id: string) => {
        const ok = await confirm({
            title: '기사 삭제',
            message: '정말로 이 기사를 삭제하시겠습니까?',
            confirmText: '삭제',
            danger: true,
        });
        if (!ok) return;
        setLoadingId(id);
        try {
            const res = await deleteMagazine(id);
            if (res.success) {
                const targets =
                    Array.isArray(res.storagePaths) && res.storagePaths.length > 0
                        ? res.storagePaths
                        : res.storagePath
                          ? [res.storagePath]
                          : [];
                if (targets.length > 0) {
                    await Promise.allSettled(
                        targets.map((target) => deleteStorageFileByUrl(target))
                    );
                }
                toast.success('매거진 기사가 삭제되었습니다.');
                fetchMagazines();
            } else {
                toast.error(res.error || '삭제에 실패했습니다.');
            }
        } finally {
            setLoadingId(null);
        }
    };

    const handleToggleFeatured = async (id: string, isFeatured: boolean) => {
        setLoadingId(id);
        try {
            const res = await toggleMagazineFeatured(id, isFeatured);
            if (res.success) {
                setMagazines((prev) =>
                    prev.map((m) => (m._id === id ? { ...m, isFeatured } : m))
                );
                toast.success(isFeatured ? '홈 추천 기사로 지정되었습니다.' : '홈 추천이 해제되었습니다.');
            } else {
                toast.error(res.error || '추천 상태 변경에 실패했습니다.');
            }
        } finally {
            setLoadingId(null);
        }
    };

    const filteredMagazines = magazines.filter(
        (m) =>
            m.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
            m.category.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="relative flex-1 max-w-md group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600 group-focus-within:text-black transition-colors" />
                    <input
                        type="text"
                        aria-label="기사 제목 또는 카테고리 검색"
                        placeholder="기사 제목 또는 카테고리 검색"
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-12 pr-4 py-3 bg-white border border-gray-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-black/5 focus:border-black transition-all shadow-sm"
                    />
                </div>
                <button
                    type="button"
                    onClick={onCreate}
                    className="flex items-center gap-2 px-6 py-3 bg-black text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-all shadow-lg shadow-black/5 active:scale-95"
                >
                    <Plus className="w-4 h-4" /> 새 기사 작성
                </button>
            </div>

            <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
                {/* 모바일 카드 뷰 */}
                {!loading && filteredMagazines.length > 0 && (
                    <div className="md:hidden divide-y divide-gray-100">
                        {filteredMagazines.map((mag) => (
                            <div key={`m-${mag._id}`} className="p-4 space-y-3 text-xs">
                                <div className="flex items-start gap-3">
                                    <div className="relative w-20 h-14 rounded-lg overflow-hidden bg-gray-100 shrink-0">
                                        {mag.thumbnail_url && (
                                            <Image src={mag.thumbnail_url} alt={mag.title} fill sizes="80px" className="object-cover" />
                                        )}
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <p className="font-bold text-gray-900 text-sm line-clamp-2">{mag.title}</p>
                                        <div className="flex flex-wrap items-center gap-2 mt-1 text-gray-600">
                                            <span className="px-2 py-0.5 bg-gray-100 text-gray-700 font-bold rounded-full">{mag.category}</span>
                                            {mag.layoutType === 'image_magazine' && (
                                                <span className="px-2 py-0.5 bg-[#F4F1EE] text-[#9e7c38] border border-[#C5A059]/30 font-bold rounded-full tabular-nums">
                                                    이미지 매거진 · {mag.pages?.length || 0}p
                                                </span>
                                            )}
                                            <span>{new Date(mag.createdAt).toLocaleDateString()}</span>
                                            <span className="inline-flex items-center gap-1 tabular-nums">
                                                <Eye className="w-3.5 h-3.5" /> {mag.view_count || 0}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    {mag.is_published ? (
                                        <span className="flex items-center gap-1 font-black text-green-600">
                                            <CheckCircle2 className="w-3.5 h-3.5" /> 공개 중
                                        </span>
                                    ) : (
                                        <span className="flex items-center gap-1 font-black text-gray-500">
                                            <XCircle className="w-3.5 h-3.5" /> 비공개
                                        </span>
                                    )}
                                    <div className="flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => handleToggleFeatured(mag._id, !mag.isFeatured)}
                                            disabled={loadingId === mag._id}
                                            aria-label="홈페이지 추천 기사 토글"
                                            className={`p-2 rounded-lg border ${
                                                mag.isFeatured
                                                    ? 'bg-yellow-50 text-yellow-500 border-yellow-100'
                                                    : 'bg-gray-50 text-gray-500 border-gray-100'
                                            }`}
                                        >
                                            <Star fill={mag.isFeatured ? "currentColor" : "none"} className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => onEdit(mag)}
                                            aria-label="기사 수정"
                                            className="p-2 bg-gray-50 text-gray-700 rounded-lg"
                                        >
                                            <Edit2 className="w-4 h-4" />
                                        </button>
                                        <button
                                            type="button"
                                            disabled={loadingId === mag._id}
                                            onClick={() => handleDelete(mag._id)}
                                            aria-label="기사 삭제"
                                            className="p-2 bg-red-50 text-red-500 rounded-lg disabled:opacity-40"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}

                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50/50 border-b border-gray-50">
                                <th className="px-8 py-5 text-xs font-black text-gray-600 uppercase tracking-widest">기사 정보</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest">카테고리</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest">조회수</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest text-center">홈 추천</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest">상태</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest text-right">관리</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {filteredMagazines.map((mag) => (
                                <tr key={mag._id} className="hover:bg-gray-50/30 transition-colors group">
                                    <td className="px-8 py-5">
                                        <div className="flex items-center gap-4">
                                            <div className="relative w-16 h-12 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0">
                                                {mag.thumbnail_url && (
                                                    <Image
                                                        src={mag.thumbnail_url}
                                                        alt={mag.title}
                                                        fill
                                                        sizes="64px"
                                                        className="object-cover"
                                                    />
                                                )}
                                            </div>
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <p className="font-bold text-gray-900 text-sm line-clamp-1">{mag.title}</p>
                                                    {mag.layoutType === 'image_magazine' && (
                                                        <span className="shrink-0 px-2 py-0.5 bg-[#F4F1EE] text-[#9e7c38] border border-[#C5A059]/30 text-[11px] font-bold rounded-full tabular-nums">
                                                            이미지 매거진 · {mag.pages?.length || 0}p
                                                        </span>
                                                    )}
                                                </div>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <Clock className="w-3 h-3 text-gray-600" />
                                                    <span className="text-xs text-gray-600 font-medium">
                                                        {new Date(mag.createdAt).toLocaleDateString()}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-5">
                                        <span className="px-3 py-1 bg-gray-100 text-gray-600 text-xs font-bold rounded-full uppercase tracking-tighter">
                                            {mag.category}
                                        </span>
                                    </td>
                                    <td className="px-6 py-5">
                                        <div className="flex items-center gap-2 text-sm text-gray-600">
                                            <Eye className="w-4 h-4 text-gray-500" />
                                            {mag.view_count || 0}
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 text-center">
                                        <button
                                            type="button"
                                            onClick={() => handleToggleFeatured(mag._id, !mag.isFeatured)}
                                            disabled={loadingId === mag._id}
                                            className={`p-2 rounded-xl transition-all shadow-sm mx-auto flex items-center justify-center ${
                                                mag.isFeatured
                                                    ? 'bg-yellow-50 text-yellow-500 border border-yellow-100'
                                                    : 'bg-gray-50 text-gray-500 border border-gray-100 hover:text-gray-700 hover:bg-gray-100'
                                            }`}
                                            title="홈페이지 추천 기사 노출"
                                            aria-label="홈페이지 추천 기사 토글"
                                        >
                                            {loadingId === mag._id ? (
                                                <Loader2 className="w-5 h-5 animate-spin text-gray-600" />
                                            ) : (
                                                <Star fill={mag.isFeatured ? "currentColor" : "none"} className="w-5 h-5" />
                                            )}
                                        </button>
                                    </td>
                                    <td className="px-6 py-5">
                                        <div className="flex items-center gap-2">
                                            {mag.is_published ? (
                                                <span className="flex items-center gap-1.5 text-xs font-black text-green-600 uppercase tracking-widest">
                                                    <CheckCircle2 className="w-3 h-3" /> 공개 중
                                                </span>
                                            ) : (
                                                <span className="flex items-center gap-1.5 text-xs font-black text-gray-500 uppercase tracking-widest">
                                                    <XCircle className="w-3 h-3" /> 비공개
                                                </span>
                                            )}
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 text-right">
                                        <div className="flex items-center justify-end gap-2">
                                            <button
                                                type="button"
                                                onClick={() => onEdit(mag)}
                                                className="p-2 bg-gray-50 text-gray-600 rounded-lg hover:bg-black hover:text-white transition-all shadow-sm"
                                                title="수정"
                                                aria-label="기사 수정"
                                            >
                                                <Edit2 className="w-4 h-4" />
                                            </button>
                                            <button
                                                type="button"
                                                disabled={loadingId === mag._id}
                                                onClick={() => handleDelete(mag._id)}
                                                className="p-2 bg-red-50 text-red-500 rounded-lg hover:bg-red-500 hover:text-white transition-all shadow-sm disabled:opacity-40"
                                                title="삭제"
                                                aria-label="기사 삭제"
                                            >
                                                {loadingId === mag._id ? (
                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                ) : (
                                                    <Trash2 className="w-4 h-4" />
                                                )}
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {!loading && filteredMagazines.length === 0 && (
                    <div className="py-32 text-center text-gray-500 font-medium">
                        등록된 매거진 기사가 없습니다.
                    </div>
                )}
                {loading && (
                    <div className="py-32 flex justify-center">
                        <div className="w-8 h-8 border-4 border-black border-t-transparent rounded-full animate-spin" />
                    </div>
                )}
            </div>
        </div>
    );
}
