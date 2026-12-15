'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { lookupPublicLogisticsQuote } from '@/app/actions/logistics';
import { REGION_LABELS, Region, TRIP_TYPE_LABELS, TripType } from '@/lib/logistics-pricing';
import { Search, Truck, CheckCircle2, FileSignature, Calendar, MessageSquare } from 'lucide-react';

interface PublicLogisticsQuote {
    quote_number: string;
    sign_token?: string;
    organization: string;
    name: string;
    phone: string;
    desired_schedule_date?: string;
    desired_return_date?: string;
    trip_type: TripType;
    origin_region: Region;
    dest_region: Region;
    total_pieces: number;
    artworks?: { title: string; quantity: number; width?: number; height?: number }[];
    estimated_quote?: {
        recommendedTruck?: string;
        totalWithVat?: number;
    };
    final_quote?: {
        recommendedTruck?: string;
        totalWithVat?: number;
        subtotal?: number;
        vat?: number;
    };
    dispatch?: {
        confirmed_date?: string;
        return_date?: string;
        vehicle_info?: string;
    };
    status: 'pending' | 'reviewing' | 'quoted' | 'confirmed' | 'in_transit' | 'completed' | 'cancelled';
    admin_reply?: string;
    replied_at?: string;
    contract?: {
        signed_at?: string;
        signer_name?: string;
    };
    createdAt: string;
}

const STEPS: { key: PublicLogisticsQuote['status']; label: string }[] = [
    { key: 'pending', label: '접수 완료' },
    { key: 'reviewing', label: '현장·일정 검토' },
    { key: 'quoted', label: '상세 견적 발송' },
    { key: 'confirmed', label: '일정 확정' },
    { key: 'in_transit', label: '운송·설치 진행' },
    { key: 'completed', label: '작업 완료' },
];

const STATUS_LABEL: Record<string, string> = {
    pending: '상담·견적 접수',
    reviewing: '담당자 검토 중',
    quoted: '상세 견적 안내 완료',
    confirmed: '배차·계약 확정',
    in_transit: '운송·설치 진행 중',
    completed: '운송·설치 완료',
    cancelled: '취소됨',
};

