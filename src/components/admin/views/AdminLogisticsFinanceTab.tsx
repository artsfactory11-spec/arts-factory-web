'use client';

import React, { useMemo, useState } from 'react';
import {
    Award,
    CheckCircle2,
    Clock,
    Download,
    TrendingUp,
    Wallet,
} from 'lucide-react';
import {
    CUSTOMER_SEGMENT_LABELS,
    CustomerSegment,
    LogisticsPricingConfig,
} from '@/lib/logistics-pricing';
import { countInclusiveCalendarMonths, getKstMonthKey } from '@/lib/kst';
import { useToast } from '@/components/common/UIProvider';
import {
    LOGISTICS_STATUS_META,
    SerializedLogisticsQuote,
} from './AdminLogisticsDetailPanel';

interface AdminLogisticsFinanceTabProps {
    quotes: SerializedLogisticsQuote[];
    pricingConfig: LogisticsPricingConfig;
    serverCumulative?: {
        activeMonthsCount: number;
        totalSupplySales: number;
        totalDirectCost: number;
        totalCorpNetProfit: number;
    } | null;
    onSelectQuote: (id: string) => void;
}

function toKstMonthKey(dateStr?: string): string {
    if (!dateStr) return '';
    if (/^\d{4}-\d{2}/.test(dateStr) && !dateStr.includes('T')) {
        return dateStr.slice(0, 7);
    }
    const dt = new Date(dateStr);
    if (Number.isNaN(dt.getTime())) return dateStr.slice(0, 7);
    const kst = new Date(dt.getTime() + 9 * 60 * 60 * 1000);
    return kst.toISOString().slice(0, 7);
}

const SEGMENTS: CustomerSegment[] = ['association', 'public_b2g', 'gallery_fair', 'rental_internal'];

