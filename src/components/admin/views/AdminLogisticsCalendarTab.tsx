'use client';

import React, { useMemo, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import {
    Calendar as CalendarIcon,
    ChevronLeft,
    ChevronRight,
    CheckCircle2,
    ClipboardList,
    Copy,
    ExternalLink,
    List,
    Printer,
    X,
} from 'lucide-react';
import { REGION_LABELS, TRIP_TYPE_LABELS } from '@/lib/logistics-pricing';
import { ensureLogisticsSignToken } from '@/app/actions/logistics';
import { useToast } from '@/components/common/UIProvider';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import PrintableWorkOrderDocument from '@/components/logistics/PrintableWorkOrderDocument';
import {
    LOGISTICS_STATUS_META,
    SerializedLogisticsQuote,
} from './AdminLogisticsDetailPanel';

interface AdminLogisticsCalendarTabProps {
    quotes: SerializedLogisticsQuote[];
    consultPhone?: string;
    onSelectQuote: (id: string) => void;
    onQuoteUpdated: (updated: SerializedLogisticsQuote) => void;
}

interface CalendarEventItem {
    quote: SerializedLogisticsQuote;
    dateStr: string;
    kind: 'install' | 'return';
    isConfirmedDate: boolean;
    isSigned: boolean;
}

const MOBILE_MEDIA_QUERY = '(max-width: 767px)';
const subscribeMobileQuery = (cb: () => void) => {
    const mq = window.matchMedia(MOBILE_MEDIA_QUERY);
    mq.addEventListener('change', cb);
    return () => mq.removeEventListener('change', cb);
};
const getIsMobileSnapshot = () => window.matchMedia(MOBILE_MEDIA_QUERY).matches;
const getIsMobileServerSnapshot = () => false;

export default function AdminLogisticsCalendarTab({
    quotes,
    consultPhone,
    onSelectQuote,
    onQuoteUpdated,
}: AdminLogisticsCalendarTabProps) {
    const toast = useToast();
    const isMobile = useSyncExternalStore(
        subscribeMobileQuery,
        getIsMobileSnapshot,
        getIsMobileServerSnapshot
    );
    const [viewModeOverride, setViewMode] = useState<'calendar' | 'list' | null>(null);
    const viewMode: 'calendar' | 'list' = viewModeOverride ?? (isMobile ? 'list' : 'calendar');
    const [filterMode, setFilterMode] = useState<'all' | 'signed' | 'active'>('all');
    const [currentMonth, setCurrentMonth] = useState(() => {
        const now = new Date();
        return new Date(now.getFullYear(), now.getMonth(), 1);
    });
    const [activeModalQuote, setActiveModalQuote] = useState<SerializedLogisticsQuote | null>(null);
    const [workOrderOpen, setWorkOrderOpen] = useState(false);

    const modalRef = useFocusTrap<HTMLDivElement>(Boolean(activeModalQuote), () => {
        setActiveModalQuote(null);
        setWorkOrderOpen(false);
    });

    const filteredQuotes = useMemo(() => {
        return quotes.filter((q) => {
            if (q.status === 'cancelled') return false;
            if (filterMode === 'signed') return Boolean(q.contract?.signed_at);
            if (filterMode === 'active') return ['quoted', 'confirmed', 'in_transit'].includes(q.status);
            return true;
        });
    }, [quotes, filterMode]);

    const eventsByDate = useMemo(() => {
        const map: Record<string, CalendarEventItem[]> = {};
        const pushEvent = (dateStr: string, item: CalendarEventItem) => {
            if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return;
            if (!map[dateStr]) map[dateStr] = [];
            map[dateStr].push(item);
        };

        for (const q of filteredQuotes) {
            const isSigned = Boolean(q.contract?.signed_at);
            const installDate = q.dispatch?.confirmed_date || q.desired_schedule_date || '';
            const returnDate = q.dispatch?.return_date || q.desired_return_date || '';

            if (installDate) {
                pushEvent(installDate, {
                    quote: q,
                    dateStr: installDate,
                    kind: 'install',
                    isConfirmedDate: Boolean(q.dispatch?.confirmed_date),
                    isSigned,
                });
            }
            if (returnDate && returnDate !== installDate) {
                pushEvent(returnDate, {
                    quote: q,
                    dateStr: returnDate,
                    kind: 'return',
                    isConfirmedDate: Boolean(q.dispatch?.return_date),
                    isSigned,
                });
            }
        }
        return map;
    }, [filteredQuotes]);

    const sortedEventsList = useMemo(() => {
        return Object.values(eventsByDate)
            .flat()
            .sort((a, b) => a.dateStr.localeCompare(b.dateStr));
    }, [eventsByDate]);

    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const firstWeekday = new Date(year, month, 1).getDay();
    const todayStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());

    const calendarCells = useMemo(() => {
        const cells: (number | null)[] = [];
        for (let i = 0; i < firstWeekday; i++) cells.push(null);
        for (let d = 1; d <= daysInMonth; d++) cells.push(d);
        while (cells.length % 7 !== 0) cells.push(null);
        return cells;
    }, [firstWeekday, daysInMonth]);

    const handleCopySignLink = async (quote: SerializedLogisticsQuote) => {
        let token = quote.sign_token;
        if (!token) {
            const res = await ensureLogisticsSignToken(quote._id);
            if (!res.success || !res.signToken) {
                toast.error(res.error || '서명 링크 생성에 실패했습니다.');
                return;
            }
            token = res.signToken;
            if (res.quote) onQuoteUpdated(res.quote);
        }
        const url = `${window.location.origin}/logistics/sign/${token}`;
        try {
            await navigator.clipboard.writeText(url);
            toast.success('고객 전자계약 서명 링크가 복사되었습니다.');
        } catch {
            toast.error('클립보드 복사에 실패했습니다.');
        }
    };

    return (
        <div className="space-y-6">
            {/* Toolbar */}
            <div className="bg-white p-5 sm:p-6 rounded-3xl border border-gray-100 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-2">
                    <button
                        type="button"
                        onClick={() => setViewMode('calendar')}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                            viewMode === 'calendar' ? 'bg-black text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                    >
                        <CalendarIcon className="w-3.5 h-3.5" />
                        월간 캘린더
                    </button>
                    <button
                        type="button"
                        onClick={() => setViewMode('list')}
                        className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold transition-colors ${
                            viewMode === 'list' ? 'bg-black text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                        }`}
                    >
                        <List className="w-3.5 h-3.5" />
                        날짜순 목록 ({sortedEventsList.length})
                    </button>

                    <div className="h-5 w-px bg-gray-200 mx-1 hidden sm:block" />

                    {(
                        [
                            { id: 'all', label: '전체 일정' },
                            { id: 'signed', label: '전자서명 확정' },
                            { id: 'active', label: '견적·배차 진행' },
                        ] as const
                    ).map((f) => (
                        <button
                            key={f.id}
                            type="button"
                            onClick={() => setFilterMode(f.id)}
                            className={`px-3 py-2 rounded-xl text-xs font-bold border transition-colors ${
                                filterMode === f.id
                                    ? 'bg-[#C5A059] text-black border-[#C5A059]'
                                    : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                            }`}
                        >
                            {f.label}
                        </button>
                    ))}
                </div>

                {viewMode === 'calendar' && (
                    <div className="flex items-center gap-2">
                        <button
                            type="button"
                            aria-label="이전 달"
                            onClick={() => setCurrentMonth(new Date(year, month - 1, 1))}
                            className="p-2 rounded-xl border border-gray-200 hover:bg-gray-100 text-gray-700"
                        >
                            <ChevronLeft className="w-4 h-4" />
                        </button>
                        <span className="text-sm font-black text-black min-w-[110px] text-center">
                            {year}년 {month + 1}월
                        </span>
                        <button
                            type="button"
                            aria-label="다음 달"
                            onClick={() => setCurrentMonth(new Date(year, month + 1, 1))}
                            className="p-2 rounded-xl border border-gray-200 hover:bg-gray-100 text-gray-700"
                        >
                            <ChevronRight className="w-4 h-4" />
                        </button>
                        <button
                            type="button"
                            onClick={() => {
                                const now = new Date();
                                setCurrentMonth(new Date(now.getFullYear(), now.getMonth(), 1));
                            }}
                            className="px-3 py-1.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-xs font-bold text-gray-800"
                        >
                            오늘
                        </button>
                    </div>
                )}
            </div>

            {/* Legend */}
            <div className="flex flex-wrap items-center gap-4 px-2 text-xs text-gray-600">
                <span className="inline-flex items-center gap-1.5 font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    [반입] 전자서명 확정
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-sky-500" />
                    [반입] 예정·검토
                </span>
                <span className="inline-flex items-center gap-1.5 font-bold">
                    <span className="w-2.5 h-2.5 rounded-full bg-purple-500" />
                    [철수] 왕복 반출 일정
                </span>
            </div>

            {viewMode === 'calendar' ? (
                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-x-auto">
                    <div className="min-w-[700px]">
                    <div className="grid grid-cols-7 border-b border-gray-100 bg-gray-50 text-center text-xs font-black text-gray-600">
                        {['일', '월', '화', '수', '목', '금', '토'].map((d, i) => (
                            <div
                                key={d}
                                className={`py-3 ${i === 0 ? 'text-red-500' : i === 6 ? 'text-blue-600' : ''}`}
                            >
                                {d}
                            </div>
                        ))}
                    </div>
                    <div className="grid grid-cols-7 divide-x divide-y divide-gray-100">
                        {calendarCells.map((day, idx) => {
                            if (day === null) {
                                return <div key={`empty-${idx}`} className="min-h-[110px] bg-gray-50/40" />;
                            }
                            const dateStr = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                            const dayEvents = eventsByDate[dateStr] || [];
                            const isToday = dateStr === todayStr;
                            const weekday = idx % 7;

                            return (
                                <div
                                    key={dateStr}
                                    className={`min-h-[115px] p-2 flex flex-col gap-1 ${isToday ? 'bg-amber-50/40' : 'bg-white'}`}
                                >
                                    <div className="flex items-center justify-between">
                                        <span
                                            className={`text-xs font-bold w-6 h-6 rounded-full flex items-center justify-center ${
                                                isToday
                                                    ? 'bg-black text-white'
                                                    : weekday === 0
                                                    ? 'text-red-500'
                                                    : weekday === 6
                                                    ? 'text-blue-600'
                                                    : 'text-gray-700'
                                            }`}
                                        >
                                            {day}
                                        </span>
                                        {dayEvents.length > 0 && (
                                            <span className="text-[10px] font-bold text-gray-500">
                                                {dayEvents.length}건
                                            </span>
                                        )}
                                    </div>
                                    <div className="space-y-1 overflow-y-auto max-h-[85px]">
                                        {dayEvents.map((ev, eIdx) => {
                                            const pillClass =
                                                ev.kind === 'return'
                                                    ? 'bg-purple-50 text-purple-800 border-purple-200 hover:bg-purple-100'
                                                    : ev.isSigned
                                                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200 hover:bg-emerald-100'
                                                    : 'bg-sky-50 text-sky-800 border-sky-200 hover:bg-sky-100';
                                            return (
                                                <button
                                                    key={`${ev.quote._id}-${ev.kind}-${eIdx}`}
                                                    type="button"
                                                    onClick={() => {
                                                        setActiveModalQuote(ev.quote);
                                                        setWorkOrderOpen(false);
                                                    }}
                                                    className={`w-full text-left px-1.5 py-1 rounded-lg border text-[11px] font-bold truncate transition-colors ${pillClass}`}
                                                >
                                                    <span>{ev.kind === 'return' ? '[철수]' : '[반입]'}</span>{' '}
                                                    {ev.quote.organization}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    </div>
                </div>
            ) : (
                <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                    {sortedEventsList.length === 0 ? (
                        <div className="py-16 text-center text-sm text-gray-500">
                            일정이 등록된 물류 견적이 없습니다.
                        </div>
                    ) : (
                        sortedEventsList.map((ev, idx) => (
                            <button
                                key={`${ev.quote._id}-${ev.kind}-${idx}`}
                                type="button"
                                onClick={() => {
                                    setActiveModalQuote(ev.quote);
                                    setWorkOrderOpen(false);
                                }}
                                className="w-full text-left p-4 rounded-2xl border border-gray-200 hover:border-black transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                            >
                                <div className="flex items-center gap-4">
                                    <div className="px-3.5 py-2 rounded-xl bg-[#F4F1EE] text-center min-w-[105px]">
                                        <span className="text-[11px] font-bold text-gray-600 block">
                                            {ev.kind === 'return' ? '철수 일정' : ev.isConfirmedDate ? '확정 반입일' : '희망 반입일'}
                                        </span>
                                        <span className="text-xs font-mono font-black text-black">{ev.dateStr}</span>
                                    </div>
                                    <div className="space-y-1">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[11px] font-bold border ${
                                                    LOGISTICS_STATUS_META[ev.quote.status].badgeClass
                                                }`}
                                            >
                                                {LOGISTICS_STATUS_META[ev.quote.status].label}
                                            </span>
                                            {ev.isSigned && (
                                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                    <CheckCircle2 className="w-3 h-3" />
                                                    서명완료
                                                </span>
                                            )}
                                            <span className="font-bold text-sm text-black">{ev.quote.organization}</span>
                                        </div>
                                        <p className="text-xs text-gray-600">
                                            {REGION_LABELS[ev.quote.origin_region]} ➔ {REGION_LABELS[ev.quote.dest_region]} ·{' '}
                                            {ev.quote.total_pieces}점 ·{' '}
                                            {ev.quote.dispatch?.vehicle_info ||
                                                ev.quote.final_quote?.recommendedTruck ||
                                                ev.quote.estimated_quote.recommendedTruck}
                                        </p>
                                    </div>
                                </div>
                                <span className="font-mono font-black text-sm text-black shrink-0">
                                    ₩
                                    {(
                                        ev.quote.final_quote?.totalWithVat ?? ev.quote.estimated_quote.totalWithVat
                                    ).toLocaleString()}
                                </span>
                            </button>
                        ))
                    )}
                </div>
            )}

            {/* Quick Inspection / Work Order Modal */}
            {activeModalQuote &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        id="quote-modal-root"
                        className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
                    >
                        <div
                            className="fixed inset-0 bg-black/60 backdrop-blur-sm print:hidden"
                            onClick={() => {
                                setActiveModalQuote(null);
                                setWorkOrderOpen(false);
                            }}
                        />
                        <div
                            id="quote-modal-box"
                            ref={modalRef}
                            tabIndex={-1}
                            role="dialog"
                            aria-modal="true"
                            aria-label="배차 일정 상세 및 작업지시서"
                            className={`relative z-10 w-full ${
                                workOrderOpen ? 'max-w-4xl' : 'max-w-xl'
                            } bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col`}
                        >
                        <div className="bg-black text-white px-6 py-4 flex items-center justify-between shrink-0 print:hidden">
                            <div>
                                <span className="text-[11px] font-mono text-[#C5A059] block">
                                    {activeModalQuote.quote_number}
                                </span>
                                <h3 className="text-base font-bold">
                                    {workOrderOpen
                                        ? `현장 작업지시서 — ${activeModalQuote.organization}`
                                        : `${activeModalQuote.organization} 배차 요약`}
                                </h3>
                            </div>
                            <button
                                type="button"
                                aria-label="닫기"
                                onClick={() => {
                                    setActiveModalQuote(null);
                                    setWorkOrderOpen(false);
                                }}
                                className="p-1.5 rounded-full hover:bg-white/10 text-gray-300 hover:text-white"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="p-6 overflow-y-auto print:p-0 print:overflow-visible">
                            {workOrderOpen ? (
                                <PrintableWorkOrderDocument
                                    data={{
                                        quoteNumber: activeModalQuote.quote_number,
                                        organization: activeModalQuote.organization,
                                        contactName: activeModalQuote.name,
                                        phone: activeModalQuote.phone,
                                        tripType: activeModalQuote.trip_type,
                                        originRegion: activeModalQuote.origin_region,
                                        destRegion: activeModalQuote.dest_region,
                                        originElevator: activeModalQuote.origin_elevator,
                                        destElevator: activeModalQuote.dest_elevator,
                                        originDetailAddress: activeModalQuote.dispatch?.origin_detail_address,
                                        destDetailAddress: activeModalQuote.dispatch?.dest_detail_address,
                                        installDate:
                                            activeModalQuote.dispatch?.confirmed_date ||
                                            activeModalQuote.desired_schedule_date,
                                        returnDate:
                                            activeModalQuote.dispatch?.return_date ||
                                            activeModalQuote.desired_return_date,
                                        ladderTruck: activeModalQuote.ladder_truck,
                                        packaging: activeModalQuote.packaging,
                                        installation: activeModalQuote.installation,
                                        insuranceEnabled: activeModalQuote.insurance_enabled,
                                        requiresSiteSurvey: activeModalQuote.requires_site_survey,
                                        recommendedTruck:
                                            activeModalQuote.final_quote?.recommendedTruck ||
                                            activeModalQuote.estimated_quote.recommendedTruck,
                                        handlersCount:
                                            activeModalQuote.final_quote?.handlersCount ||
                                            activeModalQuote.estimated_quote.handlersCount,
                                        vehicleInfo: activeModalQuote.dispatch?.vehicle_info,
                                        handlerTeam: activeModalQuote.dispatch?.handler_team,
                                        dispatchMemo: activeModalQuote.dispatch?.dispatch_memo,
                                        customerMemo: activeModalQuote.memo,
                                        packingMaterials: activeModalQuote.dispatch?.packing_materials,
                                        totalPieces: activeModalQuote.total_pieces,
                                        totalValueKRW: activeModalQuote.total_value_krw,
                                        artworks: activeModalQuote.artworks,
                                        sitePhotos: activeModalQuote.site_photos,
                                        siteSurvey: activeModalQuote.site_survey,
                                    }}
                                    companyPhone={consultPhone || undefined}
                                />
                            ) : (
                                <div className="space-y-5">
                                    <div className="grid grid-cols-2 gap-4 text-xs sm:text-sm bg-gray-50 p-4 rounded-2xl border border-gray-200">
                                        <div>
                                            <span className="text-xs text-gray-500 block">담당자 / 연락처</span>
                                            <span className="font-bold text-black">
                                                {activeModalQuote.name} ({activeModalQuote.phone})
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-xs text-gray-500 block">진행 상태</span>
                                            <span className="font-bold text-black">
                                                {LOGISTICS_STATUS_META[activeModalQuote.status].label}
                                                {activeModalQuote.contract?.signed_at ? ' · 전자서명 완료' : ''}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-xs text-gray-500 block">반입(운송)일</span>
                                            <span className="font-bold text-black">
                                                {activeModalQuote.dispatch?.confirmed_date ||
                                                    activeModalQuote.desired_schedule_date ||
                                                    '미정'}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-xs text-gray-500 block">철수(반출)일</span>
                                            <span className="font-bold text-black">
                                                {activeModalQuote.dispatch?.return_date ||
                                                    activeModalQuote.desired_return_date ||
                                                    '해당 없음'}
                                            </span>
                                        </div>
                                        <div className="col-span-2">
                                            <span className="text-xs text-gray-500 block">구간 · 차량 · 팀</span>
                                            <span className="font-bold text-black">
                                                {REGION_LABELS[activeModalQuote.origin_region]} ➔{' '}
                                                {REGION_LABELS[activeModalQuote.dest_region]} (
                                                {TRIP_TYPE_LABELS[activeModalQuote.trip_type]}) ·{' '}
                                                {activeModalQuote.dispatch?.vehicle_info ||
                                                    activeModalQuote.final_quote?.recommendedTruck ||
                                                    activeModalQuote.estimated_quote.recommendedTruck}
                                                {activeModalQuote.dispatch?.handler_team
                                                    ? ` / ${activeModalQuote.dispatch.handler_team}`
                                                    : ''}
                                            </span>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => setWorkOrderOpen(true)}
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-[#F4F1EE] hover:bg-[#e5dfd8] text-black text-xs font-bold transition-colors"
                                        >
                                            <Printer className="w-4 h-4 text-[#C5A059]" />
                                            작업지시서 인쇄
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleCopySignLink(activeModalQuote)}
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors"
                                        >
                                            <Copy className="w-4 h-4" />
                                            전자서명 링크 복사
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const targetId = activeModalQuote._id;
                                                setActiveModalQuote(null);
                                                onSelectQuote(targetId);
                                            }}
                                            className="inline-flex items-center justify-center gap-1.5 px-4 py-3 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors"
                                        >
                                            <ClipboardList className="w-4 h-4" />
                                            상세 · 편집 열기
                                            <ExternalLink className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                </div>,
                    document.body
                )}
        </div>
    );
}
