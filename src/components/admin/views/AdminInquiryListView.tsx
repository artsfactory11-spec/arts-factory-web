"use client";

import React, { useEffect, useMemo, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { MessageSquare, Calendar, Phone, Mail, Search, Send, CheckCircle2, StickyNote, RefreshCw } from 'lucide-react';
import { getInquiries, updateInquiryStatus, replyToInquiry } from '@/app/actions/inquiry';
import { useToast, useConfirm } from '@/components/common/UIProvider';

interface InquiryItem {
    _id: string;
    user_id?: string | null;
    name: string;
    email: string;
    phone: string;
    organization?: string;
    type: 'purchase' | 'rental' | 'general';
    artwork_id?: { _id?: string; title?: string } | null;
    artist_id?: { _id?: string; name?: string } | null;
    message?: string;
    status: 'pending' | 'contacted' | 'completed';
    admin_reply?: string;
    replied_at?: string;
    replied_by?: string;
    internal_note?: string;
    createdAt: string;
}

const AdminInquiryListView = () => {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();
    const [inquiries, setInquiries] = useState<InquiryItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'contacted' | 'completed'>('all');
    const [typeFilter, setTypeFilter] = useState<'all' | 'purchase' | 'rental' | 'general'>('all');

    const [openReplyId, setOpenReplyId] = useState<string | null>(null);
    const [replyDraft, setReplyDraft] = useState('');
    const [noteDraft, setNoteDraft] = useState('');
    const [savingId, setSavingId] = useState<string | null>(null);
    const [statusBusyId, setStatusBusyId] = useState<string | null>(null);

    const loadInquiries = useCallback(async () => {
        setLoading(true);
        const res = await getInquiries();
        if (res.success) {
            setInquiries(res.inquiries);
        } else {
            toast.error(res.error || '문의 내역을 불러오지 못했습니다.');
        }
        setLoading(false);
    }, [toast]);

    useEffect(() => {
        let active = true;
        const load = async () => {
            const res = await getInquiries();
            if (!active) return;
            if (res.success) {
                setInquiries(res.inquiries);
            } else {
                toast.error(res.error || '문의 내역을 불러오지 못했습니다.');
            }
            setLoading(false);
        };
        load();
        return () => {
            active = false;
        };
    }, [toast]);

    const handleStatusUpdate = async (id: string, status: 'pending' | 'contacted' | 'completed') => {
        setStatusBusyId(id);
        const res = await updateInquiryStatus(id, status);
        if (res.success) {
            setInquiries((prev) => prev.map((inq) => (inq._id === id ? { ...inq, status } : inq)));
            toast.success('문의 상태가 변경되었습니다.');
            router.refresh();
        } else {
            toast.error(res.error || '상태 변경에 실패했습니다.');
        }
        setStatusBusyId(null);
    };

    const confirmCloseUnsavedReply = async () => {
        if (!openReplyId) return true;
        const prevOpen = inquiries.find((i) => i._id === openReplyId);
        const hasUnsaved =
            prevOpen &&
            (replyDraft !== (prevOpen.admin_reply || '') || noteDraft !== (prevOpen.internal_note || ''));
        if (!hasUnsaved) return true;
        return confirm({
            title: '작성 중인 답변 닫기',
            message: '저장하지 않은 답변·메모 내용이 있습니다. 무시하고 닫으시겠습니까?',
            confirmText: '닫기',
            danger: true,
        });
    };

    const openReplyEditor = async (inq: InquiryItem) => {
        if (openReplyId === inq._id) {
            if (await confirmCloseUnsavedReply()) {
                setOpenReplyId(null);
            }
            return;
        }
        if (openReplyId) {
            const ok = await confirmCloseUnsavedReply();
            if (!ok) return;
        }
        setOpenReplyId(inq._id);
        setReplyDraft(inq.admin_reply || '');
        setNoteDraft(inq.internal_note || '');
    };

    const handleSaveReply = async (inq: InquiryItem, nextStatus: 'contacted' | 'completed') => {
        setSavingId(inq._id);
        const res = await replyToInquiry(inq._id, {
            admin_reply: replyDraft,
            internal_note: noteDraft,
            status: nextStatus,
        });
        if (res.success && res.inquiry) {
            setInquiries((prev) =>
                prev.map((item) =>
                    item._id === inq._id
                        ? {
                              ...item,
                              status: res.inquiry.status,
                              admin_reply: res.inquiry.admin_reply,
                              replied_at: res.inquiry.replied_at,
                              replied_by: res.inquiry.replied_by,
                              internal_note: res.inquiry.internal_note,
                          }
                        : item
                )
            );
            setOpenReplyId(null);
            router.refresh();
            toast.success('답변 및 메모가 저장되었습니다. (회원인 경우 마이페이지에 즉시 노출됩니다)');
        } else {
            toast.error(res.error || '저장에 실패했습니다.');
        }
        setSavingId(null);
    };

    const counts = useMemo(() => {
        return {
            all: inquiries.length,
            pending: inquiries.filter((i) => i.status === 'pending').length,
            contacted: inquiries.filter((i) => i.status === 'contacted').length,
            completed: inquiries.filter((i) => i.status === 'completed').length,
        };
    }, [inquiries]);

    const filteredInquiries = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return inquiries.filter((inq) => {
            if (statusFilter !== 'all' && inq.status !== statusFilter) return false;
            if (typeFilter !== 'all' && inq.type !== typeFilter) return false;
            if (!q) return true;
            const hay = [
                inq.name,
                inq.email,
                inq.phone,
                inq.organization,
                inq.message,
                inq.artwork_id?.title,
                inq.artist_id?.name,
                inq.admin_reply,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return hay.includes(q);
        });
    }, [inquiries, searchQuery, statusFilter, typeFilter]);

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'completed': return 'bg-green-50 text-green-700 border border-green-100';
            case 'contacted': return 'bg-blue-50 text-blue-700 border border-blue-100';
            default: return 'bg-orange-50 text-orange-700 border border-orange-100';
        }
    };

    const getStatusLabel = (status: string) => {
        switch (status) {
            case 'completed': return '완료';
            case 'contacted': return '연락완료';
            default: return '대기중';
        }
    };

    const getTypeBadge = (type: InquiryItem['type']) => {
        if (type === 'purchase') return { label: '구매 문의', cls: 'bg-black text-white shadow-sm' };
        if (type === 'rental') return { label: '대여 신청', cls: 'bg-amber-50 text-amber-800 border border-amber-200' };
        return { label: '일반 / 물류 문의', cls: 'bg-gray-100 text-gray-700' };
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center py-20">
                <div className="w-8 h-8 border-4 border-black border-t-transparent rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-end gap-4">
                <div>
                    <h2 className="text-3xl font-bold tracking-tighter">1:1 · B2B 문의 관리</h2>
                    <p className="text-gray-700 mt-1 text-sm">
                        답변을 저장하면 로그인 회원의 마이페이지에도 즉시 노출되며 알림이 발송됩니다.
                    </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={loadInquiries}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-gray-100 hover:bg-black hover:text-white text-gray-800 text-xs font-bold rounded-full transition-colors"
                    >
                        <RefreshCw className="w-3.5 h-3.5" /> 새로고침
                    </button>
                    <div className="px-4 py-2 bg-black text-white text-xs font-black rounded-full uppercase tracking-widest">
                        표시 {filteredInquiries.length} / 전체 {inquiries.length}
                    </div>
                </div>
            </div>

            {/* 필터 & 검색 바 */}
            <div className="bg-white border border-gray-100 rounded-2xl p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                    {(
                        [
                            { id: 'all', label: `전체 (${counts.all})` },
                            { id: 'pending', label: `대기중 (${counts.pending})` },
                            { id: 'contacted', label: `연락완료 (${counts.contacted})` },
                            { id: 'completed', label: `완료 (${counts.completed})` },
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStatusFilter(tab.id)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                                statusFilter === tab.id
                                    ? 'bg-black text-white'
                                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                <div className="flex flex-col sm:flex-row gap-3">
                    <div className="relative flex-1">
                        <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                        <input
                            type="text"
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="고객명, 연락처, 이메일, 소속, 작품명, 문의 내용 검색..."
                            className="w-full pl-10 pr-4 py-2.5 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                        />
                    </div>
                    <select
                        aria-label="문의 유형 필터"
                        value={typeFilter}
                        onChange={(e) => setTypeFilter(e.target.value as typeof typeFilter)}
                        className="px-3.5 py-2.5 text-sm border border-gray-200 rounded-xl bg-white font-semibold focus:outline-none focus:border-black"
                    >
                        <option value="all">모든 문의 유형</option>
                        <option value="purchase">구매 문의</option>
                        <option value="rental">대여(렌탈) 신청</option>
                        <option value="general">일반 / 물류 / 작가</option>
                    </select>
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {filteredInquiries.map((inquiry, i) => {
                    const typeBadge = getTypeBadge(inquiry.type);
                    const subjectLabel =
                        inquiry.artwork_id?.title ||
                        (inquiry.artist_id?.name ? `${inquiry.artist_id.name} 작가 협업 문의` : null) ||
                        (inquiry.type === 'general' ? '일반 / 물류 / 작가 문의' : '삭제된 작품');
                    const isEditorOpen = openReplyId === inquiry._id;

                    return (
                        <motion.div
                            initial={{ opacity: 0, y: 8 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: Math.min(i * 0.03, 0.2) }}
                            key={inquiry._id}
                            className="bg-white border border-gray-100 rounded-3xl p-6 sm:p-7 hover:shadow-lg hover:shadow-black/5 transition-all"
                        >
                            <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
                                <div className="flex-1 space-y-4">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className={`px-3 py-1 rounded-full text-xs font-black ${getStatusColor(inquiry.status)}`}>
                                                {getStatusLabel(inquiry.status)}
                                            </span>
                                            <span className={`px-3 py-1 rounded-full text-xs font-black ${typeBadge.cls}`}>
                                                {typeBadge.label}
                                            </span>
                                            <span
                                                className={`px-2.5 py-1 rounded-full text-[11px] font-bold border ${
                                                    inquiry.user_id
                                                        ? 'bg-sky-50 text-sky-700 border-sky-200'
                                                        : 'bg-gray-50 text-gray-600 border-gray-200'
                                                }`}
                                            >
                                                {inquiry.user_id ? '회원 (알림 연동)' : '비회원 (유선/이메일 응대)'}
                                            </span>
                                            {inquiry.admin_reply && (
                                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                    <CheckCircle2 className="w-3.5 h-3.5" /> 답변 등록됨
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-1.5 text-xs font-bold text-gray-500">
                                            <Calendar className="w-3.5 h-3.5" />
                                            {new Date(inquiry.createdAt).toLocaleString('ko-KR')}
                                        </div>
                                    </div>

                                    <div className="space-y-3">
                                        <h3 className="text-xl sm:text-2xl font-bold tracking-tight">
                                            {inquiry.organization && (
                                                <span className="text-gray-600 font-medium mr-2">[{inquiry.organization}]</span>
                                            )}
                                            {inquiry.name} <span className="text-gray-600 font-light text-lg">님</span>
                                        </h3>

                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2.5">
                                            <a
                                                href={`tel:${inquiry.phone.replace(/[^0-9+]/g, '')}`}
                                                className="flex items-center gap-2.5 text-sm text-gray-700 bg-gray-50/70 p-3 rounded-xl border border-gray-100 hover:border-gray-300"
                                            >
                                                <Phone className="w-4 h-4 text-gray-500 shrink-0" /> {inquiry.phone}
                                            </a>
                                            <a
                                                href={`mailto:${inquiry.email}`}
                                                className="flex items-center gap-2.5 text-sm text-gray-700 bg-gray-50/70 p-3 rounded-xl border border-gray-100 hover:border-gray-300 truncate"
                                            >
                                                <Mail className="w-4 h-4 text-gray-500 shrink-0" />
                                                <span className="truncate">{inquiry.email}</span>
                                            </a>
                                            <div className="flex items-center gap-2.5 text-sm text-black font-medium bg-gray-50/70 p-3 rounded-xl border border-gray-100 truncate">
                                                <MessageSquare className="w-4 h-4 text-gray-500 shrink-0" />
                                                <span className="truncate">{subjectLabel}</span>
                                            </div>
                                        </div>

                                        {inquiry.message && (
                                            <div className="bg-gray-50 p-4 rounded-2xl">
                                                <p className="text-sm text-gray-800 leading-relaxed whitespace-pre-wrap">
                                                    {inquiry.message}
                                                </p>
                                            </div>
                                        )}

                                        {/* 저장된 답변 미리보기 */}
                                        {inquiry.admin_reply && !isEditorOpen && (
                                            <div className="bg-[#F4F1EE]/70 border border-[#C5A059]/30 p-4 rounded-2xl space-y-1">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-bold text-[#9e7c38]">
                                                        등록된 고객 답변 {inquiry.replied_by ? `(${inquiry.replied_by})` : ''}
                                                    </span>
                                                    {inquiry.replied_at && (
                                                        <span className="text-gray-500">
                                                            {new Date(inquiry.replied_at).toLocaleString('ko-KR')}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                                                    {inquiry.admin_reply}
                                                </p>
                                            </div>
                                        )}

                                        {inquiry.internal_note && !isEditorOpen && (
                                            <div className="bg-yellow-50/70 border border-yellow-200/70 px-4 py-2.5 rounded-xl flex items-start gap-2 text-xs text-yellow-900">
                                                <StickyNote className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                                                <span className="whitespace-pre-wrap">내부 메모: {inquiry.internal_note}</span>
                                            </div>
                                        )}

                                        {/* 답변 작성 / 수정 폼 */}
                                        {isEditorOpen && (
                                            <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 sm:p-5 space-y-3">
                                                <div>
                                                    <label className="block text-xs font-bold text-gray-700 mb-1.5">
                                                        고객 노출 답변 (저장 시 회원 마이페이지에 표시됨)
                                                    </label>
                                                    <textarea
                                                        rows={4}
                                                        value={replyDraft}
                                                        onChange={(e) => setReplyDraft(e.target.value)}
                                                        placeholder="고객에게 안내할 답변 내용을 입력하세요..."
                                                        className="w-full p-3 text-sm bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-xs font-bold text-gray-600 mb-1.5">
                                                        관리자 내부 메모 (고객에게 노출되지 않음)
                                                    </label>
                                                    <textarea
                                                        rows={2}
                                                        value={noteDraft}
                                                        onChange={(e) => setNoteDraft(e.target.value)}
                                                        placeholder="통화 이력, 견적 협의 사항 등 내부 기록..."
                                                        className="w-full p-3 text-xs bg-white border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                                                    />
                                                </div>
                                                <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                                                    <button
                                                        type="button"
                                                        onClick={async () => {
                                                            if (await confirmCloseUnsavedReply()) {
                                                                setOpenReplyId(null);
                                                            }
                                                        }}
                                                        className="px-4 py-2 rounded-xl text-xs font-bold text-gray-600 hover:bg-gray-200"
                                                    >
                                                        닫기
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={savingId === inquiry._id}
                                                        onClick={() => handleSaveReply(inquiry, 'contacted')}
                                                        className="px-4 py-2 rounded-xl text-xs font-bold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-50 inline-flex items-center gap-1.5"
                                                    >
                                                        <Send className="w-3.5 h-3.5" /> 연락완료로 저장
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={savingId === inquiry._id}
                                                        onClick={() => handleSaveReply(inquiry, 'completed')}
                                                        className="px-4 py-2 rounded-xl text-xs font-bold bg-black text-white hover:bg-accent hover:text-charcoal disabled:opacity-50 inline-flex items-center gap-1.5"
                                                    >
                                                        <CheckCircle2 className="w-3.5 h-3.5" /> 답변 완료로 저장
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-wrap lg:flex-col justify-end gap-2 border-t lg:border-t-0 lg:border-l border-gray-100 pt-4 lg:pt-0 lg:pl-6 min-w-[156px]">
                                    <button
                                        type="button"
                                        onClick={() => openReplyEditor(inquiry)}
                                        className="flex-1 lg:flex-none py-2.5 px-4 rounded-xl text-xs font-black bg-black text-white hover:bg-accent hover:text-charcoal transition-all"
                                    >
                                        {isEditorOpen ? '답변창 닫기' : inquiry.admin_reply ? '답변 수정' : '답변 작성'}
                                    </button>
                                    <button
                                        type="button"
                                        disabled={statusBusyId === inquiry._id}
                                        onClick={() => handleStatusUpdate(inquiry._id, 'pending')}
                                        className={`flex-1 lg:flex-none py-2.5 px-4 rounded-xl text-xs font-black transition-all disabled:opacity-40 ${
                                            inquiry.status === 'pending' ? 'bg-orange-50 text-orange-700' : 'hover:bg-gray-100 text-gray-600'
                                        }`}
                                    >
                                        대기중
                                    </button>
                                    <button
                                        type="button"
                                        disabled={statusBusyId === inquiry._id}
                                        onClick={() => handleStatusUpdate(inquiry._id, 'contacted')}
                                        className={`flex-1 lg:flex-none py-2.5 px-4 rounded-xl text-xs font-black transition-all disabled:opacity-40 ${
                                            inquiry.status === 'contacted' ? 'bg-blue-50 text-blue-700' : 'hover:bg-gray-100 text-gray-600'
                                        }`}
                                    >
                                        연락완료
                                    </button>
                                    <button
                                        type="button"
                                        disabled={statusBusyId === inquiry._id}
                                        onClick={() => handleStatusUpdate(inquiry._id, 'completed')}
                                        className={`flex-1 lg:flex-none py-2.5 px-4 rounded-xl text-xs font-black transition-all disabled:opacity-40 ${
                                            inquiry.status === 'completed'
                                                ? 'bg-green-50 text-green-700 border border-green-100'
                                                : 'hover:bg-gray-100 text-gray-600'
                                        }`}
                                    >
                                        진행완료
                                    </button>
                                </div>
                            </div>
                        </motion.div>
                    );
                })}

                {filteredInquiries.length === 0 && (
                    <div className="bg-white border border-gray-100 rounded-[32px] p-16 text-center">
                        <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-4 text-gray-400">
                            <MessageSquare className="w-8 h-8" />
                        </div>
                        <h3 className="text-lg font-bold text-gray-900 mb-1">조건에 맞는 문의가 없습니다</h3>
                        <p className="text-sm text-gray-600">검색어 또는 상태 필터를 변경해 보세요.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminInquiryListView;
