'use client';

import React, { useState, useEffect, useCallback } from 'react';
import {
    getAdminSubscriptions,
    updateSubscriptionStatus,
    recordSubscriptionDeposit,
    extendSubscriptionPeriod,
} from '@/app/actions/subscription';
import { useConfirm, useToast } from '@/components/common/UIProvider';

interface SubscriptionItem {
    _id: string;
    artwork_id?: { title?: string } | null;
    user_id?: { name?: string; email?: string } | null;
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
    const toast = useToast();
    const confirm = useConfirm();
    const [subscriptions, setSubscriptions] = useState<SubscriptionItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [busyId, setBusyId] = useState<string | null>(null);

    const loadSubscriptions = useCallback(async () => {
        setIsLoading(true);
        const res = await getAdminSubscriptions();
        if (res.success && Array.isArray(res.subscriptions)) {
            setSubscriptions(res.subscriptions);
        }
        setIsLoading(false);
    }, []);

    useEffect(() => {
        let active = true;
        getAdminSubscriptions().then((res) => {
            if (active && res.success && Array.isArray(res.subscriptions)) {
                setSubscriptions(res.subscriptions);
            }
            if (active) setIsLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);

    const handleStatusChange = async (subId: string, nextStatus: SubscriptionItem['status']) => {
        setBusyId(subId);
        const res = await updateSubscriptionStatus(subId, nextStatus);
        if (res.success) {
            toast.success(`구독 상태가 "${SUB_LABELS[nextStatus]}"(으)로 변경되었습니다.`);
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
            await loadSubscriptions();
        } else {
            toast.error(res.error || '기간 연장에 실패했습니다.');
        }
        setBusyId(null);
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h2 className="text-2xl font-serif font-bold">구독(렌탈) 관리 · 월별 입금 및 연장</h2>
                <button type="button" onClick={loadSubscriptions} className="text-sm font-bold underline hover:text-accent">
                    새로고침
                </button>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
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
                        ) : subscriptions.length === 0 ? (
                            <tr><td colSpan={7} className="px-6 py-8 text-center text-gray-600">구독 내역이 없습니다.</td></tr>
                        ) : (
                            subscriptions.map((sub) => (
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
                                            {sub.user_id?.email || sub.guest_phone || sub.guest_email || '-'}
                                        </div>
                                    </td>
                                    <td className="px-5 py-4 text-xs">
                                        <div>{sub.start_date ? new Date(sub.start_date).toLocaleDateString('ko-KR') : '-'} ~</div>
                                        <div>{sub.end_date ? new Date(sub.end_date).toLocaleDateString('ko-KR') : '-'}</div>
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="font-bold text-sm">{sub.monthly_fee.toLocaleString()}원</div>
                                        <div className="text-xs text-gray-600">
                                            입금 기록 {sub.deposit_history?.length ?? 0}회
                                        </div>
                                    </td>
                                    <td className="px-5 py-4">
                                        <span className={`px-2.5 py-1 rounded text-xs font-bold whitespace-nowrap ${
                                            sub.status === 'active'
                                                ? 'bg-green-100 text-green-700'
                                                : sub.status === 'overdue'
                                                ? 'bg-red-100 text-red-700'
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
                                                    handleStatusChange(sub._id, e.target.value as SubscriptionItem['status'])
                                                }
                                                className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white font-semibold"
                                            >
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
        </div>
    );
}