function LogisticsTrackContent() {
    const searchParams = useSearchParams();
    const [quoteNumber, setQuoteNumber] = useState(searchParams.get('quoteNumber') || '');
    const [phone, setPhone] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [quote, setQuote] = useState<PublicLogisticsQuote | null>(null);

    const handleSearch = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        const res = await lookupPublicLogisticsQuote(quoteNumber, phone);
        if (res.success && res.quote) {
            setQuote(res.quote as PublicLogisticsQuote);
        } else {
            setQuote(null);
            setError(res.error || '견적 내역을 찾을 수 없습니다.');
        }
        setLoading(false);
    };

    const activeStepIdx = quote ? STEPS.findIndex((s) => s.key === quote.status) : -1;
    const confirmedTotal = quote?.final_quote?.totalWithVat;
    const displayTotal = confirmedTotal ?? quote?.estimated_quote?.totalWithVat ?? 0;

    return (
        <main className="min-h-screen bg-[#F4F1EE] pt-10 sm:pt-14 pb-28 px-6">
            <div className="max-w-2xl mx-auto space-y-8">
                <div className="text-center space-y-3">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase block">
                        ART LOGISTICS TRACKING
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-serif text-charcoal">아트물류 견적 진행 조회</h1>
                    <p className="text-sm text-gray-600">
                        회원가입 없이도 <strong>견적번호</strong>와 <strong>신청자 연락처</strong>로 견적 답변·배차 일정·전자서명을 확인하실 수 있습니다.
                    </p>
                </div>

                <form
                    onSubmit={handleSearch}
                    className="bg-white rounded-[32px] p-6 sm:p-8 shadow-sm border border-gray-100 space-y-5"
                >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="track-quote-no" className="block text-xs font-bold text-gray-700 mb-1.5">
                                견적번호 *
                            </label>
                            <input
                                id="track-quote-no"
                                type="text"
                                required
                                value={quoteNumber}
                                onChange={(e) => setQuoteNumber(e.target.value)}
                                placeholder="예: AF-LOG-20261213-XXXX"
                                className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-mono focus:outline-none focus:border-black"
                            />
                        </div>
                        <div>
                            <label htmlFor="track-quote-phone" className="block text-xs font-bold text-gray-700 mb-1.5">
                                신청자 연락처 *
                            </label>
                            <input
                                id="track-quote-phone"
                                type="tel"
                                required
                                value={phone}
                                onChange={(e) => setPhone(e.target.value)}
                                placeholder="010-0000-0000"
                                className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-black"
                            />
                        </div>
                    </div>

                    {error && (
                        <div role="alert" className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs sm:text-sm text-red-700 font-medium">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
                    >
                        <Search className="w-4 h-4" />
                        {loading ? '조회 중...' : '물류 견적 조회하기'}
                    </button>

                    <div className="flex flex-wrap justify-between items-center gap-2 pt-2 text-xs text-gray-500">
                        <Link href="/logistics" className="hover:text-black underline">
                            새 아트물류 상담 · 견적 신청
                        </Link>
                        <Link href="/orders/track" className="hover:text-black underline">
                            작품 주문 조회 바로가기
                        </Link>
                    </div>
                </form>

                {quote && (
                    <div className="bg-white rounded-[32px] p-6 sm:p-8 shadow-sm border border-gray-100 space-y-6">
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-5">
                            <div>
                                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                                    <span className="font-mono text-xs font-bold text-gray-600">{quote.quote_number}</span>
                                    <span
                                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                            quote.status === 'cancelled'
                                                ? 'bg-gray-100 text-gray-600'
                                                : quote.status === 'completed' || quote.status === 'confirmed'
                                                ? 'bg-emerald-100 text-emerald-800'
                                                : 'bg-amber-100 text-amber-800'
                                        }`}
                                    >
                                        {STATUS_LABEL[quote.status] || quote.status}
                                    </span>
                                </div>
                                <h2 className="text-lg font-bold text-charcoal">
                                    {quote.organization} ({quote.name}님)
                                </h2>
                                <p className="text-xs text-gray-500 mt-0.5">
                                    접수일: {new Date(quote.createdAt).toLocaleString('ko-KR')} · 연락처: {quote.phone}
                                </p>
                            </div>
                            {displayTotal > 0 && (
                                <div className="text-right">
                                    <span className="text-xs font-bold text-gray-500 block">
                                        {confirmedTotal !== undefined ? '상세 안내 금액 (VAT 포함)' : '예상 견적 (VAT 포함)'}
                                    </span>
                                    <span className="text-2xl font-serif font-bold text-charcoal">
                                        ₩ {displayTotal.toLocaleString()}
                                    </span>
                                </div>
                            )}
                        </div>

                        {/* 진행 단계 타임라인 */}
                        {quote.status !== 'cancelled' && (
                            <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                                {STEPS.map((st, idx) => {
                                    const done = activeStepIdx >= idx;
                                    return (
                                        <div
                                            key={st.key}
                                            className={`p-2.5 rounded-xl text-center border text-[11px] font-bold transition-colors ${
                                                done
                                                    ? 'bg-charcoal text-white border-charcoal'
                                                    : 'bg-gray-50 text-gray-400 border-gray-100'
                                            }`}
                                        >
                                            <CheckCircle2
                                                className={`w-4 h-4 mx-auto mb-1 ${done ? 'text-accent' : 'text-gray-300'}`}
                                            />
                                            {st.label}
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* 운송 요약 */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                            <div className="p-4 rounded-2xl bg-gray-50 space-y-1">
                                <span className="font-bold text-gray-500 inline-flex items-center gap-1">
                                    <Truck className="w-3.5 h-3.5" /> 운송 구간 및 차량
                                </span>
                                <p className="font-bold text-sm text-charcoal">
                                    {REGION_LABELS[quote.origin_region]} → {REGION_LABELS[quote.dest_region]} ({TRIP_TYPE_LABELS[quote.trip_type]})
                                </p>
                                <p className="text-gray-600">
                                    총 {quote.total_pieces}점 · {quote.dispatch?.vehicle_info || quote.final_quote?.recommendedTruck || quote.estimated_quote?.recommendedTruck || '1톤 미술품 전용 탑차'}
                                </p>
                            </div>
                            <div className="p-4 rounded-2xl bg-gray-50 space-y-1">
                                <span className="font-bold text-gray-500 inline-flex items-center gap-1">
                                    <Calendar className="w-3.5 h-3.5" /> 일정 정보
                                </span>
                                <p className="font-bold text-sm text-charcoal">
                                    반입: {quote.dispatch?.confirmed_date || quote.desired_schedule_date || '일정 협의 중'}
                                </p>
                                {(quote.dispatch?.return_date || quote.desired_return_date) && (
                                    <p className="text-gray-600">
                                        철수: {quote.dispatch?.return_date || quote.desired_return_date}
                                    </p>
                                )}
                            </div>
                        </div>

                        {/* 운송 대상 작품 목록 (세부 견적 접수 건) */}
                        {Array.isArray(quote.artworks) && quote.artworks.length > 0 && (
                            <div className="p-4 rounded-2xl bg-gray-50 border border-gray-100 space-y-2 text-xs">
                                <span className="font-bold text-gray-700 block">
                                    접수된 작품 명세 ({quote.artworks.length}개 품목 · 총 {quote.total_pieces}점)
                                </span>
                                <ul className="divide-y divide-gray-200/70">
                                    {quote.artworks.map((a, idx) => (
                                        <li key={idx} className="py-1.5 flex items-center justify-between gap-2">
                                            <span className="font-bold text-charcoal truncate">
                                                {idx + 1}. {a.title}
                                            </span>
                                            <span className="text-gray-600 shrink-0 font-mono">
                                                {a.quantity}점
                                                {a.width && a.height ? ` · ${a.width}×${a.height}cm` : ''}
                                            </span>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}

                        {/* 담당자 답변 */}
                        {quote.admin_reply && (
                            <div className="p-5 rounded-2xl bg-[#F4F1EE]/80 border border-[#C5A059]/30 space-y-2">
                                <div className="flex items-center justify-between text-xs">
                                    <span className="font-bold text-[#9e7c38] inline-flex items-center gap-1.5">
                                        <MessageSquare className="w-3.5 h-3.5" /> 담당자 답변
                                    </span>
                                    {quote.replied_at && (
                                        <span className="text-gray-500">
                                            {new Date(quote.replied_at).toLocaleString('ko-KR')}
                                        </span>
                                    )}
                                </div>
                                <p className="text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                                    {quote.admin_reply}
                                </p>
                            </div>
                        )}

                        {/* 전자계약서 서명 바로가기 (담당자 견적 확정 이후 또는 서명 완료 시에만 노출) */}
                        {quote.status !== 'cancelled' && (
                            <div className="pt-2 flex justify-end">
                                {quote.contract?.signed_at && quote.sign_token ? (
                                    <Link
                                        href={`/logistics/sign/${quote.sign_token}`}
                                        className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                                    >
                                        <FileSignature className="w-4 h-4" />
                                        서명 완료된 계약서 보기
                                    </Link>
                                ) : quote.sign_token &&
                                  (quote.status === 'quoted' || quote.status === 'confirmed') ? (
                                    <Link
                                        href={`/logistics/sign/${quote.sign_token}`}
                                        className="inline-flex items-center gap-2 px-6 py-3 rounded-full text-xs font-bold bg-black text-white hover:bg-accent hover:text-charcoal transition-colors"
                                    >
                                        <FileSignature className="w-4 h-4" />
                                        전자계약서 확인 및 서명하기
                                    </Link>
                                ) : (
                                    <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-semibold bg-gray-100 text-gray-600">
                                        담당자 검토 및 상세 견적 확정 후 전자계약 서명이 활성화됩니다.
                                    </span>
                                )}
                            </div>
                        )}
                    </div>
                )}
            </div>
        </main>
    );
}

export default function LogisticsTrackPage() {
    return (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-sm text-gray-500">불러오는 중...</div>}>
            <LogisticsTrackContent />
        </Suspense>
    );
}
