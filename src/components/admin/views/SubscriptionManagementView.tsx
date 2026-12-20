'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
    getAdminSubscriptions,
    updateSubscriptionStatus,
    recordSubscriptionDeposit,
    extendSubscriptionPeriod,
} from '@/app/actions/subscription';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { Search, History, X } from 'lucide-react';

interface SubscriptionItem {
    _id: string;
    artwork_id?: { title?: string } | null;
    user_id?: { name?: string; email?: string; phone?: string } | null;
    guest_name?: string;
    guest_phone?: string;
    guest_email?: string;
    billing_cycle: string;
    start_date?: string;
    end_date?: string;
    next_payment_due?: string;
    monthly_fee: number;
    status: 'pending_approve' | 'active' | 'overdue' | 'ended' | 'cancelled';
    deposit_history?: { date: string; amount: number; confirmed_by: string; note?: string }[];
}

const SUB_LABELS: Record<SubscriptionItem['status'], string> = {
    pending_approve: '승인 대기',
    active: '이용 중',
    overdue: '연체',
    ended: '만료 종료',
    cancelled: '해지',
};

export default function SubscriptionManagementView() {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();
    const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [statusFilter, setStatusFilter] = useState<'all' | SubscriptionItem['status']>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [historySub, setHistorySub] = useState<SubscriptionItem | null>(null);
    const closeHistorySub = useCallback(() => setHistorySub(null), []);
    const historyDialogRef = useFocusTrap<HTMLDivElement>(Boolean(historySub), closeHistorySub);

    const loadSubscriptions = useCallback(async () => {
        setIsLoading(true);
        const res = await getAdminSubscriptions();
        if (res.success && Array.isArray(res.subscriptions)) {
            setSubscriptions(res.subscriptions);
        } else {
            toast.error(res.error || '구독 목록을 불러오지 못했습니다.');
        }
        setIsLoading(false);
    }, [toast]);

    useEffect(() => {
        let active = true;
        getAdminSubscriptions().then((res) => {
            if (!active) return;
            if (res.success && Array.isArray(res.subscriptions)) {
                setSubscriptions(res.subscriptions);
            } else {
                toast.error(res.error || '구독 목록을 불러오지 못했습니다.');
            }
            setIsLoading(false);
        });
        return () => {
            active = false;
        };
    }, [toast]);

    const handleStatusChange = async (sub: SubscriptionItem, nextStatus: SubscriptionItem['status']) => {
        if (nextStatus === 'cancelled' || nextStatus === 'ended') {
            const ok = await confirm({
                title: nextStatus === 'cancelled' ? '구독 해지 확인' : '구독 만료 종료 확인',
                message: `"${sub.artwork_id?.title || '작품'}" 구독을 "${SUB_LABELS[nextStatus]}" 처리하시겠습니까? 즉시 공개 갤러리에서 작품이 대여/구매 가능 상태로 변경됩니다.`,
                confirmText: SUB_LABELS[nextStatus],
                danger: true,
            });
            if (!ok) return;
        }
        setBusyId(sub._id);
        const res = await updateSubscriptionStatus(sub._id, nextStatus);
        if (res.success) {
            toast.success(`구독 상태가 "${SUB_LABELS[nextStatus]}"(으)로 변경되었습니다.`);
            router.refresh();
            await loadSubscriptions();
        } else {
            toast.error(`변경 실패: ${res.error || '오류'}`);
        }
        setBusyId(null);
    };

    const handleRecordDeposit = async (sub: SubscriptionItem) => {
        const ok = await confirm({
            title: '월 렌탈료 입금 확인',
            message: `"${sub.artwork_id?.title || '작품'}" 월 렌탈료 ${sub.monthly_fee.toLocaleString()}원 입금을 기록하고 다음 결제일을 30일 연장하시겠습니까?`,
            confirmText: '입금 기록',
        });
        if (!ok) return;
        setBusyId(sub._id);
        const res = await recordSubscriptionDeposit(sub._id);
        if (res.success) {
            toast.success('월 입금 이력이 기록되고 다음 결제일이 갱신되었습니다.');
            router.refresh();
            await loadSubscriptions();
        } else {
            toast.error(res.error || '입금 기록에 실패했습니다.');
        }
        setBusyId(null);
    };

    const handleExtend = async (sub: SubscriptionItem) => {
        const ok = await confirm({
            title: '약정 기간 3개월 연장',
            message: `"${sub.artwork_id?.title || '작품'}" 구독 약정 종료일을 90일(3개월) 연장하시겠습니까?`,
            confirmText: '3개월 연장',
        });
        if (!ok) return;
        setBusyId(sub._id);
        const res = await extendSubscriptionPeriod(sub._id, 3);
        if (res.success) {
            toast.success('구독 약정이 3개월 연장되었습니다.');
            router.refresh();
            await loadSubscriptions();
        } else {
            toast.error(res.error || '기간 연장에 실패했습니다.');
        }
        setBusyId(null);
    };

    const counts = useMemo(
        () => ({
            all: subscriptions.length,
            active: subscriptions.filter((s) => s.status === 'active').length,
            overdue: subscriptions.filter((s) => s.status === 'overdue').length,
            pending_approve: subscriptions.filter((s) => s.status === 'pending_approve').length,
            ended: subscriptions.filter((s) => s.status === 'ended').length,
            cancelled: subscriptions.filter((s) => s.status === 'cancelled').length,
        }),
        [subscriptions]
    );

    const filtered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return subscriptions.filter((sub) => {
            if (statusFilter !== 'all' && sub.status !== statusFilter) return false;
            if (!q) return true;
            const hay = [
                sub.artwork_id?.title,
                sub.user_id?.name,
                sub.user_id?.email,
                sub.guest_name,
                sub.guest_phone,
                sub.guest_email,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return hay.includes(q);
        });
    }, [subscriptions, statusFilter, searchQuery]);

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h2 className="text-lg sm:text-xl font-bold text-gray-900">구독(렌탈) 관리 · 월별 입금 및 연장</h2>
                <button type="button" onClick={loadSubscriptions} className="text-sm font-bold underline hover:text-accent">
                    새로고침
                </button>
            </div>

            {/* 필터 & 검색 바 */}
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                    {(
                        [
                            { id: 'all', label: `전체 (${counts.all})` },
                            { id: 'active', label: `이용 중 (${counts.active})` },
                            { id: 'overdue', label: `연체 (${counts.overdue})` },
                            { id: 'pending_approve', label: `승인 대기 (${counts.pending_approve})` },
                            { id: 'ended', label: `만료 (${counts.ended})` },
                            { id: 'cancelled', label: `해지 (${counts.cancelled})` },
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setStatusFilter(tab.id)}
                            className={`px-3 py-1.5 rounded-full text-xs font-bold transition-colors ${
                                statusFilter === tab.id
                                    ? 'bg-black text-white'
                                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>
                <div className="relative lg:w-72">
                    <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        aria-label="작품명, 고객명, 연락처 검색"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="작품명, 고객명, 연락처 검색..."
                        className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                    />
                </div>
            </div>

            {/* 모바일 카드 뷰 */}
            <div className="md:hidden bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100">
                {isLoading ? (
                    <div className="p-8 text-center text-sm text-gray-500">불러오는 중...</div>
                ) : filtered.length === 0 ? (
                    <div className="p-8 text-center text-sm text-gray-600">조건에 맞는 구독 내역이 없습니다.</div>
                ) : (
                    filtered.map((sub) => (
                        <div key={`m-${sub._id}`} className="p-4 space-y-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-bold text-sm text-gray-900 truncate">{sub.artwork_id?.title || '작품 정보 없음'}</p>
                                    <p className="text-gray-600 mt-0.5">
                                        {!sub.user_id && <span className="mr-1 px-1 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-black">비회원</span>}
                                        {sub.user_id?.name || sub.guest_name || '비회원 고객'} · {sub.billing_cycle === 'monthly' ? '월 정기' : '연 정기'}
                                    </p>
                                </div>
                                <span className={`px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap shrink-0 ${
                                    sub.status === 'active'
                                        ? 'bg-green-100 text-green-700'
                                        : sub.status === 'overdue'
                                        ? 'bg-red-100 text-red-700'
                                        : sub.status === 'pending_approve'
                                        ? 'bg-amber-100 text-amber-800'
                                        : 'bg-gray-100 text-gray-700'
                                }`}>
                                    {SUB_LABELS[sub.status] || sub.status}
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-gray-600 tabular-nums">
                                <span className="font-black text-sm text-black">{sub.monthly_fee.toLocaleString()}원/월</span>
                                <span>다음 결제: {sub.next_payment_due ? new Date(sub.next_payment_due).toLocaleDateString('ko-KR') : '-'}</span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setHistorySub(sub)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-700 font-bold"
                                >
                                    <History className="w-3.5 h-3.5" /> 입금 {sub.deposit_history?.length ?? 0}회
                                </button>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {(sub.status === 'active' || sub.status === 'overdue') && (
                                        <button
                                            type="button"
                                            disabled={busyId === sub._id}
                                            onClick={() => handleRecordDeposit(sub)}
                                            className="px-2.5 py-1.5 bg-black text-white rounded-lg font-bold disabled:opacity-40"
                                        >
                                            월 입금
                                        </button>
                                    )}
                                    {sub.status !== 'cancelled' && (
                                        <button
                                            type="button"
                                            disabled={busyId === sub._id}
                                            onClick={() => handleExtend(sub)}
                                            className="px-2.5 py-1.5 bg-gray-100 text-gray-800 rounded-lg font-bold disabled:opacity-40"
                                        >
                                            +3개월
                                        </button>
                                    )}
                                    <select
                                        aria-label="구독 상태 변경"
                                        disabled={busyId === sub._id}
                                        value={sub.status}
                                        onChange={(e) => handleStatusChange(sub, e.target.value as SubscriptionItem['status'])}
                                        className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white font-semibold"
                                    >
                                        <option value="pending_approve">승인 대기</option>
                                        <option value="active">이용 중</option>
                                        <option value="overdue">연체</option>
                                        <option value="ended">만료 종료</option>
                                        <option value="cancelled">해지</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    ))
                )}
            </div>

            <div className="hidden md:block bg-white rounded-2xl border border-gray-100 overflow-x-auto">
                <table className="w-full text-left min-w-[920px]">
                    <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-600 font-bold">
                        <tr>
                            <th className="px-5 py-4">구독 정보</th>
                            <th className="px-5 py-4">사용자</th>
                            <th className="px-5 py-4">기간</th>
                            <th className="px-5 py-4">월 요금 / 입금횟수</th>
                            <th className="px-5 py-4">상태</th>
                            <th className="px-5 py-4">다음 결제일</th>
                            <th className="px-5 py-4">관리</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {isLoading ? (
                            <tr><td colSpan={7} className="px-6 py-8 text-center text-gray-500">불러오는 중...</td></tr>
                        ) : filtered.length === 0 ? (
                            <tr><td colSpan={7} className="px-6 py-8 text-center text-gray-600">조건에 맞는 구독 내역이 없습니다.</td></tr>
                        ) : (
                            filtered.map((sub) => (
                                <tr key={sub._id} className="hover:bg-gray-50/50">
                                    <td className="px-5 py-4">
                                        <div className="font-bold text-sm">{sub.artwork_id?.title || '작품 정보 없음'}</div>
                                        <div className="text-xs text-gray-600">{sub.billing_cycle === 'monthly' ? '월 정기' : '연 정기'}</div>
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="text-sm font-medium flex items-center gap-1.5">
                                            {!sub.user_id && (
                                                <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-black">
                                                    비회원
                                                </span>
                                            )}
                                            <span>{sub.user_id?.name || sub.guest_name || '비회원 고객'}</span>
                                        </div>
                                        <div className="text-xs text-gray-600">
                                            {sub.user_id?.email || sub.guest_email || '-'}
                                        </div>
                                        {(sub.user_id?.phone || sub.guest_phone) && (
                                            <a
                                                href={`tel:${sub.user_id?.phone || sub.guest_phone}`}
                                                className="text-xs font-mono font-bold text-gray-700 hover:underline block mt-0.5"
                                            >
                                                {sub.user_id?.phone || sub.guest_phone}
                                            </a>
                                        )}
                                    </td>
                                    <td className="px-5 py-4 text-xs">
                                        <div>{sub.start_date ? new Date(sub.start_date).toLocaleDateString('ko-KR') : '-'} ~</div>
                                        <div>{sub.end_date ? new Date(sub.end_date).toLocaleDateString('ko-KR') : '-'}</div>
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="font-bold text-sm">{sub.monthly_fee.toLocaleString()}원</div>
                                        <button
                                            type="button"
                                            onClick={() => setHistorySub(sub)}
                                            className="mt-0.5 inline-flex items-center gap-1 text-xs font-bold text-gray-600 hover:text-black underline"
                                        >
                                            <History className="w-3 h-3" />
                                            입금 기록 {sub.deposit_history?.length ?? 0}회
                                        </button>
                                    </td>
                                    <td className="px-5 py-4">
                                        <span className={`px-2.5 py-1 rounded text-xs font-bold whitespace-nowrap ${
                                            sub.status === 'active'
                                                ? 'bg-green-100 text-green-700'
                                                : sub.status === 'overdue'
                                                ? 'bg-red-100 text-red-700'
                                                : sub.status === 'pending_approve'
                                                ? 'bg-amber-100 text-amber-800'
                                                : 'bg-gray-100 text-gray-700'
                                        }`}>
                                            {SUB_LABELS[sub.status] || sub.status}
                                        </span>
                                    </td>
                                    <td className="px-5 py-4 text-sm font-mono">
                                        {sub.next_payment_due ? new Date(sub.next_payment_due).toLocaleDateString('ko-KR') : '-'}
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {(sub.status === 'active' || sub.status === 'overdue') && (
                                                <button
                                                    type="button"
                                                    disabled={busyId === sub._id}
                                                    onClick={() => handleRecordDeposit(sub)}
                                                    className="px-2.5 py-1.5 bg-black text-white rounded-lg text-xs font-bold hover:bg-accent hover:text-black transition-colors disabled:opacity-40 whitespace-nowrap"
                                                >
                                                    월 입금
                                                </button>
                                            )}
                                            {sub.status !== 'cancelled' && (
                                                <button
                                                    type="button"
                                                    disabled={busyId === sub._id}
                                                    onClick={() => handleExtend(sub)}
                                                    className="px-2.5 py-1.5 bg-gray-100 text-gray-800 rounded-lg text-xs font-bold hover:bg-gray-200 transition-colors disabled:opacity-40 whitespace-nowrap"
                                                >
                                                    +3개월
                                                </button>
                                            )}
                                            <select
                                                aria-label="구독 상태 변경"
                                                disabled={busyId === sub._id}
                                                value={sub.status}
                                                onChange={(e) =>
                                                    handleStatusChange(sub, e.target.value as SubscriptionItem['status'])
                                                }
                                                className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white font-semibold"
                                            >
                                                <option value="pending_approve">승인 대기</option>
                                                <option value="active">이용 중</option>
                                                <option value="overdue">연체</option>
                                                <option value="ended">만료 종료</option>
                                                <option value="cancelled">해지</option>
                                            </select>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* 월별 입금 이력 모달 */}
            {historySub && (
                <div
                    className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
                    onClick={closeHistorySub}
                >
                    <div
                        ref={historyDialogRef}
                        tabIndex={-1}
                        role="dialog"
                        aria-modal="true"
                        aria-label="월 렌탈료 입금 이력"
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white rounded-3xl max-w-md w-full p-6 sm:p-8 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto overscroll-contain"
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-3">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">월 렌탈료 입금 이력</h3>
                                <p className="text-xs text-gray-600 mt-0.5">{historySub.artwork_id?.title || '작품'}</p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setHistorySub(null)}
                                aria-label="닫기"
                                className="p-1.5 text-gray-400 hover:text-black rounded-lg"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        {!historySub.deposit_history || historySub.deposit_history.length === 0 ? (
                            <p className="text-sm text-gray-500 text-center py-6">기록된 입금 이력이 없습니다.</p>
                        ) : (
                            <div className="divide-y divide-gray-100">
                                {historySub.deposit_history.map((h, i) => (
                                    <div key={i} className="py-3 flex items-center justify-between gap-3 text-xs">
                                        <div>
                                            <p className="font-bold text-gray-900">
                                                {new Date(h.date).toLocaleDateString('ko-KR')} · {h.note || '월 입금 확인'}
                                            </p>
                                            <p className="text-gray-500 mt-0.5">확인자: {h.confirmed_by || '관리자'}</p>
                                        </div>
                                        <span className="font-bold text-sm text-black whitespace-nowrap">
                                            {Number(h.amount || 0).toLocaleString()}원
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={() => setHistorySub(null)}
                                className="px-5 py-2 bg-black text-white rounded-xl text-xs font-bold"
                            >
                                닫기
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
