'use client';

import React, { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useCart } from '@/context/CartContext';
import { getArtworksByIds } from '@/app/actions/wishlist';
import { useConfirm } from '@/components/common/UIProvider';
import { Trash2, ShoppingBag, ArrowRight, MessageSquare, AlertCircle } from 'lucide-react';

interface LiveArtworkState {
    _id: string;
    price: number;
    rental_price: number;
    rental_status?: string;
}

export default function CartPage() {
    const { items, hydrated, removeItem, updateItemType, updateRentalMonths, syncPrices, clearCart } = useCart();
    const confirm = useConfirm();
    const [unavailableIds, setUnavailableIds] = useState<Set<string>>(new Set());

    const idsKey = items.map((i) => i.artworkId).join(',');

    // 실시간 재고·가격 재검증
    useEffect(() => {
        if (!idsKey) return;
        let active = true;
        const requestedIds = idsKey.split(',');
        getArtworksByIds(requestedIds)
            .then((res) => {
                if (!active || !res.success || !Array.isArray(res.artworks)) return;
                const liveMap = new Map(
                    (res.artworks as LiveArtworkState[]).map((a) => [a._id, a])
                );
                const bad = new Set<string>();
                const priceMap: Record<string, { price: number; rentalPrice: number }> = {};

                for (const id of requestedIds) {
                    const live = liveMap.get(id);
                    if (!live || (live.rental_status && live.rental_status !== 'available')) {
                        bad.add(id);
                    } else {
                        priceMap[id] = {
                            price: Number(live.price) || 0,
                            rentalPrice: Number(live.rental_price) || 0,
                        };
                    }
                }
                setUnavailableIds(bad);
                if (Object.keys(priceMap).length > 0) {
                    syncPrices(priceMap);
                }
            })
            .catch(() => {});

        return () => {
            active = false;
        };
    }, [idsKey, syncPrices]);

    const handleClearCart = async () => {
        const ok = await confirm({
            title: '장바구니 비우기',
            message: `장바구니에 담긴 ${items.length}점의 작품을 모두 비우시겠습니까?`,
            confirmText: '모두 비우기',
            danger: true,
        });
        if (ok) clearCart();
    };

    const purchaseSubtotal = items
        .filter((item) => item.type === 'purchase')
        .reduce((sum, item) => sum + (Number(item.price) || 0), 0);
    const rentalSubtotal = items
        .filter((item) => item.type === 'rental')
        .reduce((sum, item) => sum + (Number(item.rentalPrice) || 0), 0);
    const totalAmount = purchaseSubtotal + rentalSubtotal;

    const hasPurchase = items.some((item) => item.type === 'purchase');
    const hasRental = items.some((item) => item.type === 'rental');
    const hasUnavailable = items.some((item) => unavailableIds.has(item.artworkId));
    const hasInvalidPrice = items.some((item) => {
        const unit = item.type === 'purchase' ? item.price : item.rentalPrice;
        return !unit || unit <= 0;
    });
    const cannotCheckout = hasInvalidPrice || hasUnavailable;

    const bulkInquiryItemsParam = items
        .map((item) => `${item.title} (${item.artistName} · ${item.type === 'rental' ? `렌탈 ${item.rentalMonths}개월` : '구매'})`)
        .join(', ');

    return (
        <main className="min-h-screen bg-white pt-6 sm:pt-10 pb-36 lg:pb-28 px-6 lg:px-12">
            <div className="max-w-6xl mx-auto">
                <header className="mb-12 flex flex-col sm:flex-row sm:items-end justify-between gap-4 border-b border-black pb-6">
                    <div>
                        <span className="text-accent font-black tracking-[0.25em] text-xs uppercase block mb-2">
                            MULTI-ARTWORK ORDER
                        </span>
                        <h1 className="text-3xl sm:text-5xl font-serif text-black">장바구니</h1>
                        <p className="text-sm text-gray-600 mt-2">
                            회원가입 없이도 여러 작품을 한 번에 담아 무통장 입금 주문·렌탈 신청을 진행하실 수 있습니다.
                        </p>
                    </div>
                    {hydrated && items.length > 0 && (
                        <button
                            type="button"
                            onClick={handleClearCart}
                            className="text-xs font-bold text-gray-500 hover:text-red-600 underline self-start sm:self-auto"
                        >
                            장바구니 비우기
                        </button>
                    )}
                </header>

                {!hydrated ? (
                    <div className="min-h-[45vh] flex flex-col items-center justify-center text-center py-12">
                        <div className="w-10 h-10 border-4 border-gray-200 border-t-black rounded-full animate-spin mb-4" />
                        <p className="text-sm text-gray-500 font-medium">장바구니를 불러오는 중...</p>
                    </div>
                ) : items.length === 0 ? (
                    <div className="min-h-[45vh] flex flex-col items-center justify-center text-center py-12">
                        <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6">
                            <ShoppingBag className="w-9 h-9 text-gray-400" />
                        </div>
                        <h2 className="text-2xl font-serif text-black mb-3">장바구니가 비어 있습니다.</h2>
                        <p className="text-sm text-gray-600 mb-8 max-w-md">
                            갤러리에서 마음에 드는 작품을 장바구니에 담으면 여러 작품을 한 번의 주문으로 신청하실 수 있습니다.
                        </p>
                        <div className="flex flex-wrap justify-center gap-3">
                            <Link
                                href="/gallery"
                                className="px-8 py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                            >
                                작품 둘러보기
                            </Link>
                            <Link
                                href="/orders/track"
                                className="px-8 py-3.5 border border-gray-300 text-charcoal rounded-full text-sm font-bold hover:border-black transition-colors"
                            >
                                비회원 주문 조회
                            </Link>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-10 lg:gap-12">
                        {/* 담긴 작품 목록 */}
                        <div className="lg:col-span-2 space-y-4">
                            {items.map((item) => {
                                const unitPrice = item.type === 'purchase' ? item.price : item.rentalPrice;
                                const isUnavailable = unavailableIds.has(item.artworkId);
                                const canPurchase = (item.price || 0) > 0;
                                const canRental = (item.rentalPrice || 0) > 0;
                                return (
                                    <div
                                        key={item.artworkId}
                                        className={`flex flex-row gap-3.5 sm:gap-5 p-4 sm:p-5 bg-white border rounded-3xl shadow-sm ${
                                            isUnavailable ? 'border-red-200 bg-red-50/30' : 'border-gray-100'
                                        }`}
                                    >
                                        <Link
                                            href={`/artwork/${item.artworkId}`}
                                            className="w-24 h-24 sm:w-32 sm:h-32 relative rounded-2xl overflow-hidden bg-[#F7F6F3] shrink-0 p-2 sm:p-2.5"
                                        >
                                            {item.imageUrl && (
                                                <div className="relative w-full h-full">
                                                    <Image
                                                        src={item.imageUrl}
                                                        alt={item.title}
                                                        fill
                                                        sizes="(max-width: 640px) 96px, 128px"
                                                        className="object-contain"
                                                    />
                                                </div>
                                            )}
                                        </Link>

                                        <div className="flex-1 flex flex-col justify-between gap-4">
                                            <div className="flex justify-between items-start gap-3">
                                                <div>
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Link
                                                            href={`/artwork/${item.artworkId}`}
                                                            className="text-lg font-serif font-bold text-black hover:text-accent transition-colors"
                                                        >
                                                            {item.title}
                                                        </Link>
                                                        {isUnavailable && (
                                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                                                                <AlertCircle className="w-3 h-3" /> 현재 주문 불가
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-gray-600 font-medium mt-0.5">{item.artistName}</p>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => removeItem(item.artworkId)}
                                                    aria-label={`${item.title} 삭제`}
                                                    className="p-2 text-gray-500 hover:text-red-500 rounded-full hover:bg-red-50 transition-colors"
                                                >
                                                    <Trash2 className="w-4 h-4" />
                                                </button>
                                            </div>

                                            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-gray-100">
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <div className="inline-flex rounded-full bg-gray-100 p-0.5">
                                                        <button
                                                            type="button"
                                                            disabled={!canPurchase}
                                                            onClick={() => updateItemType(item.artworkId, 'purchase')}
                                                            className={`px-3 py-1 rounded-full text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                                                item.type === 'purchase'
                                                                    ? 'bg-black text-white'
                                                                    : 'text-gray-600 hover:text-black'
                                                            }`}
                                                        >
                                                            구매
                                                        </button>
                                                        <button
                                                            type="button"
                                                            disabled={!canRental}
                                                            onClick={() => updateItemType(item.artworkId, 'rental')}
                                                            className={`px-3 py-1 rounded-full text-xs font-bold transition-colors disabled:opacity-40 disabled:cursor-not-allowed ${
                                                                item.type === 'rental'
                                                                    ? 'bg-[#C5A059] text-charcoal'
                                                                    : 'text-gray-600 hover:text-black'
                                                            }`}
                                                        >
                                                            렌탈
                                                        </button>
                                                    </div>

                                                    {item.type === 'rental' && (
                                                        <select
                                                            aria-label="렌탈 약정 기간"
                                                            value={item.rentalMonths}
                                                            onChange={(e) =>
                                                                updateRentalMonths(
                                                                    item.artworkId,
                                                                    Number(e.target.value) as 3 | 6 | 12
                                                                )
                                                            }
                                                            className="text-xs font-bold border border-gray-200 rounded-full px-3 py-1 bg-white"
                                                        >
                                                            <option value={3}>3개월 약정</option>
                                                            <option value={6}>6개월 약정</option>
                                                            <option value={12}>12개월 약정</option>
                                                        </select>
                                                    )}
                                                </div>

                                                <div className="text-right">
                                                    <span className="text-[11px] text-gray-500 block">
                                                        {item.type === 'rental' ? '초회(1개월) 렌탈료' : '구매가'}
                                                    </span>
                                                    <span className="text-lg font-black text-black">
                                                        {unitPrice > 0 ? `₩ ${unitPrice.toLocaleString()}` : '별도 문의'}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>

                        {/* 합계 및 주문 진행 */}
                        <div className="lg:col-span-1">
                            <div className="sticky top-28 bg-gray-900 text-white rounded-[32px] p-7 sm:p-8 space-y-6 shadow-xl">
                                <div>
                                    <span className="text-xs font-black tracking-[0.2em] text-accent uppercase block mb-4">
                                        주문 요약 ({items.length}점)
                                    </span>
                                    <div className="flex justify-between items-baseline border-b border-white/10 pb-4">
                                        <span className="text-sm text-gray-300">
                                            {hasRental ? '초회 입금 예정 합계' : '총 입금 예정 금액'}
                                        </span>
                                        <span className="text-2xl sm:text-3xl font-black text-accent tabular-nums">
                                            ₩ {totalAmount.toLocaleString()}
                                        </span>
                                    </div>
                                    {(hasPurchase && hasRental) && (
                                        <div className="mt-3 pt-3 border-t border-white/10 space-y-1.5 text-xs">
                                            <div className="flex justify-between text-gray-300">
                                                <span>구매 작품 소계</span>
                                                <span className="font-mono font-bold">₩ {purchaseSubtotal.toLocaleString()}</span>
                                            </div>
                                            <div className="flex justify-between text-gray-300">
                                                <span>렌탈 첫 달 선납 소계</span>
                                                <span className="font-mono font-bold">₩ {rentalSubtotal.toLocaleString()}</span>
                                            </div>
                                            <div className="flex justify-between text-accent font-bold">
                                                <span>2개월차~ 월 정기 렌탈료</span>
                                                <span className="font-mono">월 ₩ {rentalSubtotal.toLocaleString()}</span>
                                            </div>
                                        </div>
                                    )}
                                    <p className="text-xs text-gray-300 mt-3 leading-relaxed">
                                        무통장 입금 · 세금계산서 발행 지원.{' '}
                                        {hasRental
                                            ? '렌탈 작품은 첫 달 요금 선납 후 월 정기 결제로 진행됩니다.'
                                            : '입금 확인 후 전담팀이 안전한 배송·설치 일정을 안내해 드립니다.'}
                                    </p>
                                </div>

                                {hasUnavailable && (
                                    <p className="text-xs text-red-200 bg-red-950/60 border border-red-500/40 rounded-xl p-3">
                                        이미 예약·렌탈·판매 완료된 작품이 포함되어 있습니다. 해당 작품을 삭제한 뒤 주문을 진행해 주세요.
                                    </p>
                                )}

                                {hasInvalidPrice && (
                                    <p className="text-xs text-amber-300 bg-amber-950/60 border border-amber-500/30 rounded-xl p-3">
                                        가격이 &lsquo;별도 문의&rsquo;인 작품이 포함되어 있습니다. 해당 작품을 제외하거나 일괄 상담 문의를 이용해 주세요.
                                    </p>
                                )}

                                <div className="space-y-3">
                                    <Link
                                        href={cannotCheckout ? '#' : '/checkout?mode=cart'}
                                        onClick={(e) => {
                                            if (cannotCheckout) e.preventDefault();
                                        }}
                                        className={`w-full py-4 rounded-full font-black text-sm flex items-center justify-center gap-2 transition-colors ${
                                            cannotCheckout
                                                ? 'bg-gray-700 text-gray-400 cursor-not-allowed'
                                                : 'bg-white text-black hover:bg-accent hover:text-charcoal'
                                        }`}
                                    >
                                        <span>{items.length}점 일괄 주문·렌탈 신청</span>
                                        <ArrowRight className="w-4 h-4" />
                                    </Link>
                                    <Link
                                        href={`/inquiry?type=${hasRental ? 'rental' : 'purchase'}&items=${encodeURIComponent(bulkInquiryItemsParam)}`}
                                        className="w-full py-3.5 rounded-full bg-white/10 text-white hover:bg-white/20 font-bold text-xs flex items-center justify-center gap-2 transition-colors"
                                    >
                                        <MessageSquare className="w-4 h-4" />
                                        담은 작품 큐레이터 일괄 상담 문의
                                    </Link>
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            {/* 모바일 하단 고정 결제 CTA 바 */}
            {hydrated && items.length > 0 && (
                <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#121212]/95 backdrop-blur-md text-white border-t border-white/10 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl">
                    <div className="flex items-center justify-between gap-3">
                        <div className="min-w-0">
                            <span className="text-[11px] font-bold text-gray-300 block">
                                {hasRental ? '초회 입금 예정' : '총 입금 예정'} ({items.length}점)
                            </span>
                            <span className="text-lg font-black text-accent tabular-nums">
                                ₩ {totalAmount.toLocaleString()}
                            </span>
                        </div>
                        <Link
                            href={cannotCheckout ? '#' : '/checkout?mode=cart'}
                            onClick={(e) => {
                                if (cannotCheckout) e.preventDefault();
                            }}
                            className={`px-5 py-3 rounded-full text-xs font-black shrink-0 inline-flex items-center gap-1.5 transition-colors ${
                                cannotCheckout
                                    ? 'bg-gray-700 text-gray-300 cursor-not-allowed'
                                    : 'bg-white text-black hover:bg-accent hover:text-charcoal'
                            }`}
                        >
                            <span>일괄 주문·렌탈 신청</span>
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>
                </div>
            )}
        </main>
    );
}
