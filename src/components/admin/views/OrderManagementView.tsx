'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
    getAdminOrders,
    confirmDeposit as confirmDepositAction,
    updateOrderStatus,
    updateOrderTracking,
} from '@/app/actions/order';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { Truck, Check, Search, Download, Eye, X, Loader2 } from 'lucide-react';

interface OrderItem {
    _id: string;
    order_number?: string;
    is_guest?: boolean;
    guest_email?: string;
    createdAt: string;
    depositor_name: string;
    total_amount: number;
    status: 'pending_deposit' | 'paid' | 'shipping' | 'completed' | 'cancelled';
    tracking_carrier?: string;
    tracking_number?: string;
    cancellation_reason?: string;
    user_id?: { name?: string; email?: string } | null;
    items: {
        artwork_id?: { title?: string } | null;
        artwork_snapshot?: { title?: string; artist_name?: string };
        type: 'purchase' | 'rental';
        rental_months?: number;
        price: number;
    }[];
    shipping_address?: {
        recipient?: string;
        phone?: string;
        address?: string;
        detailAddress?: string;
        zipCode?: string;
    };
}

const STATUS_LABELS: Record<OrderItem['status'], string> = {
    pending_deposit: '입금 대기',
    paid: '결제 완료',
    shipping: '배송 중',
    completed: '완료',
    cancelled: '취소됨',
};

