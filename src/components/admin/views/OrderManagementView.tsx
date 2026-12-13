'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import {
    getAdminOrders,
    confirmDeposit as confirmDepositAction,
    updateOrderStatus,
    updateOrderTracking,
} from '@/app/actions/order';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import { Truck, Check, Search, Download } from 'lucide-react';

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
        artwork_snapshot?: { title?: string };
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
    const toast = useToast();
    const confirm = useConfirm();
    const [orders, setOrders] = useState<OrderItem[]>([]);
    const [isLoading, setIsLoading] = useState(true);
    const [editingTrackingId, setEditingTrackingId] = useState<string | null>(null);
    const [trackingForm, setTrackingForm] = useState({ carrier: '', number: '' });
    const [statusFilter, setStatusFilter] = useState<'all' | OrderItem['status']>('all');
    const [searchQuery, setSearchQuery] = useState('');

    const loadOrders = useCallback(async () => {
        setIsLoading(true);
        const res = await getAdminOrders();
        if (res.success && Array.isArray(res.orders)) {
            setOrders(res.orders);
        }
        setIsLoading(false);
    }, []);

    useEffect(() => {
        let active = true;
        getAdminOrders().then((res) => {
            if (active && res.success && Array.isArray(res.orders)) {
                setOrders(res.orders);
            }
            if (active) setIsLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);

    const handleConfirmDeposit = async (orderId: string) => {
        const ok = await confirm({
            title: '입금 확인',
            message: '입금을 확인하시겠습니까? (결제 완료 및 작품 상태가 자동 반영됩니다)',
            confirmText: '입금 확인',
        });
        if (!ok) return;
        const res = await confirmDepositAction(orderId);
        if (res.success) {
            toast.success('입금 확인 처리되었습니다.');
            loadOrders();
        } else {
            toast.error(`처리 실패: ${res.error || '오류'}`);
        }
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
        const res = await updateOrderStatus(orderId, nextStatus);
        if (res.success) {
            toast.success(`주문 상태가 "${STATUS_LABELS[nextStatus]}"(으)로 변경되었습니다.`);
            loadOrders();
        } else {
            toast.error(`상태 변경 실패: ${res.error || '오류'}`);
        }
    };

    const handleSaveTracking = async (orderId: string) => {
        const res = await updateOrderTracking(orderId, {
            tracking_carrier: trackingForm.carrier,
            tracking_number: trackingForm.number,
        });
        if (res.success) {
            toast.success('운송장 정보가 저장되었습니다.');
            setEditingTrackingId(null);
            loadOrders();
        } else {
            toast.error(res.error || '운송장 저장에 실패했습니다.');
        }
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
        const escapeCell = (val: unknown) => {
            const str = String(val ?? '').replace(/\r?\n/g, ' ');
            return `"${str.replace(/"/g, '""')}"`;
        };
        const headers = [
            '주문번호',
            '주문일시',
            '상태',
            '회원구분',
            '주문자/수령인',
            '입금자명',
            '연락처',
            '작품목록',
            '결제금액(원)',
            '배송지',
            '운송사',
            '운송장번호',
        ];
        const rows = filteredOrders.map((o) => {
            const buyerName = o.user_id?.name || o.shipping_address?.recipient || '비회원';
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
                o.depositor_name,
                o.shipping_address?.phone || '',
                titles,
                o.total_amount,
                fullAddress,
                o.tracking_carrier || '',
                o.tracking_number || '',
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
                <h2 className="text-2xl font-serif font-bold">주문 관리 (입금 · 배송 · 운송장)</h2>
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
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="주문번호, 주문자, 입금자, 작품명..."
                        className="w-full pl-9 pr-3 py-2 text-xs border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                    />
                </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-100 overflow-x-auto">
                <table className="w-full text-left min-w-[880px]">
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
                                            {order.items[0]?.type === 'rental' ? '렌탈' : '구매'}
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
                                                        onClick={() => handleSaveTracking(order._id)}
                                                        className="px-2 py-1 bg-black text-white rounded text-xs font-bold inline-flex items-center gap-1"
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
                                                <button
                                                    type="button"
                                                    onClick={() => handleConfirmDeposit(order._id)}
                                                    className="px-3 py-1.5 bg-blue-600 text-white text-xs font-bold rounded-lg hover:bg-blue-700 transition-colors whitespace-nowrap"
                                                >
                                                    입금 확인
                                                </button>
                                            )}
                                            {order.status !== 'pending_deposit' && (
                                                <select
                                                    aria-label="주문 상태 변경"
                                                    value={order.status}
                                                    onChange={(e) =>
                                                        handleStatusChange(order._id, e.target.value as OrderItem['status'])
                                                    }
                                                    className="text-xs border border-gray-200 rounded-lg px-2 py-1.5 bg-white font-semibold"
                                                >
                                                    <option value="paid">결제 완료</option>
                                                    <option value="shipping">배송 중</option>
                                                    <option value="completed">완료</option>
                                                    <option value="cancelled">취소됨</option>
                                                </select>
                                            )}
                                            {order.status === 'pending_deposit' && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleStatusChange(order._id, 'cancelled')}
                                                    className="px-2.5 py-1.5 bg-gray-100 text-gray-700 text-xs font-bold rounded-lg hover:bg-red-50 hover:text-red-600 transition-colors whitespace-nowrap"
                                                >
                                                    취소
                                                </button>
                                            )}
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
