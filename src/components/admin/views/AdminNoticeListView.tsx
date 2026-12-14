'use client';

import React, { useState, useEffect } from 'react';
import { Plus, Search, Edit2, Trash2, Eye, EyeOff, Calendar } from 'lucide-react';
import { getNotices, deleteNotice, toggleNoticeActive } from '@/app/actions/notice';
import { deleteStorageFileByUrl } from '@/lib/upload';
import Image from 'next/image';
import type { IBaseNotice } from '@/models/Notice';
import { useConfirm, useToast } from '@/components/common/UIProvider';

interface NoticeListItem extends IBaseNotice {
    _id: string;
}

interface AdminNoticeListViewProps {
    onEdit: (notice: NoticeListItem) => void;
    onCreate: () => void;
}

export default function AdminNoticeListView({ onEdit, onCreate }: AdminNoticeListViewProps) {
    const toast = useToast();
    const confirm = useConfirm();
    const [notices, setNotices] = useState<NoticeListItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');

    const loadNotices = async () => {
        setLoading(true);
        const res = await getNotices();
        if (res.success && Array.isArray(res.notices)) {
            setNotices(res.notices as NoticeListItem[]);
        }
        setLoading(false);
    };

    useEffect(() => {
        const timer = setTimeout(() => {
            loadNotices();
        }, 0);
        return () => clearTimeout(timer);
    }, []);

    const handleDelete = async (id: string) => {
        const ok = await confirm({
            title: '공지사항 삭제',
            message: '정말 삭제하시겠습니까?',
            confirmText: '삭제',
            danger: true,
        });
        if (!ok) return;
        const res = await deleteNotice(id);
        if (res.success) {
            if (Array.isArray(res.imagePaths) && res.imagePaths.length > 0) {
                await Promise.allSettled(
                    res.imagePaths.map((p) => deleteStorageFileByUrl(p))
                );
            }
            setNotices(prev => prev.filter(n => n._id !== id));
            toast.success('공지사항이 삭제되었습니다.');
        } else {
            toast.error(res.error || '삭제에 실패했습니다.');
        }
    };

    const handleToggleActive = async (id: string, currentStatus: boolean) => {
        const res = await toggleNoticeActive(id, !currentStatus);
        if (res.success) {
            setNotices(prev => prev.map(n => n._id === id ? { ...n, isActive: !currentStatus } : n));
            toast.success(!currentStatus ? '공지가 활성화되었습니다.' : '공지가 비활성화되었습니다.');
        } else {
            toast.error(res.error || '상태 변경에 실패했습니다.');
        }
    };

    const filteredNotices = notices.filter(n =>
        n.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
        n.content.toLowerCase().includes(searchTerm.toLowerCase())
    );

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Action Bar */}
            <div className="flex flex-col md:flex-row gap-6 justify-between items-start md:items-center bg-white p-6 rounded-[30px] border border-gray-100 shadow-sm">
                <div className="relative w-full md:w-96 group">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600 group-focus-within:text-black transition-colors" />
                    <input
                        type="text"
                        placeholder="Search notices..."
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-black/5 transition-all outline-none"
                    />
                </div>

                <button
                    type="button"
                    onClick={onCreate}
                    className="flex items-center gap-2 px-6 py-3 bg-black text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-accent transition-all shadow-xl shadow-black/10 active:scale-95 shrink-0"
                >
                    <Plus className="w-4 h-4" />
                    Create Notice
                </button>
            </div>

            {/* Content Area */}
            <div className="bg-white rounded-[40px] border border-gray-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-gray-50/50 border-b border-gray-100">
                            <tr>
                                <th className="px-6 py-5 text-xs font-black uppercase tracking-widest text-gray-600">Thumbnail</th>
                                <th className="px-6 py-5 text-xs font-black uppercase tracking-widest text-gray-600">Notice Info</th>
                                <th className="px-6 py-5 text-xs font-black uppercase tracking-widest text-gray-600">Period</th>
                                <th className="px-6 py-5 text-xs font-black uppercase tracking-widest text-gray-600">Status</th>
                                <th className="px-6 py-5 text-xs font-black uppercase tracking-widest text-gray-600 text-right">Actions</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {loading ? (
                                <tr>
                                    <td colSpan={5} className="px-6 py-20 text-center">
                                        <div className="w-6 h-6 border-2 border-black border-t-transparent rounded-full animate-spin mx-auto" />
                                    </td>
                                </tr>
                            ) : filteredNotices.length === 0 ? (
                                <tr>
                                    <td colSpan={5} className="px-6 py-20 text-center text-gray-600 font-serif italic">
                                        No notices found.
                                    </td>
                                </tr>
                            ) : (
                                filteredNotices.map((n) => {
                                    // 공개 공지(getActiveNotices)와 동일하게 KST 오늘 날짜 문자열(YYYY-MM-DD) 기준으로 비교
                                    const todayKstYmd = new Intl.DateTimeFormat('en-CA', {
                                        timeZone: 'Asia/Seoul',
                                        year: 'numeric',
                                        month: '2-digit',
                                        day: '2-digit',
                                    }).format(new Date());
                                    const startYmd = new Date(n.startDate).toISOString().slice(0, 10);
                                    const endYmd = new Date(n.endDate).toISOString().slice(0, 10);
                                    let status = { label: '대기', color: 'bg-blue-50 text-blue-600' };

                                    if (!n.isActive) {
                                        status = { label: '비활성', color: 'bg-gray-100 text-gray-600' };
                                    } else if (todayKstYmd >= startYmd && todayKstYmd <= endYmd) {
                                        status = { label: '진행중', color: 'bg-green-50 text-green-600 animate-pulse' };
                                    } else if (todayKstYmd > endYmd) {
                                        status = { label: '종료', color: 'bg-red-50 text-red-600' };
                                    }

                                    return (
                                        <tr key={n._id} className="hover:bg-gray-50/30 transition-colors group">
                                            <td className="px-6 py-4">
                                                <div className="w-12 h-12 rounded-lg bg-gray-100 overflow-hidden relative">
                                                    {n.images && n.images.length > 0 ? (
                                                        <Image src={n.images[0].url} alt={n.title} fill sizes="48px" className="object-cover" />
                                                    ) : (
                                                        <div className="w-full h-full flex items-center justify-center text-xs text-gray-600 font-bold uppercase p-1 text-center">No Img</div>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="space-y-0.5">
                                                    <p className="font-bold text-gray-900 line-clamp-1">{n.title}</p>
                                                    <p className="text-xs text-gray-600 font-medium uppercase tracking-tight">Priority: {n.priority}</p>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex flex-col gap-1">
                                                    <div className="flex items-center gap-1.5 text-xs sm:text-sm font-bold text-gray-700 font-mono">
                                                        <Calendar className="w-3 h-3 text-gray-500" />
                                                        {startYmd} ~ {endYmd}
                                                    </div>
                                                </div>
                                            </td>
                                            <td className="px-6 py-4">
                                                <span className={`text-xs font-black uppercase tracking-widest px-2 py-1 rounded-md ${status.color}`}>
                                                    {status.label}
                                                </span>
                                            </td>
                                            <td className="px-6 py-4">
                                                <div className="flex items-center justify-end gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleToggleActive(n._id, n.isActive)}
                                                        className={`p-2 rounded-lg transition-colors ${n.isActive ? 'text-green-600 hover:bg-green-50' : 'text-gray-500 hover:bg-gray-50'}`}
                                                        title={n.isActive ? '비활성화' : '활성화'}
                                                        aria-label={n.isActive ? '공지 비활성화' : '공지 활성화'}
                                                    >
                                                        {n.isActive ? <Eye className="w-4 h-4" /> : <EyeOff className="w-4 h-4" />}
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => onEdit(n)}
                                                        className="p-2 text-gray-600 hover:text-black hover:bg-gray-50 rounded-lg transition-colors"
                                                        title="수정"
                                                        aria-label="공지 수정"
                                                    >
                                                        <Edit2 className="w-4 h-4" />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDelete(n._id)}
                                                        className="p-2 text-gray-600 hover:text-red-500 hover:bg-red-50 rounded-lg transition-colors"
                                                        title="삭제"
                                                        aria-label="공지 삭제"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
