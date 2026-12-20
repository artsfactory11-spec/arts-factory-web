'use client';

import React, { useEffect, useState } from 'react';
import { useCompare } from '@/context/CompareContext';
import { useWishlist } from '@/context/WishlistContext';
import { useCart } from '@/context/CartContext';
import { getArtworksByIds } from '@/app/actions/wishlist';
import { motion } from 'framer-motion';
import { ChevronLeft, X, Heart, Check, MessageSquare, ShoppingBag, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { useConfirm, useToast } from '@/components/common/UIProvider';

interface LiveCompareState {
    _id: string;
    price: number;
    rental_price: number;
    rental_status?: string;
}

const RENTAL_STATUS_LABEL: Record<string, string> = {
    rented: '렌탈 중',
    sold: '판매 완료',
    processing: '예약 · 상담 중',
    unavailable: '이용 불가',
};

export default function ComparePage() {
    const { compareList, removeFromCompare, clearCompare } = useCompare();
    const { isWished, toggle: toggleWish } = useWishlist();
    const { addItem, isInCart } = useCart();
    const confirm = useConfirm();
    const toast = useToast();
    const [liveMap, setLiveMap] = useState<Record<string, LiveCompareState>>({});
    const [liveLoaded, setLiveLoaded] = useState(false);

    const idsKey = compareList.map((a) => a._id).join(',');

    useEffect(() => {
        if (!idsKey) return;
        let active = true;
        const requestedIds = idsKey.split(',');
        getArtworksByIds(requestedIds)
            .then((res) => {
                if (!active || !res.success || !Array.isArray(res.artworks)) return;
                const next: Record<string, LiveCompareState> = {};
                for (const a of res.artworks as LiveCompareState[]) {
                    next[a._id] = a;
                }
                setLiveMap(next);
                setLiveLoaded(true);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [idsKey]);

    const handleSaveToWishlist = async (artworkId: string) => {
        const res = await toggleWish(artworkId);
        if (res.success) {
            toast.success(res.isWished ? '위시리스트에 저장했습니다.' : '위시리스트에서 제거했습니다.');
        } else {
            toast.error(res.error || '처리 중 오류가 발생했습니다.');
        }
    };

    const handleClearCompare = async () => {
        const ok = await confirm({
            title: '비교 목록 전체 비우기',
            message: `비교 중인 ${compareList.length}점의 작품을 모두 비우시겠습니까?`,
            confirmText: '모두 비우기',
            danger: true,
        });
        if (ok) clearCompare();
    };

    const bulkInquiryItems = compareList
        .map((art) => `${art.title} (${art.artist_name})`)
        .join(', ');

    if (compareList.length === 0) {
        return (
            <main className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center">
                <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-8 text-gray-400">
                    <X size={40} strokeWidth={1.5} />
                </div>
                <h1 className="text-3xl font-serif text-black mb-4">비교할 작품이 없습니다.</h1>
                <p className="text-gray-600 mb-10 text-sm sm:text-base">갤러리에서 관심 있는 작품을 최대 4점까지 담아 비교해 보세요.</p>
                <Link
                    href="/gallery"
                    className="px-10 py-4 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                >
                    갤러리로 돌아가기
                </Link>
            </main>
        );
    }

    const gridColsClass =
        compareList.length === 1
            ? 'grid-cols-1 max-w-md mx-auto'
            : compareList.length === 2
            ? 'grid-cols-1 md:grid-cols-2'
            : compareList.length === 3
            ? 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3'
            : 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4';

    return (
        <main className="min-h-screen bg-white pt-8 sm:pt-10 pb-28 px-6 lg:px-12">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between md:items-end gap-6 mb-12 pb-8 border-b border-gray-100">
                    <div className="space-y-3">
                        <Link
                            href="/gallery"
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-black transition-colors"
                        >
                            <ChevronLeft size={14} /> 갤러리로 돌아가기
                        </Link>
                        <h1 className="text-4xl sm:text-5xl font-serif font-light tracking-tight">작품 비교하기</h1>
                        <p className="text-gray-600 text-sm sm:text-base">선택한 {compareList.length}점의 작품 사양과 가격을 한눈에 비교해 보세요.</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Link
                            href={`/inquiry?type=rental&items=${encodeURIComponent(bulkInquiryItems)}`}
                            className="inline-flex items-center gap-2 px-6 py-3 rounded-full bg-black text-white text-xs sm:text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                        >
                            <MessageSquare className="w-4 h-4" />
                            비교 작품 일괄 상담 문의
                        </Link>
                        <button
                            type="button"
                            onClick={handleClearCompare}
                            className="text-xs font-bold text-red-500 hover:text-red-600 px-3 py-2 rounded-full border border-red-100 hover:bg-red-50 transition-colors"
                        >
                            목록 전체 비우기
                        </button>
                    </div>
                </div>

                {/* Responsive Compare Grid */}
                <div className={`grid gap-8 items-start ${gridColsClass}`}>
                    {compareList.map((art) => {
                        const isSaved = isWished(art._id);
                        const live = liveMap[art._id];
                        const livePrice = live ? Number(live.price) || 0 : art.price;
                        const liveRentalPrice = live ? Number(live.rental_price) || 0 : art.rental_price || 0;
                        const liveStatus = live?.rental_status || 'available';
                        // 삭제·비승인 작품은 조회 결과에서 빠지므로(live 없음) 조회 완료 후에는 비가용 처리
                        const isMissing = liveLoaded && !live;
                        const isUnavailable = isMissing || Boolean(live && liveStatus !== 'available');
                        const unavailableLabel = isMissing
                            ? '등록 종료된 작품'
                            : RENTAL_STATUS_LABEL[liveStatus] || '현재 주문 불가';
                        return (
                            <motion.div
                                key={art._id}
                                initial={{ opacity: 0, y: 16 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="space-y-6 group"
                            >
                                {/* 원화 비율 보존 갤러리 매트 */}
                                <div className="relative aspect-[4/4] sm:aspect-[4/5] rounded-[28px] overflow-hidden bg-[#F7F6F3] border border-gray-100 p-4 shadow-sm group-hover:shadow-md transition-all">
                                    <Link href={`/artwork/${art._id}`} className="block relative w-full h-full">
                                        <Image
                                            src={art.firebase_image_url}
                                            alt={art.title}
                                            fill
                                            sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 25vw"
                                            className="object-contain"
                                        />
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => removeFromCompare(art._id)}
                                        title="비교 목록에서 제거"
                                        aria-label={`${art.title} 비교 목록에서 제거`}
                                        className="absolute top-3.5 right-3.5 w-9 h-9 bg-white/95 rounded-full flex items-center justify-center text-black hover:bg-black hover:text-white transition-all shadow-md"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>

                                {/* Basic Info */}
                                <div className="space-y-1.5">
                                    <div className="flex flex-wrap items-center gap-2">
                                        <span className="text-xs font-bold text-accent">{art.category}</span>
                                        {isUnavailable && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                                                <AlertCircle className="w-3 h-3" /> {unavailableLabel}
                                            </span>
                                        )}
                                    </div>
                                    <h3 className="text-xl sm:text-2xl font-serif tracking-tight">
                                        <Link href={`/artwork/${art._id}`} className="hover:text-accent transition-colors">
                                            {art.title}
                                        </Link>
                                    </h3>
                                    <p className="text-xs font-bold text-gray-600">{art.artist_name}</p>
                                </div>

                                {/* Specs Table */}
                                <div className="space-y-4 py-6 border-y border-gray-100">
                                    <div className="space-y-0.5">
                                        <p className="text-xs font-bold text-gray-500">재료 · 기법</p>
                                        <p className="text-sm font-medium text-gray-800">{art.material || '상세 페이지 참조'}</p>
                                    </div>
                                    <div className="space-y-0.5">
                                        <p className="text-xs font-bold text-gray-500">크기</p>
                                        <p className="text-sm font-medium text-gray-800">{art.size || '상세 페이지 참조'}</p>
                                    </div>
                                    <div className="space-y-0.5">
                                        <p className="text-xs font-bold text-gray-500">월 렌탈료</p>
                                        <p className="text-2xl font-black tracking-tight text-accent">
                                            {liveRentalPrice > 0 ? `₩ ${liveRentalPrice.toLocaleString()}` : '별도 문의'}
                                        </p>
                                    </div>
                                    <div className="space-y-0.5">
                                        <p className="text-xs font-bold text-gray-500">구매가</p>
                                        <p className="text-lg font-bold text-charcoal">
                                            {livePrice > 0 ? `₩ ${livePrice.toLocaleString()}` : '별도 문의'}
                                        </p>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex flex-col gap-2.5">
                                    <Link
                                        href={`/artwork/${art._id}`}
                                        className="w-full py-3.5 bg-black text-white rounded-full text-xs sm:text-sm font-bold text-center hover:bg-zinc-800 transition-colors"
                                    >
                                        작품 상세 보기
                                    </Link>
                                    {(livePrice > 0 || liveRentalPrice > 0) && (
                                        <button
                                            type="button"
                                            disabled={isUnavailable}
                                            onClick={() => {
                                                if (isUnavailable) return;
                                                const mode: 'purchase' | 'rental' =
                                                    liveRentalPrice > 0 ? 'rental' : 'purchase';
                                                const isNew = addItem({
                                                    artworkId: art._id,
                                                    title: art.title,
                                                    artistName: art.artist_name || '작가 미상',
                                                    imageUrl: art.firebase_image_url,
                                                    price: livePrice,
                                                    rentalPrice: liveRentalPrice,
                                                    type: mode,
                                                });
                                                toast.success(
                                                    isNew
                                                        ? `"${art.title}"을(를) 장바구니에 담았습니다.`
                                                        : '이미 장바구니에 담긴 작품입니다.'
                                                );
                                            }}
                                            className={`w-full py-3 border rounded-full flex items-center justify-center gap-2 transition-colors disabled:opacity-45 disabled:cursor-not-allowed ${
                                                isUnavailable
                                                    ? 'bg-gray-100 border-gray-200 text-gray-500'
                                                    : isInCart(art._id)
                                                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                                                    : 'border-gray-200 hover:bg-gray-50 text-charcoal'
                                            }`}
                                        >
                                            <ShoppingBag size={14} />
                                            <span className="text-xs font-bold">
                                                {isUnavailable
                                                    ? unavailableLabel
                                                    : isInCart(art._id)
                                                    ? '장바구니에 담김'
                                                    : '장바구니 담기'}
                                            </span>
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={() => handleSaveToWishlist(art._id)}
                                        className={`w-full py-3 border rounded-full flex items-center justify-center gap-2 transition-colors ${
                                            isSaved
                                                ? 'bg-accent text-charcoal border-accent'
                                                : 'border-gray-200 hover:bg-gray-50 text-charcoal'
                                        }`}
                                    >
                                        {isSaved ? <Check size={14} /> : <Heart size={14} className="text-accent" />}
                                        <span className="text-xs font-bold">
                                            {isSaved ? '위시리스트 저장됨' : '위시리스트에 저장'}
                                        </span>
                                    </button>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            </div>
        </main>
    );
}
