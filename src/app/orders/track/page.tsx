'use client';

import React, { useState, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { lookupGuestOrder, cancelGuestPendingOrder } from '@/app/actions/order';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import { Search, Copy, Check, Truck, XCircle, Package } from 'lucide-react';

interface TrackedOrder {
    _id: string;
    order_number: string;
    is_guest?: boolean;
    status: 'pending_deposit' | 'paid' | 'shipping' | 'completed' | 'cancelled';
    total_amount: number;
    depositor_name: string;
    tracking_carrier?: string;
    tracking_number?: string;
    cancellation_reason?: string;
    shipping_address?: {
        recipient?: string;
        phone?: string;
        address?: string;
        detailAddress?: string;
        zipCode?: string;
    };
    bank_info?: {
        bankName?: string;
        accountNumber?: string;
        accountHolder?: string;
    };
    items: {
        artwork_id?: { _id?: string; title?: string; firebase_image_url?: string } | null;
        artwork_snapshot?: { title?: string; artist_name?: string; image_url?: string };
        type: 'purchase' | 'rental';
        rental_months?: number;
        price: number;
    }[];
    createdAt: string;
}

const ORDER_STATUS_LABEL: Record<string, string> = {
    pending_deposit: '입금 대기',
    paid: '결제 완료',
    shipping: '배송 중',
    completed: '배송 완료',
    cancelled: '취소됨',
};

function OrderTrackContent() {
    const searchParams = useSearchParams();
    const toast = useToast();
    const confirm = useConfirm();

    const [orderNumber, setOrderNumber] = useState(searchParams.get('orderNumber') || '');
    const [phone, setPhone] = useState('');
    const [verifiedPhone, setVerifiedPhone] = useState('');
    const [loading, setLoading] = useState(false);
    const [cancelling, setCancelling] = useState(false);
    const [error, setError] = useState('');
    const [order, setOrder] = useState<TrackedOrder | null>(null);
    const [copiedAccount, setCopiedAccount] = useState(false);

    const handleSearch = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        const res = await lookupGuestOrder(orderNumber, phone);
        if (res.success && res.order) {
            setOrder(res.order as TrackedOrder);
            setVerifiedPhone(phone);
        } else {
            setOrder(null);
            setVerifiedPhone('');
            setError(res.error || '주문을 찾을 수 없습니다.');
        }
        setLoading(false);
    };

    const handleCopyAccount = async () => {
        if (!order?.bank_info?.accountNumber) return;
        try {
            await navigator.clipboard.writeText(order.bank_info.accountNumber);
            setCopiedAccount(true);
            toast.success('입금 계좌번호가 복사되었습니다.');
            setTimeout(() => setCopiedAccount(false), 2000);
        } catch {
            // ignore
        }
    };

    const handleCancelOrder = async () => {
        if (!order) return;
        const ok = await confirm({
            title: '주문 취소',
            message: '입금 전 주문을 취소하시겠습니까? 취소 후에는 작품 예약이 해제됩니다.',
            confirmText: '주문 취소',
            danger: true,
        });
        if (!ok) return;

        setCancelling(true);
        const res = await cancelGuestPendingOrder(order.order_number, verifiedPhone || phone);
        if (res.success) {
            toast.success('주문이 정상적으로 취소되었습니다.');
            setOrder({ ...order, status: 'cancelled', cancellation_reason: '비회원 고객 직접 취소 (입금 전)' });
        } else {
            toast.error(res.error || '주문 취소에 실패했습니다.');
        }
        setCancelling(false);
    };

    return (
        <main className="min-h-screen bg-[#F4F1EE] pt-10 sm:pt-14 pb-28 px-6">
            <div className="max-w-2xl mx-auto space-y-8">
                <div className="text-center space-y-3">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase block">
                        GUEST ORDER TRACKING
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-serif text-charcoal">비회원 주문 조회</h1>
                    <p className="text-sm text-gray-600">
                        주문 접수 시 발급된 <strong>주문번호</strong>와 <strong>주문자 연락처</strong>로 입금·배송 현황을 바로 확인하세요.
                    </p>
                </div>

                <form
                    onSubmit={handleSearch}
                    className="bg-white rounded-[32px] p-6 sm:p-8 shadow-sm border border-gray-100 space-y-5"
                >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="track-order-no" className="block text-xs font-bold text-gray-700 mb-1.5">
                                주문번호 *
                            </label>
                            <input
                                id="track-order-no"
                                type="text"
                                required
                                value={orderNumber}
                                onChange={(e) => setOrderNumber(e.target.value)}
                                placeholder="예: AF-20261213-XXXXXXXX"
                                className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm font-mono focus:outline-none focus:border-black"
                            />
                        </div>
                        <div>
                            <label htmlFor="track-order-phone" className="block text-xs font-bold text-gray-700 mb-1.5">
                                주문자 연락처 *
                            </label>
                            <input
                                id="track-order-phone"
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
                        {loading ? '조회 중...' : '주문 내역 조회하기'}
                    </button>

                    <div className="flex flex-wrap justify-between items-center gap-2 pt-2 text-xs text-gray-500">
                        <Link href="/logistics/track" className="hover:text-black underline">
                            아트물류 견적 조회 바로가기
                        </Link>
                        <Link href="/login?callbackUrl=/mypage" className="hover:text-black underline">
                            회원이신가요? 마이페이지 로그인
                        </Link>
                    </div>
                    <p className="text-[11px] text-gray-500 bg-gray-50 rounded-xl p-3 leading-relaxed">
                        주문번호를 분실하셨나요? 고객센터(<strong>062-224-0801</strong>) 또는{' '}
                        <Link href="/inquiry" className="underline font-bold text-charcoal">
                            1:1 문의
                        </Link>
                        로 주문자 성함과 연락처를 알려주시면 신속히 확인해 드립니다.
                    </p>
                </form>

                {order && (
                    <div className="bg-white rounded-[32px] p-6 sm:p-8 shadow-sm border border-gray-100 space-y-6">
                        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-gray-100 pb-5">
                            <div>
                                <div className="flex items-center gap-2 mb-1">
                                    <span className="font-mono text-xs font-bold text-gray-600">{order.order_number}</span>
                                    <span
                                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold ${
                                            order.status === 'pending_deposit'
                                                ? 'bg-amber-100 text-amber-800'
                                                : order.status === 'cancelled'
                                                ? 'bg-gray-100 text-gray-600'
                                                : 'bg-emerald-100 text-emerald-800'
                                        }`}
                                    >
                                        {ORDER_STATUS_LABEL[order.status] || order.status}
                                    </span>
                                </div>
                                <p className="text-xs text-gray-500">
                                    접수일: {new Date(order.createdAt).toLocaleString('ko-KR')}
                                </p>
                            </div>
                            <div className="text-right">
                                <span className="text-xs text-gray-500 block">총 결제 예정 금액</span>
                                <span className="text-2xl font-serif font-bold text-charcoal">
                                    ₩ {order.total_amount.toLocaleString()}
                                </span>
                            </div>
                        </div>

                        {/* 작품 목록 */}
                        <div className="space-y-3">
                            {order.items.map((item, idx) => {
                                const imgUrl = item.artwork_id?.firebase_image_url || item.artwork_snapshot?.image_url;
                                const title = item.artwork_id?.title || item.artwork_snapshot?.title || '작품 정보';
                                return (
                                    <div key={idx} className="flex items-center gap-4 p-3 rounded-2xl bg-gray-50">
                                        {imgUrl ? (
                                            <div className="w-16 h-16 rounded-xl overflow-hidden relative bg-white p-1 shrink-0">
                                                <Image src={imgUrl} alt={title} fill className="object-contain" />
                                            </div>
                                        ) : (
                                            <div className="w-16 h-16 rounded-xl bg-gray-200 flex items-center justify-center shrink-0">
                                                <Package className="w-5 h-5 text-gray-400" />
                                            </div>
                                        )}
                                        <div className="flex-1 min-w-0">
                                            <p className="font-bold text-sm text-charcoal truncate">{title}</p>
                                            <p className="text-xs text-gray-600">
                                                {item.type === 'rental' ? `렌탈 (${item.rental_months || 3}개월 약정)` : '소장 구매'} · ₩ {item.price.toLocaleString()}
                                            </p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* 배송지 정보 */}
                        {order.shipping_address?.address && (
                            <div className="p-4 rounded-2xl bg-gray-50 text-xs text-gray-700 space-y-1">
                                <span className="font-bold text-gray-500 block">배송지 정보</span>
                                <p className="font-bold text-charcoal">
                                    수령인: {order.shipping_address.recipient || '-'}
                                </p>
                                <p>
                                    ({order.shipping_address.zipCode || '-'}) {order.shipping_address.address}{' '}
                                    {order.shipping_address.detailAddress || ''}
                                </p>
                            </div>
                        )}

                        {/* 운송장 */}
                        {order.tracking_number && (
                            <div className="p-4 rounded-2xl bg-blue-50 border border-blue-100 flex items-center gap-3 text-sm text-blue-900">
                                <Truck className="w-5 h-5 shrink-0" />
                                <div>
                                    <p className="font-bold">{order.tracking_carrier || '자사 아트물류'}</p>
                                    <p className="text-xs font-mono">운송장/배차번호: {order.tracking_number}</p>
                                </div>
                            </div>
                        )}

                        {/* 입금 대기 계좌 & 취소 */}
                        {order.status === 'pending_deposit' && order.bank_info && (
                            <div className="p-5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div>
                                        <span className="text-xs font-bold text-amber-900 block">무통장 입금 계좌</span>
                                        <p className="text-sm font-bold text-charcoal mt-0.5">
                                            {order.bank_info.bankName} {order.bank_info.accountNumber} (예금주: {order.bank_info.accountHolder})
                                        </p>
                                        <p className="text-xs text-gray-600 mt-0.5">입금자명: {order.depositor_name}</p>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={handleCopyAccount}
                                        className="px-3.5 py-2 bg-white border border-amber-300 rounded-xl text-xs font-bold text-charcoal hover:bg-black hover:text-white transition-colors inline-flex items-center gap-1.5"
                                    >
                                        {copiedAccount ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                        {copiedAccount ? '복사됨' : '계좌 복사'}
                                    </button>
                                </div>
                                <div className="pt-2 border-t border-amber-200/70 flex justify-end">
                                    {order.is_guest !== true ? (
                                        <Link
                                            href="/login?callbackUrl=/mypage%23orders"
                                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-charcoal hover:underline"
                                        >
                                            회원 주문 취소는 마이페이지 로그인 후 진행해 주세요 →
                                        </Link>
                                    ) : (
                                        <button
                                            type="button"
                                            disabled={cancelling}
                                            onClick={handleCancelOrder}
                                            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-bold text-red-700 hover:bg-red-100 rounded-lg transition-colors disabled:opacity-50"
                                        >
                                            <XCircle className="w-3.5 h-3.5" />
                                            {cancelling ? '취소 중...' : '입금 전 주문 취소'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        )}

                        {order.status === 'cancelled' && order.cancellation_reason && (
                            <p className="text-xs text-gray-500 bg-gray-50 p-3 rounded-xl">
                                취소 사유: {order.cancellation_reason}
                            </p>
                        )}
                    </div>
                )}
            </div>
        </main>
    );
}

export default function OrderTrackPage() {
    return (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-sm text-gray-500">불러오는 중...</div>}>
            <OrderTrackContent />
        </Suspense>
    );
}
