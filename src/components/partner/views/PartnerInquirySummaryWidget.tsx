"use client";

import React, { useEffect, useState } from 'react';
import { getPartnerInquirySummary } from '@/app/actions/inquiry';
import { MessageSquare, ShieldCheck } from 'lucide-react';

interface SafePartnerInquiry {
    id: string;
    type: 'purchase' | 'rental' | 'general';
    status: 'pending' | 'contacted' | 'completed';
    artworkTitle: string;
    createdAt: string;
}

const TYPE_LABEL: Record<SafePartnerInquiry['type'], string> = {
    purchase: '구매 문의',
    rental: '렌탈 문의',
    general: '협업·일반 문의',
};

const STATUS_META: Record<SafePartnerInquiry['status'], { label: string; cls: string }> = {
    pending: { label: '접수 대기', cls: 'bg-amber-50 text-amber-800' },
    contacted: { label: '큐레이터 상담 중', cls: 'bg-blue-50 text-blue-700' },
    completed: { label: '상담 완료', cls: 'bg-emerald-50 text-emerald-700' },
};

export default function PartnerInquirySummaryWidget({ partnerId }: { partnerId: string }) {
    const [items, setItems] = useState<SafePartnerInquiry[]>([]);
    const [totalCount, setTotalCount] = useState<number>(0);
    const [error, setError] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const [expanded, setExpanded] = useState(false);

    useEffect(() => {
        let active = true;
        getPartnerInquirySummary(partnerId).then((res) => {
            if (!active) return;
            if (res.success) {
                setItems(res.inquiries);
                setTotalCount(res.totalCount ?? res.inquiries.length);
            } else {
                setError(res.error || '문의 현황을 불러오지 못했습니다.');
            }
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [partnerId]);

    return (
        <div className="bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-8 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div>
                    <h3 className="font-bold text-lg text-gray-900 flex items-center gap-2">
                        <MessageSquare className="w-5 h-5 text-gray-700" />
                        내 작품 · 협업 문의 현황
                        <span className="text-xs font-black px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                            {totalCount}건{totalCount > items.length ? ` (최근 ${items.length}건 표시)` : ''}
                        </span>
                    </h3>
                    <p className="text-xs text-gray-500 mt-1 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5 text-gray-400 shrink-0" />
                        고객 연락처 및 개인정보는 비공개 처리되며, 아트팩토리 전담 큐레이터가 상담을 중개합니다.
                    </p>
                </div>
            </div>

            {loading ? (
                <p className="text-xs text-gray-500 py-6 text-center">문의 현황을 불러오는 중...</p>
            ) : error ? (
                <div className="py-6 px-4 text-center text-xs sm:text-sm text-red-700 bg-red-50 rounded-xl border border-red-100">
                    {error}
                </div>
            ) : items.length === 0 ? (
                <div className="py-8 text-center text-xs sm:text-sm text-gray-500 bg-gray-50 rounded-xl">
                    아직 접수된 작품·협업 문의가 없습니다.
                </div>
            ) : (
                <>
                    <div className="divide-y divide-gray-100">
                        {(expanded ? items : items.slice(0, 8)).map((inq) => {
                            const st = STATUS_META[inq.status] || STATUS_META.pending;
                            return (
                                <div key={inq.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span className="px-2.5 py-1 rounded-full bg-gray-100 text-gray-800 text-[11px] font-bold shrink-0">
                                            {TYPE_LABEL[inq.type] || inq.type}
                                        </span>
                                        <span className="text-sm font-bold text-gray-900 truncate">
                                            {inq.artworkTitle}
                                        </span>
                                    </div>
                                    <div className="flex items-center gap-3 text-xs">
                                        <span className={`px-2.5 py-0.5 rounded-full font-bold ${st.cls}`}>
                                            {st.label}
                                        </span>
                                        <span className="text-gray-500">
                                            {new Date(inq.createdAt).toLocaleDateString('ko-KR')}
                                        </span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    {items.length > 8 && (
                        <div className="pt-2 text-center">
                            <button
                                type="button"
                                onClick={() => setExpanded((v) => !v)}
                                className="text-xs font-bold text-gray-600 hover:text-black underline"
                            >
                                {expanded ? '접기' : `전체 ${items.length}건 모두 보기`}
                            </button>
                        </div>
                    )}
                </>
            )}
        </div>
    );
}
