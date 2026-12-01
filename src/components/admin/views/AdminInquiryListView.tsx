"use client";

import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { MessageSquare, Calendar, Phone, Mail } from 'lucide-react';
import { getInquiries, updateInquiryStatus } from '@/app/actions/inquiry';

interface InquiryItem {
    _id: string;
    name: string;
    email: string;
    phone: string;
    organization?: string;
    type: 'purchase' | 'rental' | 'general';
    artwork_id?: { _id?: string; title?: string } | null;
    message?: string;
    status: 'pending' | 'contacted' | 'completed';
    createdAt: string;
}

const AdminInquiryListView = () => {
    const [inquiries, setInquiries] = useState<InquiryItem[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let active = true;
        const load = async () => {
            const res = await getInquiries();
            if (active && res.success) {
                setInquiries(res.inquiries);
            }
            if (active) setLoading(false);
        };
        load();
        return () => {
            active = false;
        };
    }, []);

    const handleStatusUpdate = async (id: string, status: 'pending' | 'contacted' | 'completed') => {
        const res = await updateInquiryStatus(id, status);
        if (res.success) {
            setInquiries((prev) => prev.map((inq) => (inq._id === id ? { ...inq, status } : inq)));
        }
    };

    const getStatusColor = (status: string) => {
        switch (status) {
            case 'completed': return 'bg-green-50 text-green-600';
            case 'contacted': return 'bg-blue-50 text-blue-600';
            default: return 'bg-orange-50 text-orange-600';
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
        if (type === 'purchase') return { label: '구매 문의', cls: 'bg-black text-white shadow-lg shadow-black/10' };
        if (type === 'rental') return { label: '대여 신청', cls: 'bg-amber-50 text-amber-700 border border-amber-100' };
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
        <div className="space-y-8">
            <div className="flex justify-between items-end">
                <div>
                    <h2 className="text-3xl font-bold tracking-tighter">B2B 문의 내역</h2>
                    <p className="text-gray-700 mt-1">작품 구매·대여 및 일반·물류 견적 문의 현황입니다.</p>
                </div>
                <div className="px-4 py-2 bg-black text-white text-xs font-black rounded-full uppercase tracking-widest">
                    Total {inquiries.length}
                </div>
            </div>

            <div className="grid grid-cols-1 gap-4">
                {inquiries.map((inquiry, i) => {
                    const typeBadge = getTypeBadge(inquiry.type);
                    const subjectLabel =
                        inquiry.artwork_id?.title ||
                        (inquiry.type === 'general' ? '일반 / 물류 / 작가 문의' : '삭제된 작품');

                    return (
                        <motion.div
                            initial={{ opacity: 0, y: 10 }}
                            animate={{ opacity: 1, y: 0 }}
                            transition={{ delay: Math.min(i * 0.04, 0.3) }}
                            key={inquiry._id}
                            className="bg-white border border-gray-100 rounded-3xl p-6 sm:p-8 hover:shadow-xl hover:shadow-black/5 transition-all group"
                        >
                            <div className="flex flex-col lg:flex-row gap-6 lg:gap-8">
                                <div className="flex-1 space-y-5">
                                    <div className="flex flex-wrap items-start justify-between gap-3">
                                        <div className="flex items-center gap-2.5">
                                            <span className={`px-3.5 py-1.5 rounded-full text-xs font-black ${getStatusColor(inquiry.status)}`}>
                                                {getStatusLabel(inquiry.status)}
                                            </span>
                                            <span className={`px-3.5 py-1.5 rounded-full text-xs font-black ${typeBadge.cls}`}>
                                                {typeBadge.label}
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2 text-xs font-bold text-gray-500">
                                            <Calendar className="w-3.5 h-3.5" />
                                            {new Date(inquiry.createdAt).toLocaleString('ko-KR')}
                                        </div>
                                    </div>

                                    <div className="space-y-4">
                                        <h3 className="text-2xl font-bold tracking-tight">
                                            {inquiry.organization && (
                                                <span className="text-gray-600 font-medium mr-2">[{inquiry.organization}]</span>
                                            )}
                                            {inquiry.name} <span className="text-gray-600 font-light text-xl">님</span>
                                        </h3>

                                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                            <div className="flex items-center gap-3 text-sm text-gray-700 bg-gray-50/70 p-3 rounded-xl border border-gray-100">
                                                <Phone className="w-4 h-4 text-gray-500 shrink-0" /> {inquiry.phone}
                                            </div>
                                            <div className="flex items-center gap-3 text-sm text-gray-700 bg-gray-50/70 p-3 rounded-xl border border-gray-100">
                                                <Mail className="w-4 h-4 text-gray-500 shrink-0" /> {inquiry.email}
                                            </div>
                                            <div className="flex items-center gap-3 text-sm text-black font-medium bg-gray-50/70 p-3 rounded-xl border border-gray-100">
                                                <MessageSquare className="w-4 h-4 text-gray-500 shrink-0" /> {subjectLabel}
                                            </div>
                                        </div>

                                        {inquiry.message && (
                                            <div className="bg-gray-50 p-5 rounded-2xl relative mt-4">
                                                <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap">
                                                    &ldquo;{inquiry.message}&rdquo;
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                <div className="flex lg:flex-col justify-end gap-2 border-t lg:border-t-0 lg:border-l border-gray-100 pt-5 lg:pt-0 lg:pl-8 min-w-[150px]">
                                    <button
                                        type="button"
                                        onClick={() => handleStatusUpdate(inquiry._id, 'pending')}
                                        className={`flex-1 lg:flex-none py-3 px-4 rounded-xl text-xs font-black transition-all ${
                                            inquiry.status === 'pending' ? 'bg-orange-50 text-orange-600' : 'hover:bg-gray-100 text-gray-600'
                                        }`}
                                    >
                                        대기중
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleStatusUpdate(inquiry._id, 'contacted')}
                                        className={`flex-1 lg:flex-none py-3 px-4 rounded-xl text-xs font-black transition-all ${
                                            inquiry.status === 'contacted' ? 'bg-blue-50 text-blue-600' : 'hover:bg-gray-100 text-gray-600'
                                        }`}
                                    >
                                        연락완료
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleStatusUpdate(inquiry._id, 'completed')}
                                        className={`flex-1 lg:flex-none py-3 px-4 rounded-xl text-xs font-black transition-all ${
                                            inquiry.status === 'completed'
                                                ? 'bg-green-50 text-green-600 border border-green-100'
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

                {inquiries.length === 0 && (
                    <div className="bg-white border border-gray-100 rounded-[32px] p-20 text-center">
                        <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-6 text-gray-400">
                            <MessageSquare className="w-10 h-10" />
                        </div>
                        <h3 className="text-xl font-bold text-gray-900 mb-2">접수된 문의가 없습니다</h3>
                        <p className="text-gray-600 font-light">고객님의 새로운 문의가 이곳에 표시됩니다.</p>
                    </div>
                )}
            </div>
        </div>
    );
};

export default AdminInquiryListView;