export default function OrderManagementView() {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();
    const [orders, setOrders] = useState<OrderItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [busyId, setBusyId] = useState<string | null>(null);
    const [editingTrackingId, setEditingTrackingId] = useState<string | null>(null);
    const [trackingForm, setTrackingForm] = useState({ carrier: '', number: '' });
    const [statusFilter, setStatusFilter] = useState<'all' | OrderItem['status']>('all');
    const [searchQuery, setSearchQuery] = useState('');
    const [detailOrder, setDetailOrder] = useState<OrderItem | null>(null);
    const closeDetailOrder = useCallback(() => setDetailOrder(null), []);
    const detailDialogRef = useFocusTrap<HTMLDivElement>(Boolean(detailOrder), closeDetailOrder);

    const loadOrders = useCallback(async () => {
        setIsLoading(true);
        const res = await getAdminOrders();
        if (res.success && Array.isArray(res.orders)) {
            setOrders(res.orders);
        } else {
            toast.error(res.error || '주문 목록을 불러오지 못했습니다.');
        }
        setIsLoading(false);
    }, [toast]);

    useEffect(() => {
        let active = true;
        getAdminOrders().then((res) => {
            if (!active) return;
            if (res.success && Array.isArray(res.orders)) {
                setOrders(res.orders);
            } else {
                toast.error(res.error || '주문 목록을 불러오지 못했습니다.');
            }
            setIsLoading(false);
        });
        return () => {
            active = false;
        };
    }, [toast]);

    const handleConfirmDeposit = async (orderId: string) => {
        const ok = await confirm({
            title: '입금 확인',
            message: '입금을 확인하시겠습니까? (결제 완료 및 작품 상태가 자동 반영됩니다)',
            confirmText: '입금 확인',
        });
        if (!ok) return;
        setBusyId(orderId);
        const res = await confirmDepositAction(orderId);
        if (res.success) {
            toast.success('입금 확인 처리되었습니다.');
            router.refresh();
            await loadOrders();
        } else {
            toast.error(`처리 실패: ${res.error || '오류'}`);
        }
        setBusyId(null);
    };

    const handleStatusChange = async (orderId: string, nextStatus: OrderItem['status']) => {
        if (nextStatus === 'cancelled') {
            const ok = await confirm({
                title: '주문 취소',
                message: '주문을 취소하시겠습니까? 작품 상태가 다시 대여/구매 가능으로 복구됩니다.',
                confirmText: '주문 취소',
                danger: true,
            });
            if (!ok) return;
        }
        setBusyId(orderId);
        const res = await updateOrderStatus(orderId, nextStatus);
        if (res.success) {
            toast.success(`주문 상태가 "${STATUS_LABELS[nextStatus]}"(으)로 변경되었습니다.`);
            router.refresh();
            await loadOrders();
        } else {
            toast.error(`상태 변경 실패: ${res.error || '오류'}`);
        }
        setBusyId(null);
    };

    const handleSaveTracking = async (orderId: string) => {
        setBusyId(orderId);
        const res = await updateOrderTracking(orderId, {
            tracking_carrier: trackingForm.carrier,
            tracking_number: trackingForm.number,
        });
        if (res.success) {
            toast.success('운송장 정보가 저장되었습니다.');
            setEditingTrackingId(null);
            const target = orders.find((o) => o._id === orderId);
            if (target?.status === 'paid' && trackingForm.number.trim()) {
                const moveToShipping = await confirm({
                    title: '배송 중으로 상태 변경',
                    message: '운송장 번호가 등록되었습니다. 주문 상태를 "배송 중"으로 함께 전환할까요?',
                    confirmText: '배송 중으로 전환',
                    cancelText: '나중에',
                });
                if (moveToShipping) {
                    const stRes = await updateOrderStatus(orderId, 'shipping');
                    if (stRes.success) {
                        toast.success('주문 상태가 "배송 중"으로 전환되었습니다.');
                        router.refresh();
                    }
                }
            }
            await loadOrders();
        } else {
            toast.error(res.error || '운송장 저장에 실패했습니다.');
        }
        setBusyId(null);
    };

    const statusCounts = useMemo(() => {
        return {
            all: orders.length,
            pending_deposit: orders.filter((o) => o.status === 'pending_deposit').length,
            paid: orders.filter((o) => o.status === 'paid').length,
            shipping: orders.filter((o) => o.status === 'shipping').length,
            completed: orders.filter((o) => o.status === 'completed').length,
            cancelled: orders.filter((o) => o.status === 'cancelled').length,
        };
    }, [orders]);

    const filteredOrders = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return orders.filter((order) => {
            if (statusFilter !== 'all' && order.status !== statusFilter) return false;
            if (!q) return true;
            const itemTitles = order.items
                .map((it) => it.artwork_id?.title || it.artwork_snapshot?.title || '')
                .join(' ');
            const hay = [
                order.order_number,
                order._id,
                order.user_id?.name,
                order.user_id?.email,
                order.guest_email,
                order.depositor_name,
                order.shipping_address?.recipient,
                order.shipping_address?.phone,
                order.shipping_address?.address,
                itemTitles,
            ]
                .filter(Boolean)
                .join(' ')
                .toLowerCase();
            return hay.includes(q);
        });
    }, [orders, statusFilter, searchQuery]);

    const handleDownloadCsv = () => {
        if (filteredOrders.length === 0) {
            toast.error('내보낼 주문 내역이 없습니다.');
            return;
        }
        // CSV 수식 인젝션 방어 (=, +, -, @, 탭/개행 선행 문자 이스케이프)
        const escapeCell = (val: unknown) => {
            let str = String(val ?? '').replace(/\r?\n/g, ' ');
            if (/^[=+\-@\t\r]/.test(str)) {
                str = `'${str}`;
            }
            return `"${str.replace(/"/g, '""')}"`;
        };
        const headers = [
            '주문번호',
            '주문일시',
            '상태',
            '회원구분',
            '주문자/수령인',
            '이메일',
            '입금자명',
            '연락처',
            '작품목록',
            '결제금액(원)',
            '배송지',
            '운송사',
            '운송장번호',
            '취소사유',
        ];
        const rows = filteredOrders.map((o) => {
            const buyerName = o.user_id?.name || o.shipping_address?.recipient || '비회원';
            const buyerEmail = o.user_id?.email || o.guest_email || '';
            const titles = o.items
                .map(
                    (it) =>
                        `${it.artwork_id?.title || it.artwork_snapshot?.title || '삭제된 작품'}(${
                            it.type === 'rental' ? `렌탈 ${it.rental_months || 3}개월` : '구매'
                        })`
                )
                .join(' / ');
            const fullAddress = [
                o.shipping_address?.zipCode ? `(${o.shipping_address.zipCode})` : '',
                o.shipping_address?.address || '',
                o.shipping_address?.detailAddress || '',
            ]
                .filter(Boolean)
                .join(' ');
            return [
                o.order_number || o._id,
                new Date(o.createdAt).toLocaleString('ko-KR'),
                STATUS_LABELS[o.status] || o.status,
                o.user_id ? '회원' : '비회원',
                buyerName,
                buyerEmail,
                o.depositor_name,
                o.shipping_address?.phone || '',
                titles,
                o.total_amount,
                fullAddress,
                o.tracking_carrier || '',
                o.tracking_number || '',
                o.cancellation_reason || '',
            ]
                .map(escapeCell)
                .join(',');
        });
        const csvContent = '\uFEFF' + [headers.map(escapeCell).join(','), ...rows].join('\n');
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `artsfactory-orders-${new Date().toISOString().slice(0, 10)}.csv`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(url);
        toast.success(`${filteredOrders.length}건의 주문 내역을 CSV로 내려받았습니다.`);
    };

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-3">
                <h2 className="text-lg sm:text-xl font-bold text-gray-900">주문 관리 (입금 · 배송 · 운송장)</h2>
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={handleDownloadCsv}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-black text-white text-xs font-bold rounded-xl hover:bg-accent hover:text-charcoal transition-colors"
                    >
                        <Download className="w-3.5 h-3.5" /> 엑셀(CSV) 다운로드
                    </button>
                    <button type="button" onClick={loadOrders} className="text-sm font-bold underline hover:text-accent">
                        새로고침
                    </button>
                </div>
            </div>

            {/* 상태 필터 탭 + 검색 바 */}
            <div className="bg-white rounded-2xl border border-gray-100 p-4 flex flex-col lg:flex-row items-stretch lg:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-1.5">
                    {(
                        [
                            { id: 'all', label: `전체 (${statusCounts.all})` },
                            { id: 'pending_deposit', label: `입금 대기 (${statusCounts.pending_deposit})` },
                            { id: 'paid', label: `결제 완료 (${statusCounts.paid})` },
                            { id: 'shipping', label: `배송 중 (${statusCounts.shipping})` },
                            { id: 'completed', label: `완료 (${statusCounts.completed})` },
                            { id: 'cancelled', label: `취소 (${statusCounts.cancelled})` },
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
                        aria-label="주문번호, 주문자, 입금자, 작품명 검색"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="주문번호, 주문자, 입금자, 작품명..."
                        className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                    />
                </div>
            </div>

            {/* 모바일 카드 뷰 */}
            <div className="md:hidden bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100">
                {isLoading ? (
                    <div className="p-8 text-center text-sm text-gray-500">불러오는 중...</div>
                ) : filteredOrders.length === 0 ? (
                    <div className="p-8 text-center text-sm text-gray-600">조건에 맞는 주문 내역이 없습니다.</div>
                ) : (
                    filteredOrders.map((order) => (
                        <div key={`m-${order._id}`} className="p-4 space-y-2.5 text-xs">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-mono font-bold text-gray-900">
                                        {order.order_number || `#${order._id.substring(0, 8)}`}
                                    </div>
                                    <p className="text-gray-500 mt-0.5">{new Date(order.createdAt).toLocaleDateString('ko-KR')}</p>
                                </div>
                                <span className={`px-2 py-0.5 rounded text-[11px] font-bold whitespace-nowrap shrink-0 ${
                                    order.status === 'pending_deposit'
                                        ? 'bg-yellow-100 text-yellow-800'
                                        : order.status === 'paid' || order.status === 'completed'
                                        ? 'bg-green-100 text-green-700'
                                        : order.status === 'shipping'
                                        ? 'bg-blue-100 text-blue-700'
                                        : 'bg-gray-100 text-gray-700'
                                }`}>
                                    {STATUS_LABELS[order.status] || order.status}
                                </span>
                            </div>
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-bold text-sm text-gray-900">
                                        {order.items[0]?.artwork_id?.title || order.items[0]?.artwork_snapshot?.title || '삭제된 작품'}
                                        {order.items.length > 1 && ` 외 ${order.items.length - 1}건`}
                                    </p>
                                    <p className="text-gray-600 mt-0.5">
                                        {!order.user_id && <span className="mr-1 px-1 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-black">비회원</span>}
                                        {order.user_id?.name || order.shipping_address?.recipient || '비회원 고객'} · 입금자 {order.depositor_name}
                                    </p>
                                    {order.tracking_number && (
                                        <p className="text-gray-600 font-mono mt-0.5">
                                            {order.tracking_carrier || '자사 아트물류'} · {order.tracking_number}
                                        </p>
                                    )}
                                </div>
                                <span className="font-black text-sm text-black whitespace-nowrap tabular-nums shrink-0">
                                    {order.total_amount.toLocaleString()}원
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setDetailOrder(order)}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-700 font-bold hover:bg-gray-200"
                                >
                                    <Eye className="w-3.5 h-3.5" /> 상세
                                </button>
                                <div className="flex flex-wrap items-center gap-1.5">
                                    {order.status === 'pending_deposit' && (
                                        <>
                                            <button
                                                type="button"
                                                disabled={busyId === order._id}
                                                onClick={() => handleConfirmDeposit(order._id)}
                                                className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 disabled:opacity-40 inline-flex items-center gap-1"
                                            >
                                                {busyId === order._id && <Loader2 className="w-3 h-3 animate-spin" />}
                                                입금 확인
                                            </button>
                                            <button
                                                type="button"
                                                disabled={busyId === order._id}
                                                onClick={() => handleStatusChange(order._id, 'cancelled')}
                                                className="px-2.5 py-1.5 bg-gray-100 text-gray-700 text-xs font-bold rounded-lg hover:bg-red-50 hover:text-red-600 disabled:opacity-40"
                                            >
                                                취소
                                            </button>
                                        </>
                                    )}
                                    {order.status !== 'pending_deposit' && order.status !== 'cancelled' && (
                                        <select
                                            aria-label="주문 상태 변경"
                                            disabled={busyId === order._id}
                                            value={order.status}
                                            onChange={(e) => handleStatusChange(order._id, e.target.value as OrderItem['status'])}
                                            className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white font-semibold disabled:opacity-40"
                                        >
                                            <option value="paid">결제 완료</option>
                                            <option value="shipping">배송 중</option>
                                            <option value="completed">완료</option>
                                            <option value="cancelled">취소됨</option>
                                        </select>
                                    )}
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
                            <th className="px-5 py-4">주문번호/일시</th>
                            <th className="px-5 py-4">주문자/배송지</th>
                            <th className="px-5 py-4">상품</th>
                            <th className="px-5 py-4">금액</th>
                            <th className="px-5 py-4">운송장/배송</th>
                            <th className="px-5 py-4">상태</th>
                            <th className="px-5 py-4">관리</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {isLoading ? (
                            <tr><td colSpan={7} className="px-6 py-8 text-center text-gray-500">불러오는 중...</td></tr>
                        ) : filteredOrders.length === 0 ? (
                            <tr><td colSpan={7} className="px-6 py-8 text-center text-gray-600">조건에 맞는 주문 내역이 없습니다.</td></tr>
                        ) : (
                            filteredOrders.map((order) => (
                                <tr key={order._id} className="hover:bg-gray-50/50 align-top">
                                    <td className="px-5 py-4">
                                        <div className="font-mono text-xs font-bold text-gray-800">
                                            {order.order_number || `#${order._id.substring(0, 8)}`}
                                        </div>
                                        <div className="text-xs text-gray-600 mt-0.5">
                                            {new Date(order.createdAt).toLocaleDateString('ko-KR')}
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => setDetailOrder(order)}
                                            className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-bold text-gray-600 hover:text-black underline"
                                        >
                                            <Eye className="w-3 h-3" /> 상세 보기
                                        </button>
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="font-bold text-sm flex items-center gap-1.5">
                                            {!order.user_id && (
                                                <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-700 text-[10px] font-black">
                                                    비회원
                                                </span>
                                            )}
                                            <span>{order.user_id?.name || order.shipping_address?.recipient || '비회원 고객'}</span>
                                        </div>
                                        <div className="text-xs text-blue-700">입금자: {order.depositor_name}</div>
                                        {order.shipping_address?.phone && (
                                            <div className="text-xs text-gray-600">{order.shipping_address.phone}</div>
                                        )}
                                        {order.shipping_address?.address && (
                                            <div
                                                className="text-xs text-gray-600 mt-1 max-w-[210px] truncate"
                                                title={`${order.shipping_address.address} ${order.shipping_address.detailAddress || ''}`}
                                            >
                                                {order.shipping_address.address} {order.shipping_address.detailAddress}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="text-sm font-medium">
                                            {order.items[0]?.artwork_id?.title || order.items[0]?.artwork_snapshot?.title || '삭제된 작품'}
                                            {order.items.length > 1 && ` 외 ${order.items.length - 1}건`}
                                        </div>
                                        <div className="text-xs text-gray-600">
                                            {order.items[0]?.type === 'rental'
                                                ? `렌탈 (${order.items[0]?.rental_months || 3}개월)`
                                                : '구매'}
                                        </div>
                                    </td>
                                    <td className="px-5 py-4 font-bold whitespace-nowrap">
                                        {order.total_amount.toLocaleString()}원
                                    </td>
                                    <td className="px-5 py-4">
                                        {editingTrackingId === order._id ? (
                                            <div className="space-y-1.5 min-w-[170px]">
                                                <input
                                                    type="text"
                                                    aria-label="운송사 또는 전담팀"
                                                    placeholder="운송사 (예: 자사 아트물류)"
                                                    value={trackingForm.carrier}
                                                    onChange={(e) => setTrackingForm({ ...trackingForm, carrier: e.target.value })}
                                                    className="w-full px-2 py-1 text-xs border border-gray-300 rounded-md"
                                                />
                                                <input
                                                    type="text"
                                                    aria-label="운송장 번호"
                                                    placeholder="운송장/배차번호"
                                                    value={trackingForm.number}
                                                    onChange={(e) => setTrackingForm({ ...trackingForm, number: e.target.value })}
                                                    className="w-full px-2 py-1 text-xs border border-gray-300 rounded-md"
                                                />
                                                <div className="flex gap-1">
                                                    <button
                                                        type="button"
                                                        disabled={busyId === order._id}
                                                        onClick={() => handleSaveTracking(order._id)}
                                                        className="px-2 py-1 bg-black text-white rounded text-xs font-bold inline-flex items-center gap-1 disabled:opacity-40"
                                                    >
                                                        <Check className="w-3 h-3" /> 저장
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setEditingTrackingId(null)}
                                                        className="px-2 py-1 bg-gray-100 text-gray-700 rounded text-xs font-bold"
                                                    >
                                                        취소
                                                    </button>
                                                </div>
                                            </div>
                                        ) : (
                                            <div className="space-y-1">
                                                {order.tracking_number ? (
                                                    <div className="text-xs">
                                                        <p className="font-bold text-gray-800">{order.tracking_carrier || '자사 아트물류'}</p>
                                                        <p className="font-mono text-gray-600">{order.tracking_number}</p>
                                                    </div>
                                                ) : (
                                                    <span className="text-xs text-gray-500">미등록</span>
                                                )}
                                                {order.status !== 'cancelled' && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setEditingTrackingId(order._id);
                                                            setTrackingForm({
                                                                carrier: order.tracking_carrier || '자사 아트물류',
                                                                number: order.tracking_number || '',
                                                            });
                                                        }}
                                                        className="inline-flex items-center gap-1 text-xs font-bold text-gray-700 hover:text-black underline"
                                                    >
                                                        <Truck className="w-3 h-3" />
                                                        {order.tracking_number ? '수정' : '운송장 입력'}
                                                    </button>
                                                )}
                                            </div>
                                        )}
                                    </td>
                                    <td className="px-5 py-4">
                                        <span className={`px-2.5 py-1 rounded text-xs font-bold whitespace-nowrap ${
                                            order.status === 'pending_deposit'
                                                ? 'bg-yellow-100 text-yellow-800'
                                                : order.status === 'paid' || order.status === 'completed'
                                                ? 'bg-green-100 text-green-700'
                                                : order.status === 'shipping'
                                                ? 'bg-blue-100 text-blue-700'
                                                : 'bg-gray-100 text-gray-700'
                                        }`}>
                                            {STATUS_LABELS[order.status] || order.status}
                                        </span>
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="flex items-center gap-2">
                                            {order.status === 'pending_deposit' && (
                                                <>
                                                    <button
                                                        type="button"
                                                        disabled={busyId === order._id}
                                                        onClick={() => handleConfirmDeposit(order._id)}
                                                        className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap disabled:opacity-40 inline-flex items-center gap-1"
                                                    >
                                                        {busyId === order._id && <Loader2 className="w-3 h-3 animate-spin" />}
                                                        입금 확인
                                                    </button>
                                                    <button
                                                        type="button"
                                                        disabled={busyId === order._id}
                                                        onClick={() => handleStatusChange(order._id, 'cancelled')}
                                                        className="px-2.5 py-1.5 bg-gray-100 text-gray-700 text-xs font-bold rounded-lg hover:bg-red-50 hover:text-red-600 transition-colors whitespace-nowrap disabled:opacity-40"
                                                    >
                                                        취소
                                                    </button>
                                                </>
                                            )}
                                            {order.status !== 'pending_deposit' && order.status !== 'cancelled' && (
                                                <select
                                                    aria-label="주문 상태 변경"
                                                    disabled={busyId === order._id}
                                                    value={order.status}
                                                    onChange={(e) =>
                                                        handleStatusChange(order._id, e.target.value as OrderItem['status'])
                                                    }
                                                    className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white font-semibold disabled:opacity-40"
                                                >
                                                    <option value="paid">결제 완료</option>
                                                    <option value="shipping">배송 중</option>
                                                    <option value="completed">완료</option>
                                                    <option value="cancelled">취소됨</option>
                                                </select>
                                            )}
                                            {order.status === 'cancelled' && (
                                                <span className="text-xs text-gray-500 font-medium">취소 완료</span>
                                            )}
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* 주문 상세 모달 (다건 품목 · 전체 주소 · 비회원 이메일 · 취소 사유 확인) */}
            {detailOrder && (
                <div
                    className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
                    onClick={closeDetailOrder}
                >
                    <div
                        ref={detailDialogRef}
                        tabIndex={-1}
                        role="dialog"
                        aria-modal="true"
                        aria-label="주문 상세"
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white rounded-3xl max-w-xl w-full p-6 sm:p-8 shadow-2xl space-y-5 max-h-[90dvh] overflow-y-auto overscroll-contain"
                    >
                        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
                            <div>
                                <span className="font-mono text-xs font-bold text-gray-500">
                                    {detailOrder.order_number || detailOrder._id}
                                </span>
                                <h3 className="text-xl font-bold text-gray-900 mt-0.5">
                                    주문 상세 ({detailOrder.items.length}점 · {STATUS_LABELS[detailOrder.status]})
                                </h3>
                            </div>
                            <button
                                type="button"
                                onClick={() => setDetailOrder(null)}
                                aria-label="닫기"
                                className="p-1.5 text-gray-400 hover:text-black rounded-lg"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="space-y-2 text-xs sm:text-sm">
                            <p>
                                <strong>주문자:</strong>{' '}
                                {detailOrder.user_id?.name || detailOrder.shipping_address?.recipient || '비회원'}{' '}
                                {!detailOrder.user_id && '(비회원)'}
                            </p>
                            <p>
                                <strong>이메일:</strong>{' '}
                                {detailOrder.user_id?.email || detailOrder.guest_email || '미입력'}
                            </p>
                            <p>
                                <strong>입금자명:</strong> {detailOrder.depositor_name}
                            </p>
                            <p>
                                <strong>연락처:</strong> {detailOrder.shipping_address?.phone || '-'}
                            </p>
                            <p>
                                <strong>전체 배송지:</strong>{' '}
                                {detailOrder.shipping_address?.zipCode ? `(${detailOrder.shipping_address.zipCode}) ` : ''}
                                {detailOrder.shipping_address?.address || '-'}{' '}
                                {detailOrder.shipping_address?.detailAddress || ''}
                            </p>
                            {detailOrder.cancellation_reason && (
                                <p className="text-red-700 bg-red-50 p-3 rounded-xl">
                                    <strong>취소 사유:</strong> {detailOrder.cancellation_reason}
                                </p>
                            )}
                        </div>

                        <div className="space-y-2 border-t border-gray-100 pt-4">
                            <h4 className="text-xs font-bold text-gray-500 uppercase">주문 작품 전체 목록</h4>
                            <div className="divide-y divide-gray-100 bg-gray-50 rounded-2xl px-4">
                                {detailOrder.items.map((it, idx) => (
                                    <div key={idx} className="py-3 flex items-center justify-between gap-3 text-sm">
                                        <div>
                                            <p className="font-bold text-gray-900">
                                                {it.artwork_id?.title || it.artwork_snapshot?.title || '삭제된 작품'}
                                            </p>
                                            <p className="text-xs text-gray-600">
                                                {it.type === 'rental'
                                                    ? `월 렌탈 (${it.rental_months || 3}개월 약정)`
                                                    : '원화 구매'}
                                            </p>
                                        </div>
                                        <span className="font-bold text-gray-900 whitespace-nowrap">
                                            {Number(it.price || 0).toLocaleString()}원
                                        </span>
                                    </div>
                                ))}
                            </div>
                            <div className="flex justify-between items-center pt-2 text-base font-black text-black">
                                <span>총 결제 금액</span>
                                <span>{detailOrder.total_amount.toLocaleString()}원</span>
                            </div>
                        </div>

                        <div className="flex justify-end">
                            <button
                                type="button"
                                onClick={() => setDetailOrder(null)}
                                className="px-6 py-2.5 bg-black text-white rounded-xl text-xs font-bold hover:bg-gray-800"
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