export default function AdminLogisticsFinanceTab({
    quotes,
    pricingConfig,
    serverCumulative,
    onSelectQuote,
}: AdminLogisticsFinanceTabProps) {
    const toast = useToast();
    const [selectedMonth, setSelectedMonth] = useState(() => toKstMonthKey(new Date().toISOString()));
    const [settlementFilter, setSettlementFilter] = useState<'all' | 'unsettled' | 'settled'>('all');

    const monthlyFixedCost =
        (pricingConfig.monthlyInsuranceFee || 0) +
        (pricingConfig.monthlyMaintenanceReserve || 0) +
        (pricingConfig.monthlyItMarketingFee || 0) +
        (pricingConfig.monthlyAdminReserve || 0);

    const licenseTarget = pricingConfig.licenseCapitalTarget || 100_000_000;
    const initialCapital = pricingConfig.initialCapitalBalance || 0;

    // Active revenue quotes (confirmed, in_transit, completed)
    const activeRevenueQuotes = useMemo(
        () => quotes.filter((q) => ['confirmed', 'in_transit', 'completed'].includes(q.status)),
        [quotes]
    );

    // Cumulative corporate capital accumulation across all active months
    // 300건 상한을 초과하는 장기 누적 건은 서버 전체 집계(serverCumulative)를 우선 사용
    const cumulativeStats = useMemo(() => {
        if (serverCumulative && quotes.length >= 300) {
            const { activeMonthsCount, totalSupplySales, totalDirectCost, totalCorpNetProfit } = serverCumulative;
            const estimatedFixedTotal = activeMonthsCount * monthlyFixedCost;
            const accumulatedCapital = initialCapital + totalCorpNetProfit - estimatedFixedTotal;
            const progressPct = Math.min(100, Math.max(0, (accumulatedCapital / Math.max(1, licenseTarget)) * 100));
            return {
                activeMonthsCount,
                totalSupplySales,
                totalDirectCost,
                totalCorpNetProfit,
                estimatedFixedTotal,
                accumulatedCapital,
                progressPct,
                remainingToTarget: Math.max(0, licenseTarget - accumulatedCapital),
            };
        }

        const distinctMonths = new Set<string>();
        let earliestMonth = '';
        let totalCorpNetProfit = 0;
        let totalSupplySales = 0;
        let totalDirectCost = 0;

        for (const q of activeRevenueQuotes) {
            const monthKey = toKstMonthKey(q.dispatch?.confirmed_date || q.createdAt);
            if (/^\d{4}-\d{2}$/.test(monthKey)) {
                distinctMonths.add(monthKey);
                if (!earliestMonth || monthKey < earliestMonth) earliestMonth = monthKey;
            }

            const supply = q.final_quote?.subtotal ?? q.estimated_quote?.subtotal ?? 0;
            const direct = q.cost_settlement?.total_direct_cost ?? 0;
            totalSupplySales += supply;
            totalDirectCost += direct;
            totalCorpNetProfit += supply - direct;
        }

        const currentKstMonth = getKstMonthKey();
        const elapsedMonthsCount = earliestMonth
            ? countInclusiveCalendarMonths(earliestMonth, currentKstMonth)
            : 0;
        const activeMonthsCount = Math.max(distinctMonths.size, elapsedMonthsCount);
        const estimatedFixedTotal = activeMonthsCount * monthlyFixedCost;
        const accumulatedCapital = initialCapital + totalCorpNetProfit - estimatedFixedTotal;
        const progressPct = Math.min(100, Math.max(0, (accumulatedCapital / Math.max(1, licenseTarget)) * 100));

        return {
            activeMonthsCount,
            totalSupplySales,
            totalDirectCost,
            totalCorpNetProfit,
            estimatedFixedTotal,
            accumulatedCapital,
            progressPct,
            remainingToTarget: Math.max(0, licenseTarget - accumulatedCapital),
        };
    }, [activeRevenueQuotes, monthlyFixedCost, initialCapital, licenseTarget, serverCumulative, quotes.length]);

    // Monthly pipeline breakdown (2차 개정판 4~5쪽 표 1:1 구현)
    const monthlyQuotes = useMemo(() => {
        return activeRevenueQuotes.filter((q) => {
            const monthKey = toKstMonthKey(q.dispatch?.confirmed_date || q.createdAt);
            return monthKey === selectedMonth;
        });
    }, [activeRevenueQuotes, selectedMonth]);

    const pipelineRows = useMemo(() => {
        return SEGMENTS.map((seg) => {
            const list = monthlyQuotes.filter((q) => (q.customer_segment || 'association') === seg);
            const count = list.length;
            const sales = list.reduce(
                (acc, q) => acc + (q.final_quote?.subtotal ?? q.estimated_quote?.subtotal ?? 0),
                0
            );
            const directCost = list.reduce(
                (acc, q) => acc + (q.cost_settlement?.total_direct_cost ?? 0),
                0
            );
            const netProfit = sales - directCost;
            const avgTicket = count > 0 ? Math.round(sales / count) : 0;
            return { seg, label: CUSTOMER_SEGMENT_LABELS[seg], count, avgTicket, sales, directCost, netProfit };
        });
    }, [monthlyQuotes]);

    const monthlyTotals = useMemo(() => {
        const count = pipelineRows.reduce((a, r) => a + r.count, 0);
        const sales = pipelineRows.reduce((a, r) => a + r.sales, 0);
        const directCost = pipelineRows.reduce((a, r) => a + r.directCost, 0);
        const netProfit = sales - directCost;
        const netRetainedAfterFixed = netProfit - monthlyFixedCost;
        return { count, sales, directCost, netProfit, netRetainedAfterFixed };
    }, [pipelineRows, monthlyFixedCost]);

    const filteredSettlementList = useMemo(() => {
        return monthlyQuotes.filter((q) => {
            const isSettled = Boolean(q.cost_settlement?.settled);
            if (settlementFilter === 'settled') return isSettled;
            if (settlementFilter === 'unsettled') return !isSettled;
            return true;
        });
    }, [monthlyQuotes, settlementFilter]);

    const handleExportFinanceExcel = async () => {
        if (monthlyQuotes.length === 0) {
            toast.error(`${selectedMonth} 월 확정 물류 매출 내역이 없습니다.`);
            return;
        }
        try {
            const ExcelJS = (await import('exceljs')).default;
            const wb = new ExcelJS.Workbook();
            const ws = wb.addWorksheet(`${selectedMonth} 원가정산`);

            ws.columns = [
                { header: '견적번호', key: 'quote_number', width: 22 },
                { header: '파이프라인', key: 'segment', width: 22 },
                { header: '기관/작가명', key: 'organization', width: 22 },
                { header: '반입일', key: 'date', width: 14 },
                { header: '공급가액(VAT별도)', key: 'supply', width: 18 },
                { header: '인건비', key: 'labor', width: 14 },
                { header: '유류·통행료', key: 'fuel', width: 14 },
                { header: '숙박·식대', key: 'lodging', width: 14 },
                { header: '포장자재비', key: 'material', width: 14 },
                { header: '협력용차비', key: 'partner', width: 14 },
                { header: '기타실비', key: 'misc', width: 14 },
                { header: '직접실행원가합계', key: 'direct', width: 18 },
                { header: '법인귀속순수익', key: 'profit', width: 18 },
                { header: '실비정산여부', key: 'settled', width: 12 },
            ];

            monthlyQuotes.forEach((q) => {
                const supply = q.final_quote?.subtotal ?? q.estimated_quote?.subtotal ?? 0;
                const cs = q.cost_settlement;
                const direct = cs?.total_direct_cost ?? 0;
                ws.addRow({
                    quote_number: q.quote_number,
                    segment: CUSTOMER_SEGMENT_LABELS[q.customer_segment || 'association'],
                    organization: q.organization,
                    date: q.dispatch?.confirmed_date || q.createdAt.slice(0, 10),
                    supply,
                    labor: cs?.labor_cost ?? 0,
                    fuel: cs?.fuel_toll_cost ?? 0,
                    lodging: cs?.lodging_meal_cost ?? 0,
                    material: cs?.material_cost ?? 0,
                    partner: cs?.partner_vehicle_cost ?? 0,
                    misc: cs?.misc_cost ?? 0,
                    direct,
                    profit: supply - direct,
                    settled: cs?.settled ? '정산완료' : '미정산',
                });
            });

            const buf = await wb.xlsx.writeBuffer();
            const blob = new Blob([buf], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `artsfactory-logistics-finance-${selectedMonth}.xlsx`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
            URL.revokeObjectURL(url);
            toast.success(`${selectedMonth} 원가·정산 엑셀 파일을 다운로드했습니다.`);
        } catch (err) {
            console.error(err);
            toast.error('엑셀 다운로드 중 오류가 발생했습니다.');
        }
    };

    return (
        <div className="space-y-6">
            {/* 1. 화물운송사업 면허(자본금 1억 원) 적립 진행률 대시보드 */}
            <div className="bg-[#121212] text-white p-6 sm:p-8 rounded-3xl shadow-lg space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-4">
                    <div>
                        <span className="text-xs font-bold uppercase tracking-[0.2em] text-[#C5A059] flex items-center gap-1.5">
                            <Award className="w-4 h-4" />
                            화물운송사업 면허(영업용 번호판) 자본금 적립 로드맵
                        </span>
                        <h3 className="text-2xl font-black mt-1">
                            법인 100% 순수익 귀속 · 자본금 {(licenseTarget / 100000000).toFixed(1)}억 원 적립 현황
                        </h3>
                        <p className="text-xs text-gray-300 mt-1">
                            직접 실행원가(인건비·출장·자재·용차) 즉시 정산 후 잔여 영업 순수익 전액을 법인 계좌에 귀속·적립합니다.
                        </p>
                    </div>
                    <div className="text-right">
                        <span className="text-xs text-gray-400 block">현재 누적 실질 적립액 (기초잔고 포함)</span>
                        <span className="text-3xl font-mono font-black text-[#C5A059]">
                            ₩{cumulativeStats.accumulatedCapital.toLocaleString()}
                        </span>
                        <span className="text-xs text-gray-300 block mt-0.5">
                            목표 달성률 <strong>{cumulativeStats.progressPct.toFixed(1)}%</strong> · 잔여 ₩
                            {cumulativeStats.remainingToTarget.toLocaleString()}
                        </span>
                    </div>
                </div>

                <div className="w-full h-3.5 rounded-full bg-white/10 overflow-hidden">
                    <div
                        className="h-full bg-gradient-to-r from-[#C5A059] to-amber-300 transition-all duration-500"
                        style={{ width: `${cumulativeStats.progressPct}%` }}
                    />
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-2 text-xs">
                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-gray-400 block">누적 확정 매출 (공급가)</span>
                        <span className="text-base font-mono font-bold text-white">
                            ₩{cumulativeStats.totalSupplySales.toLocaleString()}
                        </span>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-gray-400 block">누적 직접 실행원가</span>
                        <span className="text-base font-mono font-bold text-amber-300">
                            -₩{cumulativeStats.totalDirectCost.toLocaleString()}
                        </span>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-gray-400 block">누적 고정 유지비 ({cumulativeStats.activeMonthsCount}개월)</span>
                        <span className="text-base font-mono font-bold text-gray-300">
                            -₩{cumulativeStats.estimatedFixedTotal.toLocaleString()}
                        </span>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-white/5 border border-white/10">
                        <span className="text-gray-400 block">월 설정 고정 유지비</span>
                        <span className="text-base font-mono font-bold text-white">
                            ₩{monthlyFixedCost.toLocaleString()}/월
                        </span>
                    </div>
                </div>
            </div>

            {/* 2. 월별 4대 수익 파이프라인 손익 표 */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4">
                    <div>
                        <h4 className="text-base font-black text-black flex items-center gap-2">
                            <TrendingUp className="w-5 h-5 text-[#C5A059]" />
                            월간 수익 파이프라인 · 실비 원가 정산표
                        </h4>
                        <p className="text-xs text-gray-600 mt-0.5">
                            배차 확정 · 운송 중 · 작업 완료 건의 공급가액(VAT 별도) 기준 손익입니다.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <input
                            type="month"
                            value={selectedMonth}
                            onChange={(e) => setSelectedMonth(e.target.value)}
                            aria-label="정산 조회 월"
                            className="px-3.5 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-bold"
                        />
                        <button
                            type="button"
                            onClick={handleExportFinanceExcel}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F4F1EE] hover:bg-[#e5dfd8] text-xs font-bold text-black"
                        >
                            <Download className="w-4 h-4 text-[#C5A059]" />
                            월 정산 엑셀
                        </button>
                    </div>
                </div>

                {/* 모바일 카드 뷰 */}
                <div className="md:hidden space-y-2.5">
                    {pipelineRows.map((row) => (
                        <div key={`m-${row.seg}`} className="p-4 rounded-2xl border border-gray-200 bg-white space-y-2 text-xs">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="font-bold text-sm text-black">{row.label}</span>
                                <span className="font-mono font-bold text-gray-600 tabular-nums">{row.count}건 · 평균 ₩{row.avgTicket.toLocaleString()}</span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 tabular-nums">
                                <span className="text-gray-600">매출 <strong className="font-mono text-black">₩{row.sales.toLocaleString()}</strong></span>
                                <span className="text-amber-800">원가 <strong className="font-mono">₩{row.directCost.toLocaleString()}</strong></span>
                                <span className="text-emerald-700 font-black">순수익 <strong className="font-mono">₩{row.netProfit.toLocaleString()}</strong></span>
                            </div>
                        </div>
                    ))}
                    <div className="p-4 rounded-2xl border-2 border-gray-200 bg-gray-50 space-y-2 text-xs font-black">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-black">합계 ({selectedMonth})</span>
                            <span className="font-mono tabular-nums">{monthlyTotals.count}건</span>
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 tabular-nums">
                            <span className="text-black">매출 <strong className="font-mono">₩{monthlyTotals.sales.toLocaleString()}</strong></span>
                            <span className="text-amber-800">원가 <strong className="font-mono">₩{monthlyTotals.directCost.toLocaleString()}</strong></span>
                            <span className="text-emerald-700">순수익 <strong className="font-mono">₩{monthlyTotals.netProfit.toLocaleString()}</strong></span>
                        </div>
                    </div>
                </div>

                <div className="hidden md:block overflow-x-auto border border-gray-200 rounded-2xl">
                    <table className="w-full text-xs sm:text-sm text-left">
                        <thead className="bg-gray-50 border-b border-gray-200 text-xs text-gray-600 font-bold">
                            <tr>
                                <th className="p-3.5">수익 파이프라인</th>
                                <th className="p-3.5 text-center">월 건수</th>
                                <th className="p-3.5 text-right">평균 객단가</th>
                                <th className="p-3.5 text-right">월 매출액(공급가)</th>
                                <th className="p-3.5 text-right">직접 실행원가</th>
                                <th className="p-3.5 text-right">법인 귀속 순수익</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {pipelineRows.map((row) => (
                                <tr key={row.seg} className="hover:bg-gray-50/70">
                                    <td className="p-3.5 font-bold text-black">{row.label}</td>
                                    <td className="p-3.5 text-center font-mono">{row.count}건</td>
                                    <td className="p-3.5 text-right font-mono text-gray-700">
                                        ₩{row.avgTicket.toLocaleString()}
                                    </td>
                                    <td className="p-3.5 text-right font-mono font-bold text-black">
                                        ₩{row.sales.toLocaleString()}
                                    </td>
                                    <td className="p-3.5 text-right font-mono text-amber-800">
                                        ₩{row.directCost.toLocaleString()}
                                    </td>
                                    <td className="p-3.5 text-right font-mono font-black text-emerald-700">
                                        ₩{row.netProfit.toLocaleString()}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                        <tfoot className="bg-gray-50 border-t-2 border-gray-200 font-black">
                            <tr>
                                <td className="p-3.5 text-black">합계 ({selectedMonth})</td>
                                <td className="p-3.5 text-center font-mono">{monthlyTotals.count}건</td>
                                <td className="p-3.5 text-right">-</td>
                                <td className="p-3.5 text-right font-mono text-black">
                                    ₩{monthlyTotals.sales.toLocaleString()}
                                </td>
                                <td className="p-3.5 text-right font-mono text-amber-800">
                                    ₩{monthlyTotals.directCost.toLocaleString()}
                                </td>
                                <td className="p-3.5 text-right font-mono text-emerald-700">
                                    ₩{monthlyTotals.netProfit.toLocaleString()}
                                </td>
                            </tr>
                        </tfoot>
                    </table>
                </div>

                {/* 월간 실질 적립액 박스 */}
                <div className="p-5 rounded-2xl bg-[#F4F1EE] border border-[#C5A059]/30 flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1 text-xs">
                        <p className="font-black text-black flex items-center gap-1.5">
                            <Wallet className="w-4 h-4 text-[#C5A059]" />
                            {selectedMonth} 월간 실질 자본 적립액 계산
                        </p>
                        <p className="text-gray-700">
                            법인 귀속 순수익 <strong>₩{monthlyTotals.netProfit.toLocaleString()}</strong> − 월 고정 유지비(보험·정비·IT·예비비){' '}
                            <strong>₩{monthlyFixedCost.toLocaleString()}</strong>
                        </p>
                    </div>
                    <div className="text-right">
                        <span
                            className={`text-2xl font-mono font-black ${
                                monthlyTotals.netRetainedAfterFixed >= 0 ? 'text-emerald-700' : 'text-red-600'
                            }`}
                        >
                            {monthlyTotals.netRetainedAfterFixed >= 0 ? '+' : ''}₩
                            {monthlyTotals.netRetainedAfterFixed.toLocaleString()}
                        </span>
                        <span className="block text-[11px] text-gray-600">
                            연환산 기준 약 ₩{(monthlyTotals.netRetainedAfterFixed * 12).toLocaleString()} / 년
                        </span>
                    </div>
                </div>
            </div>

            {/* 3. 건별 실비 정산 상태 목록 */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                    <h4 className="text-sm font-black text-black">
                        {selectedMonth} 확정 프로젝트 건별 실비 정산 현황 ({filteredSettlementList.length}건)
                    </h4>
                    <div className="flex gap-1.5">
                        {(
                            [
                                { id: 'all', label: '전체' },
                                { id: 'unsettled', label: '실비 미정산' },
                                { id: 'settled', label: '정산 완료' },
                            ] as const
                        ).map((f) => (
                            <button
                                key={f.id}
                                type="button"
                                onClick={() => setSettlementFilter(f.id)}
                                className={`px-3 py-1.5 rounded-xl text-xs font-bold border ${
                                    settlementFilter === f.id
                                        ? 'bg-black text-white border-black'
                                        : 'bg-white text-gray-700 border-gray-200'
                                }`}
                            >
                                {f.label}
                            </button>
                        ))}
                    </div>
                </div>

                {filteredSettlementList.length === 0 ? (
                    <p className="text-xs text-gray-500 text-center py-10">
                        해당 조건의 확정 물류 프로젝트가 없습니다.
                    </p>
                ) : (
                    <div className="space-y-2.5">
                        {filteredSettlementList.map((q) => {
                            const supply = q.final_quote?.subtotal ?? q.estimated_quote?.subtotal ?? 0;
                            const direct = q.cost_settlement?.total_direct_cost ?? 0;
                            const profit = supply - direct;
                            const isSettled = Boolean(q.cost_settlement?.settled);
                            return (
                                <button
                                    key={q._id}
                                    type="button"
                                    onClick={() => onSelectQuote(q._id)}
                                    className="w-full text-left p-4 rounded-2xl border border-gray-200 hover:border-black transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                                >
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="font-mono text-xs font-bold text-gray-600">
                                                {q.quote_number}
                                            </span>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                                    LOGISTICS_STATUS_META[q.status].badgeClass
                                                }`}
                                            >
                                                {LOGISTICS_STATUS_META[q.status].label}
                                            </span>
                                            {isSettled ? (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700">
                                                    <CheckCircle2 className="w-3 h-3" />
                                                    실비 정산 완료
                                                </span>
                                            ) : (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-50 text-amber-800">
                                                    <Clock className="w-3 h-3" />
                                                    실비 입력 필요
                                                </span>
                                            )}
                                        </div>
                                        <p className="text-sm font-bold text-black mt-1">
                                            {q.organization} ({CUSTOMER_SEGMENT_LABELS[q.customer_segment || 'association']})
                                        </p>
                                    </div>
                                    <div className="flex items-center gap-5 text-xs font-mono shrink-0">
                                        <div className="text-right">
                                            <span className="text-gray-500 block">공급가</span>
                                            <span className="font-bold text-black">₩{supply.toLocaleString()}</span>
                                        </div>
                                        <div className="text-right">
                                            <span className="text-gray-500 block">직접원가</span>
                                            <span className="font-bold text-amber-800">₩{direct.toLocaleString()}</span>
                                        </div>
                                        <div className="text-right">
                                            <span className="text-gray-500 block">법인순수익</span>
                                            <span className="font-black text-emerald-700">₩{profit.toLocaleString()}</span>
                                        </div>
                                    </div>
                                </button>
                            );
                        })}
                    </div>
                )}
            </div>
        </div>
    );
}
