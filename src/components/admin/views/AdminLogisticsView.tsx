'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
    AlertTriangle,
    Calendar,
    Download,
    RefreshCw,
    Ruler,
    Search,
    Sliders,
    TrendingUp,
    Truck,
    Clock,
    CheckCircle2,
    FileSpreadsheet,
    Wallet,
} from 'lucide-react';
import {
    ApprovedLogisticsPartnerItem,
    getAdminLogisticsQuotes,
    getApprovedLogisticsPartners,
    getLogisticsPricingConfig,
} from '@/app/actions/logistics';
import {
    CUSTOMER_SEGMENT_LABELS,
    CustomerSegment,
    DEFAULT_LOGISTICS_CONFIG,
    INTAKE_TYPE_LABELS,
    LogisticsPricingConfig,
    PartnerVehicleItem,
    REGION_LABELS,
    TRIP_TYPE_LABELS,
} from '@/lib/logistics-pricing';
import type { LogisticsQuoteStatus } from '@/models/LogisticsQuote';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import { getKstMonthKey } from '@/lib/kst';
import AdminLogisticsDetailPanel, {
    LOGISTICS_STATUS_META,
    SerializedLogisticsQuote,
} from './AdminLogisticsDetailPanel';
import AdminLogisticsConfigTab from './AdminLogisticsConfigTab';
import AdminLogisticsCalendarTab from './AdminLogisticsCalendarTab';
import AdminLogisticsSurveyTab from './AdminLogisticsSurveyTab';
import AdminLogisticsFinanceTab from './AdminLogisticsFinanceTab';

interface LogisticsSummary {
    pending: number;
    reviewing: number;
    confirmed: number;
    monthlyRevenue: number;
    total: number;
}

