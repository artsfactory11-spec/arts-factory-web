"use client";

import React, { useEffect, useMemo, useState } from 'react';
import { getPartnerSalesData } from '@/app/actions/user';
import {
    CreditCard,
    Clock,
    CheckCircle2,
    AlertCircle,
    Package,
    Calendar,
    Wallet,
    Loader2,
    Printer,
    Landmark,
} from 'lucide-react';

interface PartnerTransaction {
    id: string;
    orderNumber?: string;
    artworkTitle: string;
    type: 'purchase' | 'rental';
    buyer: string;
    amount: number;
    date: string;
    monthKey?: string;
    status: string;
}

interface SalesSummary {
    totalRevenue: number;
    activeRentals: number;
    totalSalesCount: number;
    pendingSettlement: number;
}

interface SettlementBankInfo {
    bankName?: string;
    accountNumber?: string;
    accountHolder?: string;
    taxType?: 'individual_33' | 'business_vat';
    businessNumber?: string;
}

const SalesStatusView = ({
    partnerId,
    onGoProfile,
}: {
    partnerId: string;
    onGoProfile?: () => void;
}) => {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [partnerName, setPartnerName] = useState('');
    const [settlementBank, setSettlementBank] = useState<SettlementBankInfo | null>(null);
    const [summary, setSummary] = useState<SalesSummary>({
        totalRevenue: 0,
        activeRentals: 0,
        totalSalesCount: 0,
        pendingSettlement: 0,
    });
    const [transactions, setTransactions] = useState<PartnerTransaction[]>([]);
    const [selectedMonth, setSelectedMonth] = useState<string>('all');

    useEffect(() => {
        let active = true;
        const loadSales = async () => {
            const res = await getPartnerSalesData(partnerId);
            if (!active) return;
            if (res.success && res.summary && res.transactions) {
                setSummary(res.summary);
                setTransactions(res.transactions);
                setPartnerName(res.partnerName || '');
                setSettlementBank(res.settlementBank || null);
            } else {
                setError(res.error || '매출 내역을 불러오지 못했습니다.');
            }
            setLoading(false);
        };
        loadSales();
        return () => {
            active = false;
        };
    }, [partnerId]);

    const availableMonths = useMemo(() => {
        const set = new Set<string>();
        transactions.forEach((tx) => {
            if (tx.monthKey) set.add(tx.monthKey);
        });
        return Array.from(set).sort((a, b) => (a > b ? -1 : 1));
    }, [transactions]);

    const filteredTransactions = useMemo(() => {
        if (selectedMonth === 'all') return transactions;
        return transactions.filter((tx) => tx.monthKey === selectedMonth);
    }, [transactions, selectedMonth]);

    const periodStats = useMemo(() => {
        const gross = filteredTransactions.reduce((sum, tx) => sum + tx.amount, 0);
        const purchaseGross = filteredTransactions
            .filter((tx) => tx.type === 'purchase')
            .reduce((sum, tx) => sum + tx.amount, 0);
        const rentalGross = filteredTransactions
            .filter((tx) => tx.type === 'rental')
            .reduce((sum, tx) => sum + tx.amount, 0);
        const periodPending = filteredTransactions
            .filter((tx) => !tx.status.startsWith('정산 확정') && tx.status !== '정산 완료')
            .reduce((sum, tx) => sum + tx.amount, 0);
        const isIndividual = settlementBank?.taxType !== 'business_vat';
        const estimatedWithholding = isIndividual ? Math.round(gross * 0.033) : 0;
        const estimatedAfterTax = gross - estimatedWithholding;
        return { gross, purchaseGross, rentalGross, periodPending, isIndividual, estimatedWithholding, estimatedAfterTax };
    }, [filteredTransactions, settlementBank]);

    const formatMonthLabel = (ym: string) => {
        const [y, m] = ym.split('-');
        return y && m ? `${y}년 ${Number(m)}월 내역` : `${ym} 내역`;
    };

    if (loading) {
        return (
            <div className="w-full h-64 flex flex-col items-center justify-center gap-4">
                <Loader2 className="w-8 h-8 animate-spin text-black" />
                <p className="text-gray-600 text-sm font-medium">실시간 정산 및 거래 내역을 조회하는 중...</p>
            </div>
        );
    }

    return (
        <div id="printable-settlement" className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {error && (
                <div className="p-4 rounded-2xl bg-red-50 text-red-700 border border-red-100 text-sm font-medium print:hidden">
                    {error}
                </div>
            )}

            {/* 인쇄용 정산 명세서 헤더 (화면에서는 숨김, 프린트/PDF 시 표시) */}
            <div className="hidden print:block border-b-2 border-black pb-4 mb-6">
                <h1 className="text-2xl font-serif font-bold">ARTS FACTORY 작가 정산 명세서 (참고용)</h1>
                <div className="mt-2 flex justify-between text-xs text-gray-700">
                    <span>작가명: {partnerName || '-'}</span>
                    <span>조회 기간: {selectedMonth === 'all' ? '전체 기간' : selectedMonth}</span>
                    <span>출력일: {new Date().toLocaleDateString('ko-KR')}</span>
                </div>
            </div>

            {/* 상단 월별 필터 + 인쇄/PDF 버튼 */}
            <div className="bg-white p-4 sm:p-5 rounded-2xl border border-gray-100 shadow-sm flex flex-wrap items-center justify-between gap-3 print:hidden">
                <div className="flex flex-wrap items-center gap-2">
                    <span className="text-xs font-bold text-gray-600">정산 기간:</span>
                    <select
                        aria-label="정산 월 선택"
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                        className="px-3.5 py-2 text-xs font-bold border border-gray-200 rounded-xl bg-white focus:outline-none focus:border-black"
                    >
                        <option value="all">전체 기간 ({transactions.length}건)</option>
                        {availableMonths.map((m) => (
                            <option key={m} value={m}>
                                {formatMonthLabel(m)}
                            </option>
                        ))}
                    </select>
                </div>
                <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-black text-white rounded-xl text-xs font-bold hover:bg-gray-800 transition-colors"
                >
                    <Printer className="w-3.5 h-3.5" /> 정산 명세서 인쇄 / PDF 저장
                </button>
            </div>

            {/* Summary Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 print:grid-cols-3 gap-6 print:gap-3">
                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <div className="w-10 h-10 bg-green-50 text-green-600 rounded-xl flex items-center justify-center">
                            <Wallet className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-green-700 bg-green-50 px-2.5 py-0.5 rounded-full">
                            {selectedMonth === 'all' ? '누적' : selectedMonth}
                        </span>
                    </div>
                    <p className="text-sm font-medium text-gray-600">총 판매 · 렌탈 매출</p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">
                        {periodStats.gross.toLocaleString()}원
                    </h3>
                    <p className="text-xs text-gray-500 mt-1.5">
                        판매 {periodStats.purchaseGross.toLocaleString()}원 · 렌탈 {periodStats.rentalGross.toLocaleString()}원
                    </p>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center">
                            <Package className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full">진행 중</span>
                    </div>
                    <p className="text-sm font-medium text-gray-600">현재 진행 중인 렌탈</p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">{summary.activeRentals}건</h3>
                    <p className="text-xs text-gray-500 mt-1.5">
                        {selectedMonth === 'all' ? '누적' : '선택 기간'} 정산 대기 {periodStats.periodPending.toLocaleString()}원
                    </p>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <div className="w-10 h-10 bg-amber-50 text-amber-700 rounded-xl flex items-center justify-center">
                            <Clock className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-amber-800 bg-amber-50 px-2.5 py-0.5 rounded-full">
                            {periodStats.isIndividual ? '원천징수 3.3% 참고' : '사업자 세금계산서'}
                        </span>
                    </div>
                    <p className="text-sm font-medium text-gray-600">
                        {periodStats.isIndividual ? '예상 정산 금액 (3.3% 차감 참고)' : '부가세·수수료 별도 정산'}
                    </p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">
                        {periodStats.isIndividual
                            ? `${periodStats.estimatedAfterTax.toLocaleString()}원`
                            : '계약 기준 적용'}
                    </h3>
                    <p className="text-xs text-gray-500 mt-1.5">
                        {periodStats.isIndividual
                            ? `원천징수 3.3% 참고 차감 -${periodStats.estimatedWithholding.toLocaleString()}원 (계약 수수료율 별도)`
                            : '최종 지급액은 개별 작가 계약 기준에 따릅니다'}
                    </p>
                </div>
            </div>

            {/* 등록된 정산 계좌 요약 */}
            <div className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gray-100 text-gray-700 flex items-center justify-center shrink-0">
                        <Landmark className="w-5 h-5" />
                    </div>
                    <div>
                        <p className="text-xs font-bold text-gray-500">등록된 정산 입금 계좌</p>
                        {settlementBank?.bankName && settlementBank?.accountNumber ? (
                            <p className="text-sm font-bold text-gray-900 mt-0.5">
                                {settlementBank.bankName} {settlementBank.accountNumber} (예금주: {settlementBank.accountHolder || partnerName})
                            </p>
                        ) : (
                            <div className="flex flex-wrap items-center gap-2 mt-0.5">
                                <p className="text-sm font-medium text-amber-700">
                                    아직 정산 계좌가 등록되지 않았습니다.
                                </p>
                                {onGoProfile && (
                                    <button
                                        type="button"
                                        onClick={onGoProfile}
                                        className="text-xs font-bold underline text-black hover:text-accent print:hidden"
                                    >
                                        계좌 등록하러 가기 →
                                    </button>
                                )}
                            </div>
                        )}
                    </div>
                </div>
                <span className="text-xs font-bold text-gray-500 shrink-0">
                    {settlementBank?.taxType === 'business_vat' ? '사업자 (세금계산서)' : '개인 작가 (원천징수 3.3%)'}
                </span>
            </div>

            {/* Transaction List */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="px-6 sm:px-8 py-6 border-b border-gray-100 flex items-center justify-between">
                    <h3 className="font-bold text-lg text-gray-900">
                        {selectedMonth === 'all' ? '전체 거래 내역' : `${selectedMonth} 거래 내역`}
                    </h3>
                    <span className="text-xs font-bold text-gray-600">총 {filteredTransactions.length}건</span>
                </div>

                {filteredTransactions.length === 0 ? (
                    <div className="py-20 text-center text-gray-600">
                        <Wallet className="w-12 h-12 mx-auto mb-3 opacity-20" />
                        <p className="font-medium text-base">해당 기간에 확정된 판매·렌탈 거래 내역이 없습니다.</p>
                        <p className="text-xs text-gray-500 mt-1">작품 주문의 입금이 확인되면 이곳에 자동으로 집계됩니다.</p>
                    </div>
                ) : (
                    <>
                        {/* 모바일 카드 뷰 */}
                        <div className="md:hidden print:hidden divide-y divide-gray-100">
                            {filteredTransactions.map((tx) => (
                                <div key={`m-${tx.id}`} className="p-4 space-y-2 text-xs">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-1.5 mb-1">
                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-bold ${
                                                    tx.type === 'purchase' ? 'bg-purple-50 text-purple-700' : 'bg-blue-50 text-blue-700'
                                                }`}>
                                                    {tx.type === 'purchase' ? <CreditCard className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                                    {tx.type === 'purchase' ? '판매' : '렌탈'}
                                                </span>
                                                <span className="text-gray-500">{tx.date}</span>
                                            </div>
                                            <p className="font-bold text-sm text-gray-900">{tx.artworkTitle}</p>
                                            <p className="text-gray-600 mt-0.5">
                                                {tx.buyer}
                                                {tx.orderNumber && <span className="ml-1.5 font-mono text-gray-500">({tx.orderNumber})</span>}
                                            </p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="font-black text-sm text-gray-900 tabular-nums">{tx.amount.toLocaleString()}원</p>
                                            <span className={`inline-flex items-center gap-1 text-[11px] font-bold mt-1 ${
                                                tx.status.startsWith('정산 확정') || tx.status === '정산 완료' ? 'text-green-700' : 'text-orange-700'
                                            }`}>
                                                {tx.status.startsWith('정산 확정') || tx.status === '정산 완료' ? (
                                                    <CheckCircle2 className="w-3 h-3 shrink-0" />
                                                ) : (
                                                    <Clock className="w-3 h-3 shrink-0" />
                                                )}
                                                {tx.status}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="hidden md:block print:block overflow-x-auto print:overflow-visible">
                            <table className="w-full text-left">
                            <thead>
                                <tr className="bg-gray-50/50 border-b border-gray-100">
                                    <th className="px-6 sm:px-8 print:px-3 py-4 print:py-2 text-xs font-bold text-gray-600 uppercase tracking-wider">구분</th>
                                    <th className="px-6 sm:px-8 print:px-3 py-4 print:py-2 text-xs font-bold text-gray-600 uppercase tracking-wider">작품명 / 고객</th>
                                    <th className="px-6 sm:px-8 print:px-3 py-4 print:py-2 text-xs font-bold text-gray-600 uppercase tracking-wider">거래 금액</th>
                                    <th className="px-6 sm:px-8 print:px-3 py-4 print:py-2 text-xs font-bold text-gray-600 uppercase tracking-wider">상태</th>
                                    <th className="px-6 sm:px-8 print:px-3 py-4 print:py-2 text-xs font-bold text-gray-600 uppercase tracking-wider">거래 일시</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {filteredTransactions.map((tx) => (
                                    <tr key={tx.id} className="hover:bg-gray-50/50 transition-colors">
                                        <td className="px-6 sm:px-8 print:px-3 py-5 print:py-2.5">
                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
                                                tx.type === 'purchase' ? 'bg-purple-50 text-purple-700' : 'bg-blue-50 text-blue-700'
                                            }`}>
                                                {tx.type === 'purchase' ? <CreditCard className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                                {tx.type === 'purchase' ? '판매' : '렌탈'}
                                            </span>
                                        </td>
                                        <td className="px-6 sm:px-8 print:px-3 py-5 print:py-2.5">
                                            <div>
                                                <p className="font-bold text-gray-900">{tx.artworkTitle}</p>
                                                <p className="text-xs text-gray-600 mt-1">
                                                    {tx.buyer}
                                                    {tx.orderNumber && (
                                                        <span className="ml-2 font-mono text-gray-500">({tx.orderNumber})</span>
                                                    )}
                                                </p>
                                            </div>
                                        </td>
                                        <td className="px-6 sm:px-8 print:px-3 py-5 print:py-2.5">
                                            <p className="font-bold text-gray-900">{tx.amount.toLocaleString()}원</p>
                                        </td>
                                        <td className="px-6 sm:px-8 print:px-3 py-5 print:py-2.5">
                                            <div className="flex items-center gap-2">
                                                {tx.status.startsWith('정산 확정') || tx.status === '정산 완료' ? (
                                                    <CheckCircle2 className="w-4 h-4 text-green-600 shrink-0" />
                                                ) : (
                                                    <Clock className="w-4 h-4 text-orange-500 shrink-0" />
                                                )}
                                                <span className={`text-xs sm:text-sm font-medium ${
                                                    tx.status.startsWith('정산 확정') || tx.status === '정산 완료' ? 'text-green-700' : 'text-orange-700'
                                                }`}>
                                                    {tx.status}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 sm:px-8 print:px-3 py-5 print:py-2.5">
                                            <div className="flex items-center gap-2 text-xs text-gray-600 whitespace-nowrap">
                                                <Calendar className="w-3.5 h-3.5" />
                                                {tx.date}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                        </div>
                    </>
                )}
            </div>

            {/* Info Box */}
            <div className="bg-[#fafafa] p-6 sm:p-8 rounded-3xl border border-gray-100 flex items-start gap-4">
                <AlertCircle className="w-6 h-6 text-gray-600 mt-0.5 shrink-0" />
                <div>
                    <h4 className="font-bold text-gray-900 mb-2">정산 기준 안내</h4>
                    <p className="text-xs sm:text-sm text-gray-700 leading-relaxed">
                        • 모든 정산은 작품 판매/렌탈이 확정된 후 익월 10일에 등록하신 계좌로 일괄 처리됩니다.<br />
                        • 상단 3.3% 원천징수 계산액은 참고용이며, 최종 정산 지급액은 작가님과 체결된 개별 위탁·렌탈 계약 수수료율에 따라 산정됩니다.<br />
                        • 정산 상세 문의: 아트팩토리 파트너십 담당자 (062-224-0801)
                    </p>
                </div>
            </div>
        </div>
    );
};

export default SalesStatusView;