export default function AdminLogisticsView() {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();
    const [activeTab, setActiveTab] = useState<'quotes' | 'survey' | 'schedule' | 'finance' | 'config'>('quotes');
    const [surveyDirty, setSurveyDirty] = useState(false);

    const handleTabChange = async (nextTab: 'quotes' | 'survey' | 'schedule' | 'finance' | 'config', targetSurveyId?: string | null) => {
        if (activeTab === 'survey' && nextTab !== 'survey' && surveyDirty) {
            const ok = await confirm({
                title: '미저장 실사 내역이 있습니다',
                message: '저장하지 않은 입력 내용과 현장 사진이 사라질 수 있습니다. 다른 탭으로 이동할까요?',
                confirmText: '이동',
                cancelText: '취소',
                danger: true,
            });
            if (!ok) return;
            setSurveyDirty(false);
        }
        if (targetSurveyId !== undefined) setSurveyTargetId(targetSurveyId);
        setActiveTab(nextTab);
    };
    const [quotes, setQuotes] = useState<SerializedLogisticsQuote[]>([]);
    const [pricingConfig, setPricingConfig] = useState<LogisticsPricingConfig>({ ...DEFAULT_LOGISTICS_CONFIG });
    const [partnerVehicles, setPartnerVehicles] = useState<PartnerVehicleItem[]>([]);
    const [approvedLogisticsPartners, setApprovedLogisticsPartners] = useState<ApprovedLogisticsPartnerItem[]>([]);
    const [consultPhone, setConsultPhone] = useState<string>('');
    const [cumulativeFinance, setCumulativeFinance] = useState<{
        activeMonthsCount: number;
        totalSupplySales: number;
        totalDirectCost: number;
        totalCorpNetProfit: number;
    } | null>(null);
    const [summary, setSummary] = useState<LogisticsSummary>({
        pending: 0,
        reviewing: 0,
        confirmed: 0,
        monthlyRevenue: 0,
        total: 0,
    });
    const [legacyCount, setLegacyCount] = useState(0);
    const [loading, setLoading] = useState(true);
    const [selectedQuoteId, setSelectedQuoteId] = useState<string | null>(null);
    const [surveyTargetId, setSurveyTargetId] = useState<string | null>(null);

    const [searchQuery, setSearchQuery] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | LogisticsQuoteStatus>('all');
    const [segmentFilter, setSegmentFilter] = useState<'all' | CustomerSegment>('all');
    const [surveyOnly, setSurveyOnly] = useState(false);

    const loadQuotes = useCallback(async () => {
        setLoading(true);
        const [res, cfgRes, partnersRes] = await Promise.all([
            getAdminLogisticsQuotes(),
            getLogisticsPricingConfig(),
            getApprovedLogisticsPartners(),
        ]);
        if (res.success) {
            setQuotes(res.quotes || []);
            if (res.summary) setSummary(res.summary);
            if (res.cumulativeFinance) setCumulativeFinance(res.cumulativeFinance);
            setLegacyCount(res.legacyCount ?? 0);
        } else {
            toast.error(res.error || '물류 견적 목록을 불러오지 못했습니다.');
        }
        if (cfgRes.success && cfgRes.config) {
            setPricingConfig(cfgRes.config);
            setPartnerVehicles(cfgRes.partnerVehicles || []);
            setConsultPhone(cfgRes.consultPhone || '');
        }
        if (partnersRes.success) {
            setApprovedLogisticsPartners(partnersRes.partners || []);
        }
        setLoading(false);
    }, [toast]);

    useEffect(() => {
        let active = true;
        Promise.all([
            getAdminLogisticsQuotes(),
            getLogisticsPricingConfig(),
            getApprovedLogisticsPartners(),
        ]).then(([res, cfgRes, partnersRes]) => {
            if (!active) return;
            if (res.success) {
                setQuotes(res.quotes || []);
                if (res.summary) setSummary(res.summary);
                if (res.cumulativeFinance) setCumulativeFinance(res.cumulativeFinance);
                setLegacyCount(res.legacyCount ?? 0);
            } else {
                toast.error(res.error || '물류 견적 목록을 불러오지 못했습니다.');
            }
            if (cfgRes.success && cfgRes.config) {
                setPricingConfig(cfgRes.config);
                setPartnerVehicles(cfgRes.partnerVehicles || []);
                setConsultPhone(cfgRes.consultPhone || '');
            }
            if (partnersRes.success) {
                setApprovedLogisticsPartners(partnersRes.partners || []);
            }
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [toast]);

    const selectedQuote = useMemo(
        () => quotes.find((q) => q._id === selectedQuoteId) ?? null,
        [quotes, selectedQuoteId]
    );

    const filteredQuotes = useMemo(() => {
        const kw = searchQuery.trim().toLowerCase();
        return quotes.filter((q) => {
            if (statusFilter !== 'all' && q.status !== statusFilter) return false;
            if (segmentFilter !== 'all' && (q.customer_segment || 'association') !== segmentFilter) return false;
            if (surveyOnly && !q.requires_site_survey) return false;
            if (!kw) return true;
            return (
                q.quote_number.toLowerCase().includes(kw) ||
                q.organization.toLowerCase().includes(kw) ||
                q.name.toLowerCase().includes(kw) ||
                q.phone.toLowerCase().includes(kw) ||
                (q.email || '').toLowerCase().includes(kw) ||
                q.artworks.some((a) => a.title.toLowerCase().includes(kw))
            );
        });
    }, [quotes, searchQuery, statusFilter, segmentFilter, surveyOnly]);

    const scheduledQuotes = useMemo(() => {
        return quotes
            .filter((q) => ['quoted', 'confirmed', 'in_transit', 'completed'].includes(q.status))
            .map((q) => ({
                ...q,
                effectiveDate: q.dispatch?.confirmed_date || q.desired_schedule_date || '',
            }))
            .sort((a, b) => {
                if (!a.effectiveDate && !b.effectiveDate) return 0;
                if (!a.effectiveDate) return 1;
                if (!b.effectiveDate) return -1;
                return a.effectiveDate.localeCompare(b.effectiveDate);
            });
    }, [quotes]);

    const handleQuoteUpdated = (updated: SerializedLogisticsQuote) => {
        setQuotes((prev) => {
            const exists = prev.some((q) => q._id === updated._id);
            const nextList = exists ? prev.map((q) => (q._id === updated._id ? updated : q)) : [updated, ...prev];
            const currentKstMonth = getKstMonthKey();
            let pending = 0;
            let reviewing = 0;
            let confirmed = 0;
            let monthlyRevenue = 0;
            for (const q of nextList) {
                if (q.status === 'pending') pending += 1;
                if (q.status === 'reviewing' || q.status === 'quoted') reviewing += 1;
                if (q.status === 'confirmed' || q.status === 'in_transit') confirmed += 1;
                if (['confirmed', 'in_transit', 'completed'].includes(q.status)) {
                    const rawDate = q.dispatch?.confirmed_date;
                    const monthKey =
                        rawDate && /^\d{4}-\d{2}/.test(rawDate)
                            ? rawDate.slice(0, 7)
                            : getKstMonthKey(new Date(q.createdAt));
                    if (monthKey === currentKstMonth) {
                        monthlyRevenue += Number(q.final_quote?.subtotal ?? q.estimated_quote?.subtotal ?? 0);
                    }
                }
            }
            setSummary({ pending, reviewing, confirmed, monthlyRevenue, total: nextList.length });
            return nextList;
        });
        // 300건 이상 구간에서도 서버 전체 1억 누적 정산(cumulativeFinance)이 즉시 일치하도록 백그라운드 동기화
        getAdminLogisticsQuotes().then((res) => {
            if (res.success && res.cumulativeFinance) {
                setCumulativeFinance(res.cumulativeFinance);
            }
        });
        router.refresh();
    };

    const handleQuoteDeleted = (id: string) => {
        setSelectedQuoteId(null);
        setQuotes((prev) => prev.filter((q) => q._id !== id));
        loadQuotes();
        router.refresh();
    };

    const handleExportExcel = async () => {
        if (filteredQuotes.length === 0) {
            toast.error('내보낼 물류 견적 데이터가 없습니다.');
            return;
        }
        try {
            const ExcelJS = (await import('exceljs')).default;
            const wb = new ExcelJS.Workbook();
            const ws = wb.addWorksheet('아트물류 견적 내역');

            ws.columns = [
                { header: '견적번호', key: 'quote_number', width: 22 },
                { header: '진행상태', key: 'status', width: 14 },
                { header: '기관/기업명', key: 'organization', width: 22 },
                { header: '담당자', key: 'name', width: 12 },
                { header: '연락처', key: 'phone', width: 16 },
                { header: '이메일', key: 'email', width: 24 },
                { header: '운송구간', key: 'route', width: 28 },
                { header: '운송유형', key: 'trip_type', width: 14 },
                { header: '작품수량', key: 'total_pieces', width: 10 },
                { header: '현장실사', key: 'survey', width: 10 },
                { header: '예상견적(VAT포함)', key: 'estimated', width: 18 },
                { header: '확정견적(VAT포함)', key: 'final', width: 18 },
                { header: '전자서명', key: 'signed', width: 12 },
                { header: '확정반입일', key: 'dispatch_date', width: 14 },
                { header: '확정철수일', key: 'return_date', width: 14 },
                { header: '배정차량/팀', key: 'dispatch_info', width: 26 },
                { header: '접수일시', key: 'createdAt', width: 20 },
            ];

            filteredQuotes.forEach((q) => {
                ws.addRow({
                    quote_number: q.quote_number,
                    status: LOGISTICS_STATUS_META[q.status]?.label || q.status,
                    organization: q.organization,
                    name: q.name,
                    phone: q.phone,
                    email: q.email,
                    route: `${REGION_LABELS[q.origin_region]} → ${REGION_LABELS[q.dest_region]}`,
                    trip_type: TRIP_TYPE_LABELS[q.trip_type],
                    total_pieces: q.total_pieces,
                    survey: q.requires_site_survey ? '필요' : '일반',
                    estimated: q.estimated_quote.totalWithVat,
                    final: q.final_quote ? q.final_quote.totalWithVat : '',
                    signed: q.contract?.signed_at ? '서명완료' : '미서명',
                    dispatch_date: q.dispatch?.confirmed_date || q.desired_schedule_date || '',
                    return_date: q.dispatch?.return_date || q.desired_return_date || '',
                    dispatch_info: [q.dispatch?.vehicle_info, q.dispatch?.handler_team].filter(Boolean).join(' / '),
                    createdAt: new Date(q.createdAt).toLocaleString('ko-KR'),
                });
            });

            const buffer = await wb.xlsx.writeBuffer();
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const url = URL.createObjectURL(blob);
            const link = document.createElement('a');
            link.href = url;
            link.download = `artsfactory-logistics-${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            URL.revokeObjectURL(url);
            toast.success('아트물류 견적 내역 엑셀 파일을 다운로드했습니다.');
        } catch (err) {
            console.error(err);
            toast.error('엑셀 파일 생성 중 오류가 발생했습니다.');
        }
    };

    if (selectedQuote) {
        return (
            <AdminLogisticsDetailPanel
                key={selectedQuote._id}
                quote={selectedQuote}
                partnerVehicles={partnerVehicles}
                approvedLogisticsPartners={approvedLogisticsPartners}
                consultPhone={consultPhone}
                onBack={() => setSelectedQuoteId(null)}
                onOpenSurvey={(id) => {
                    setSelectedQuoteId(null);
                    setSurveyTargetId(id);
                    setActiveTab('survey');
                }}
                onQuoteUpdated={handleQuoteUpdated}
                onQuoteDeleted={handleQuoteDeleted}
            />
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in duration-500">
            {/* Header & Sub-Tabs */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6">
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <span className="text-xs font-black tracking-[0.25em] text-[#C5A059] uppercase block mb-1">
                            Art Logistics Operations
                        </span>
                        <h2 className="text-2xl sm:text-3xl font-black tracking-tight text-black">
                            아트물류 견적 · 배차 · 단가 관리
                        </h2>
                        <p className="text-xs sm:text-sm text-gray-600 mt-1">
                            실시간 물류 견적 접수를 확인하고, 확정 견적 산출·배차 확정·공식 답변 발송 및 단가표를 통합 관리합니다.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={loadQuotes}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-black hover:text-white text-gray-800 text-xs font-bold transition-colors"
                    >
                        <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
                        새로고침
                    </button>
                </div>

                <div role="tablist" aria-label="아트물류 관리 탭" className="flex flex-wrap gap-2 border-t border-gray-100 pt-5">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'quotes'}
                        onClick={() => handleTabChange('quotes')}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                            activeTab === 'quotes'
                                ? 'bg-black text-white shadow-sm'
                                : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                        }`}
                    >
                        <FileSpreadsheet className="w-4 h-4" />
                        견적·상담·배차 ({quotes.length})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'survey'}
                        onClick={() => handleTabChange('survey', null)}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                            activeTab === 'survey'
                                ? 'bg-[#C5A059] text-black shadow-sm'
                                : 'bg-amber-50 text-amber-900 hover:bg-amber-100'
                        }`}
                    >
                        <Ruler className="w-4 h-4" />
                        현장 실사 견적표
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'schedule'}
                        onClick={() => handleTabChange('schedule')}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                            activeTab === 'schedule'
                                ? 'bg-black text-white shadow-sm'
                                : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                        }`}
                    >
                        <Calendar className="w-4 h-4" />
                        배차 캘린더 ({scheduledQuotes.length})
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'finance'}
                        onClick={() => handleTabChange('finance')}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                            activeTab === 'finance'
                                ? 'bg-black text-white shadow-sm'
                                : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                        }`}
                    >
                        <Wallet className="w-4 h-4" />
                        원가정산 · 1억 적립
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'config'}
                        onClick={() => handleTabChange('config')}
                        className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition-all ${
                            activeTab === 'config'
                                ? 'bg-black text-white shadow-sm'
                                : 'bg-gray-50 text-gray-700 hover:bg-gray-100'
                        }`}
                    >
                        <Sliders className="w-4 h-4" />
                        단가표 · 고정비 · 협력용차
                    </button>
                </div>
            </div>

            {activeTab === 'config' ? (
                <AdminLogisticsConfigTab
                    onSaved={(cfg, pvs, nextPhone) => {
                        setPricingConfig(cfg);
                        setPartnerVehicles(pvs);
                        if (nextPhone !== undefined) setConsultPhone(nextPhone);
                    }}
                />
            ) : activeTab === 'survey' ? (
                <AdminLogisticsSurveyTab
                    key={surveyTargetId || 'new-survey'}
                    quotes={quotes}
                    initialQuoteId={surveyTargetId}
                    pricingConfig={pricingConfig}
                    partnerVehicles={partnerVehicles}
                    onSaved={(saved) => handleQuoteUpdated(saved)}
                    onOpenDetail={(id) => setSelectedQuoteId(id)}
                    onDirtyChange={setSurveyDirty}
                />
            ) : activeTab === 'finance' ? (
                <AdminLogisticsFinanceTab
                    quotes={quotes}
                    pricingConfig={pricingConfig}
                    serverCumulative={cumulativeFinance}
                    onSelectQuote={(id) => setSelectedQuoteId(id)}
                />
            ) : activeTab === 'schedule' ? (
                <AdminLogisticsCalendarTab
                    quotes={quotes}
                    consultPhone={consultPhone}
                    onSelectQuote={(id) => setSelectedQuoteId(id)}
                    onQuoteUpdated={handleQuoteUpdated}
                />
            ) : (
                <>
                    {/* KPI Summary Cards */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-gray-600">신규 접수 대기</span>
                                <Clock className="w-5 h-5 text-amber-500" />
                            </div>
                            <p className="text-3xl font-black text-black">{summary.pending}건</p>
                        </div>
                        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-gray-600">검토 · 견적 발송</span>
                                <Truck className="w-5 h-5 text-indigo-500" />
                            </div>
                            <p className="text-3xl font-black text-black">{summary.reviewing}건</p>
                        </div>
                        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-gray-600">배차 확정 · 운송 중</span>
                                <CheckCircle2 className="w-5 h-5 text-emerald-500" />
                            </div>
                            <p className="text-3xl font-black text-black">{summary.confirmed}건</p>
                        </div>
                        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
                            <div className="flex items-center justify-between mb-3">
                                <span className="text-xs font-bold text-gray-600">이번 달 확정 물류 매출 (공급가)</span>
                                <TrendingUp className="w-5 h-5 text-[#C5A059]" />
                            </div>
                            <p className="text-2xl font-black font-mono text-black">
                                ₩{summary.monthlyRevenue.toLocaleString()}
                            </p>
                        </div>
                    </div>

                    {legacyCount > 0 && (
                        <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex items-center gap-2.5">
                            <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />
                            <span>
                                기존 <strong>B2B 문의 내역</strong> 탭에 개편 이전 접수된 아트물류 문의{' '}
                                <strong>{legacyCount}건</strong>이 보관되어 있습니다. 신규 접수 건은 모두 이 화면에 자동 기록됩니다.
                            </span>
                        </div>
                    )}

                    {/* Filter & Export Toolbar */}
                    <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
                            <div className="relative flex-1 min-w-[220px] max-w-md">
                                <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="견적번호, 기관명, 담당자, 작품명 검색..."
                                    aria-label="물류 견적 검색"
                                    className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-black"
                                />
                            </div>

                            <select
                                value={statusFilter}
                                onChange={(e) => setStatusFilter(e.target.value as 'all' | LogisticsQuoteStatus)}
                                aria-label="진행 상태 필터"
                                className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm font-bold text-gray-800 bg-white focus:outline-none focus:ring-1 focus:ring-black"
                            >
                                <option value="all">전체 상태</option>
                                {Object.entries(LOGISTICS_STATUS_META).map(([key, meta]) => (
                                    <option key={key} value={key}>
                                        {meta.label}
                                    </option>
                                ))}
                            </select>

                            <select
                                value={segmentFilter}
                                onChange={(e) => setSegmentFilter(e.target.value as 'all' | CustomerSegment)}
                                aria-label="수익 파이프라인 필터"
                                className="px-3.5 py-2.5 rounded-xl border border-gray-200 text-xs sm:text-sm font-bold text-gray-800 bg-white focus:outline-none focus:ring-1 focus:ring-black"
                            >
                                <option value="all">전체 파이프라인</option>
                                {Object.entries(CUSTOMER_SEGMENT_LABELS).map(([key, label]) => (
                                    <option key={key} value={key}>
                                        {label}
                                    </option>
                                ))}
                            </select>

                            <button
                                type="button"
                                onClick={() => setSurveyOnly((v) => !v)}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-bold border transition-colors ${
                                    surveyOnly
                                        ? 'bg-amber-600 text-white border-amber-600'
                                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                <AlertTriangle className="w-3.5 h-3.5" />
                                현장실사 필요만
                            </button>
                        </div>

                        <button
                            type="button"
                            onClick={handleExportExcel}
                            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-[#F4F1EE] hover:bg-[#e5dfd8] text-[#121212] text-xs font-bold transition-colors"
                        >
                            <Download className="w-4 h-4 text-[#C5A059]" />
                            엑셀 다운로드
                        </button>
                    </div>

                    {/* Quotes Table */}
                    <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                        {loading ? (
                            <div className="p-16 text-center text-sm text-gray-500">
                                아트물류 견적 내역을 불러오는 중...
                            </div>
                        ) : filteredQuotes.length === 0 ? (
                            <div className="p-16 text-center space-y-2">
                                <Truck className="w-10 h-10 text-gray-300 mx-auto" />
                                <p className="text-sm font-bold text-gray-700">조회된 물류 견적 요청이 없습니다.</p>
                                <p className="text-xs text-gray-500">
                                    고객이 `/logistics` 페이지에서 견적 상담을 신청하면 이곳에 실시간으로 등록됩니다.
                                </p>
                            </div>
                        ) : (
                            <>
                                {/* 모바일 카드 뷰 */}
                                <div className="md:hidden divide-y divide-gray-100">
                                    {filteredQuotes.map((q) => {
                                        const meta = LOGISTICS_STATUS_META[q.status];
                                        const displayTotal = q.final_quote?.totalWithVat ?? q.estimated_quote.totalWithVat;
                                        return (
                                            <div
                                                key={`m-${q._id}`}
                                                onClick={() => setSelectedQuoteId(q._id)}
                                                className="p-4 space-y-2.5 active:bg-gray-50 cursor-pointer"
                                            >
                                                <div className="flex items-start justify-between gap-2">
                                                    <div className="min-w-0">
                                                        <div className="font-mono text-xs font-black text-black flex flex-wrap items-center gap-1.5">
                                                            <span>{q.quote_number}</span>
                                                            {q.intake_type && (
                                                                <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-sans text-[10px] font-bold">
                                                                    {INTAKE_TYPE_LABELS[q.intake_type]}
                                                                </span>
                                                            )}
                                                            {q.requires_site_survey && (
                                                                <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 font-sans text-[10px] font-black">
                                                                    실사
                                                                </span>
                                                            )}
                                                            {q.dispatch?.assigned_partner_id && (
                                                                <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-sans text-[10px] font-bold">
                                                                    파트너 배정
                                                                </span>
                                                            )}
                                                        </div>
                                                        <p className="font-bold text-sm text-black mt-0.5 truncate">{q.organization}</p>
                                                        <p className="text-xs text-gray-600">
                                                            {q.name} · {q.phone} · {new Date(q.createdAt).toLocaleDateString('ko-KR')}
                                                        </p>
                                                    </div>
                                                    <div className="text-right shrink-0">
                                                        <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}>
                                                            {meta.label}
                                                        </span>
                                                        {q.contract?.signed_at && (
                                                            <span className="block text-[10px] text-emerald-700 font-black mt-1">
                                                                전자서명 완료
                                                            </span>
                                                        )}
                                                    </div>
                                                </div>
                                                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-700">
                                                    <span>
                                                        {REGION_LABELS[q.origin_region]} → {REGION_LABELS[q.dest_region]} · {TRIP_TYPE_LABELS[q.trip_type]} · {q.total_pieces}점
                                                    </span>
                                                    <span className="font-mono font-black text-black tabular-nums">
                                                        ₩{displayTotal.toLocaleString()}
                                                    </span>
                                                </div>
                                                <div className="flex items-center justify-end gap-1.5 pt-1">
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setSurveyTargetId(q._id);
                                                            setActiveTab('survey');
                                                        }}
                                                        className="px-3 py-2 rounded-xl bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white text-xs font-bold transition-colors"
                                                    >
                                                        실사
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setSelectedQuoteId(q._id);
                                                        }}
                                                        className="px-3.5 py-2 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors"
                                                    >
                                                        상세·답변
                                                    </button>
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                <div className="hidden md:block overflow-x-auto">
                                    <table className="w-full text-left text-xs sm:text-sm">
                                    <thead className="bg-gray-50 border-b border-gray-100 text-xs text-gray-600 font-bold">
                                        <tr>
                                            <th className="p-4">견적번호 / 접수일</th>
                                            <th className="p-4">기관 · 담당자</th>
                                            <th className="p-4">운송 구간 / 유형</th>
                                            <th className="p-4">작품 / 차량</th>
                                            <th className="p-4 text-right">견적 금액 (VAT포함)</th>
                                            <th className="p-4 text-center">상태</th>
                                            <th className="p-4 text-right">관리</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {filteredQuotes.map((q) => {
                                            const meta = LOGISTICS_STATUS_META[q.status];
                                            const displayTotal =
                                                q.final_quote?.totalWithVat ?? q.estimated_quote.totalWithVat;
                                            return (
                                                <tr
                                                    key={q._id}
                                                    onClick={() => setSelectedQuoteId(q._id)}
                                                    className="hover:bg-gray-50/80 cursor-pointer transition-colors"
                                                >
                                                    <td className="p-4">
                                                        <div className="font-mono text-xs font-black text-black flex items-center gap-1.5">
                                                            {q.quote_number}
                                                            {q.intake_type && (
                                                                <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 font-sans text-[10px] font-bold">
                                                                    {INTAKE_TYPE_LABELS[q.intake_type]}
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-[11px] text-gray-500 mt-0.5">
                                                            {new Date(q.createdAt).toLocaleDateString('ko-KR')}
                                                        </div>
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="font-bold text-black flex flex-wrap items-center gap-1.5">
                                                            {q.organization}
                                                            {q.requires_site_survey && (
                                                                <span
                                                                    title="현장 실사 필요"
                                                                    className="inline-flex items-center px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-black"
                                                                >
                                                                    실사
                                                                </span>
                                                            )}
                                                            {q.dispatch?.assigned_partner_id && (
                                                                <span
                                                                    title="승인 물류차량 파트너 배정됨"
                                                                    className="inline-flex items-center px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold"
                                                                >
                                                                    파트너 배정
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-xs text-gray-600 mt-0.5">
                                                            {q.name} · {q.phone}
                                                        </div>
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="font-medium text-gray-900 text-xs">
                                                            {REGION_LABELS[q.origin_region]} ➔ {REGION_LABELS[q.dest_region]}
                                                        </div>
                                                        <div className="text-[11px] text-gray-500 mt-0.5">
                                                            {TRIP_TYPE_LABELS[q.trip_type]}
                                                            {(q.dispatch?.confirmed_date || q.desired_schedule_date) &&
                                                                ` · 반입 ${q.dispatch?.confirmed_date || q.desired_schedule_date}`}
                                                            {(q.dispatch?.return_date || q.desired_return_date) &&
                                                                ` / 철수 ${q.dispatch?.return_date || q.desired_return_date}`}
                                                        </div>
                                                    </td>
                                                    <td className="p-4">
                                                        <div className="text-xs font-bold text-gray-800">
                                                            총 {q.total_pieces}점
                                                        </div>
                                                        <div className="text-[11px] text-gray-500 mt-0.5 truncate max-w-[170px]">
                                                            {q.final_quote?.recommendedTruck ||
                                                                q.estimated_quote.recommendedTruck}
                                                        </div>
                                                    </td>
                                                    <td className="p-4 text-right font-mono">
                                                        <div className="font-black text-black">
                                                            ₩{displayTotal.toLocaleString()}
                                                        </div>
                                                        <div className="text-[11px] text-gray-500">
                                                            {q.final_quote ? '확정 견적' : '자동 산출'}
                                                        </div>
                                                    </td>
                                                    <td className="p-4 text-center">
                                                        <span
                                                            className={`inline-block px-2.5 py-1 rounded-full text-[11px] font-bold border ${meta.badgeClass}`}
                                                        >
                                                            {meta.label}
                                                        </span>
                                                        {q.contract?.signed_at && (
                                                            <span className="block text-[10px] text-emerald-700 font-black mt-1">
                                                                전자서명 완료
                                                            </span>
                                                        )}
                                                        {!q.contract?.signed_at && q.admin_reply && (
                                                            <span className="block text-[10px] text-indigo-700 font-bold mt-1">
                                                                답변완료
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-4 text-right">
                                                        <div className="inline-flex items-center gap-1.5">
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setSurveyTargetId(q._id);
                                                                    setActiveTab('survey');
                                                                }}
                                                                className="px-2.5 py-2 rounded-xl bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white text-xs font-bold transition-colors"
                                                            >
                                                                실사
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={(e) => {
                                                                    e.stopPropagation();
                                                                    setSelectedQuoteId(q._id);
                                                                }}
                                                                className="px-3.5 py-2 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors"
                                                            >
                                                                상세·답변
                                                            </button>
                                                        </div>
                                                    </td>
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                                </div>
                            </>
                        )}
                    </div>
                </>
            )}
        </div>
    );
}
