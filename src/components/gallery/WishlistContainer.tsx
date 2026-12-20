'use client';

import { useEffect, useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, ShoppingBag, Heart, ChevronRight, LogIn, Plus } from 'lucide-react';
import { getArtworksByIds } from '@/app/actions/wishlist';
import { useGuestWishlistIds } from '@/lib/guest-wishlist';
import { useWishlist } from '@/context/WishlistContext';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/components/common/UIProvider';

interface WishlistItem {
    _id: string;
    title: string;
    artist_id?: {
        _id: string;
        name: string;
    } | null;
    firebase_image_url: string;
    price: number;
    rental_price: number;
    category: string;
    rental_status?: string;
}

export default function WishlistContainer({
    initialWishlist,
    isGuest = false,
}: {
    initialWishlist: WishlistItem[];
    isGuest?: boolean;
}) {
    const toast = useToast();
    const { addItem, isInCart } = useCart();
    const { toggle: toggleWish } = useWishlist();
    const guestIds = useGuestWishlistIds();
    const [wishlist, setWishlist] = useState<WishlistItem[]>(initialWishlist);
    const [prevInitialWishlist, setPrevInitialWishlist] = useState<WishlistItem[]>(initialWishlist);
    const [guestLoading, setGuestLoading] = useState<boolean>(isGuest);
    const [isRemoving, setIsRemoving] = useState<string | null>(null);

    // 로그인 직후 비회원 위시리스트 병합(router.refresh)으로 도착한 최신 SSR 목록 동기화
    if (!isGuest && prevInitialWishlist !== initialWishlist) {
        setPrevInitialWishlist(initialWishlist);
        setWishlist(initialWishlist);
    }

    const guestIdsKey = guestIds.join(',');

    useEffect(() => {
        if (!isGuest) return;
        let active = true;
        if (!guestIdsKey) {
            Promise.resolve().then(() => {
                if (active) {
                    setWishlist([]);
                    setGuestLoading(false);
                }
            });
            return () => {
                active = false;
            };
        }
        getArtworksByIds(guestIdsKey.split(','))
            .then((res) => {
                if (!active) return;
                if (res.success && Array.isArray(res.artworks)) {
                    setWishlist(res.artworks as WishlistItem[]);
                }
                setGuestLoading(false);
            })
            .catch(() => {
                if (active) setGuestLoading(false);
            });
        return () => {
            active = false;
        };
    }, [isGuest, guestIdsKey]);

    const totals = wishlist.reduce(
        (acc, item) => ({
            purchase: acc.purchase + (item.price || 0),
            rental: acc.rental + (item.rental_price || 0),
        }),
        { purchase: 0, rental: 0 }
    );

    const handleRemove = async (id: string) => {
        setIsRemoving(id);
        const res = await toggleWish(id);
        if (res.success) {
            if (!res.isWished) {
                setWishlist((prev) => prev.filter((item) => item._id !== id));
                toast.success('위시리스트에서 제외했습니다.');
            }
        } else {
            toast.error(res.error || '위시리스트 삭제에 실패했습니다.');
        }
        setIsRemoving(null);
    };

    const handleAddToCart = (item: WishlistItem, mode: 'purchase' | 'rental') => {
        if (item.rental_status && item.rental_status !== 'available') {
            toast.error('현재 예약·렌탈 중이거나 판매 완료된 작품입니다.');
            return;
        }
        addItem({
            artworkId: item._id,
            title: item.title,
            artistName: item.artist_id?.name || '작가 미상',
            imageUrl: item.firebase_image_url,
            price: item.price || 0,
            rentalPrice: item.rental_price || 0,
            type: mode,
            rentalMonths: 3,
        });
        toast.success(`"${item.title}"을(를) 장바구니(${mode === 'rental' ? '렌탈' : '구매'})에 담았습니다.`);
    };

    const bulkInquiryItemsParam = wishlist
        .map((item) => `${item.title}${item.artist_id?.name ? ` (${item.artist_id.name})` : ''}`)
        .join(', ');
    const bulkInquiryHref = `/inquiry?type=rental&items=${encodeURIComponent(bulkInquiryItemsParam)}`;

    if (guestLoading) {
        return (
            <div className="min-h-[40vh] flex items-center justify-center text-sm text-gray-500">
                위시리스트를 불러오는 중입니다...
            </div>
        );
    }

    if (wishlist.length === 0) {
        return (
            <div className="min-h-[50vh] flex flex-col items-center justify-center text-center px-6">
                <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6">
                    <Heart className="w-9 h-9 text-gray-400" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-serif text-black mb-3">위시리스트가 비어 있습니다.</h2>
                <p className="text-gray-600 mb-8 max-w-sm text-sm sm:text-base">
                    회원가입 없이도 마음에 드는 작품에 하트를 눌러 모아보고, 장바구니 담기나 일괄 상담 문의를 하실 수 있습니다.
                </p>
                <Link
                    href="/gallery"
                    className="px-9 py-4 bg-black text-white rounded-full font-bold text-sm hover:bg-accent hover:text-charcoal transition-all duration-300"
                >
                    작품 보러가기
                </Link>
            </div>
        );
    }

    return (
        <div className="space-y-8">
            {isGuest && (
                <div className="bg-surface/80 border border-gray-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs sm:text-sm text-charcoal">
                        현재 브라우저에 임시 보관 중입니다. 회원가입 없이 바로 일괄 문의·장바구니 주문이 가능하며, 로그인하시면 계정으로 자동 저장됩니다.
                    </p>
                    <Link
                        href="/login?callbackUrl=/gallery/wishlist"
                        className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 bg-white border border-gray-300 rounded-full text-xs font-bold text-charcoal hover:border-black transition-colors self-start sm:self-auto"
                    >
                        <LogIn className="w-3.5 h-3.5" /> 로그인하여 계정에 저장
                    </Link>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 lg:gap-16">
                {/* Wishlist Items */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="flex justify-between items-end border-b border-black pb-4">
                        <h2 className="text-sm font-black text-charcoal">찜한 작품 ({wishlist.length}점)</h2>
                    </div>

                    <div className="space-y-5">
                        <AnimatePresence mode="popLayout">
                            {wishlist.map((item) => {
                                const available = !item.rental_status || item.rental_status === 'available';
                                const inCart = isInCart(item._id);
                                return (
                                    <motion.div
                                        key={item._id}
                                        layout
                                        initial={{ opacity: 0, y: 16 }}
                                        animate={{ opacity: 1, y: 0 }}
                                        exit={{ opacity: 0, x: -20 }}
                                        className="group flex flex-col sm:flex-row gap-6 p-5 sm:p-6 bg-white border border-gray-100 rounded-[28px] hover:shadow-xl hover:shadow-gray-100 transition-all duration-500 relative"
                                    >
                                        <Link
                                            href={`/artwork/${item._id}`}
                                            className="w-full sm:w-40 aspect-[4/4] sm:aspect-[4/5] relative rounded-2xl overflow-hidden bg-[#F7F6F3] shrink-0 p-3"
                                        >
                                            <div className="relative w-full h-full">
                                                <Image
                                                    src={item.firebase_image_url}
                                                    alt={item.title}
                                                    fill
                                                    sizes="(max-width: 640px) 100vw, 160px"
                                                    className="object-contain group-hover:scale-105 transition-transform duration-500"
                                                />
                                            </div>
                                        </Link>

                                        <div className="flex-grow flex flex-col justify-between py-1">
                                            <div>
                                                <div className="flex justify-between items-start mb-1.5">
                                                    <span className="text-xs font-bold text-accent">{item.category}</span>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleRemove(item._id)}
                                                        disabled={isRemoving === item._id}
                                                        className="text-gray-500 hover:text-red-500 transition-colors p-2 rounded-full hover:bg-red-50"
                                                        title="위시리스트에서 삭제"
                                                        aria-label={`${item.title} 위시리스트에서 삭제`}
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                </div>
                                                <h3 className="text-xl sm:text-2xl font-serif text-black mb-1">
                                                    <Link href={`/artwork/${item._id}`} className="hover:text-accent transition-colors">
                                                        {item.title}
                                                    </Link>
                                                </h3>
                                                <p className="text-xs text-gray-600 font-bold">{item.artist_id?.name || '작가 미상'}</p>
                                            </div>

                                            <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                                                <div className="flex flex-wrap gap-x-8 gap-y-2">
                                                    <div className="space-y-0.5">
                                                        <span className="text-xs text-gray-500 font-bold block">구매가</span>
                                                        <span className="text-base sm:text-lg font-bold text-gray-800">
                                                            {(item.price || 0) > 0 ? `₩ ${item.price.toLocaleString()}` : '별도 문의'}
                                                        </span>
                                                    </div>
                                                    <div className="space-y-0.5">
                                                        <span className="text-xs text-accent font-bold block">월 렌탈료</span>
                                                        <span className="text-base sm:text-lg font-black text-black">
                                                            {(item.rental_price || 0) > 0 ? `₩ ${item.rental_price.toLocaleString()}` : '별도 문의'}
                                                        </span>
                                                    </div>
                                                </div>

                                                {available ? (
                                                    <div className="flex flex-wrap gap-2">
                                                        {(item.rental_price || 0) > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleAddToCart(item, 'rental')}
                                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-[#C5A059]/20 text-charcoal hover:bg-[#C5A059] transition-colors"
                                                            >
                                                                <Plus className="w-3.5 h-3.5" />
                                                                {inCart ? '렌탈로 담기' : '렌탈 장바구니'}
                                                            </button>
                                                        )}
                                                        {(item.price || 0) > 0 && (
                                                            <button
                                                                type="button"
                                                                onClick={() => handleAddToCart(item, 'purchase')}
                                                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold bg-gray-100 text-charcoal hover:bg-black hover:text-white transition-colors"
                                                            >
                                                                <Plus className="w-3.5 h-3.5" />
                                                                구매 장바구니
                                                            </button>
                                                        )}
                                                    </div>
                                                ) : (
                                                    <span className="text-xs font-bold text-gray-500">현재 주문 불가</span>
                                                )}
                                            </div>
                                        </div>
                                    </motion.div>
                                );
                            })}
                        </AnimatePresence>
                    </div>
                </div>

                {/* Price Summary (Sidebar) */}
                <div className="lg:col-span-1">
                    <div className="sticky top-28 space-y-6">
                        <div className="bg-gray-900 rounded-[36px] p-8 sm:p-9 text-white relative overflow-hidden shadow-2xl">
                            <div className="relative z-10 space-y-6">
                                <div>
                                    <h3 className="text-xs font-black tracking-[0.25em] text-accent uppercase mb-6">선택 작품 합계</h3>
                                    <div className="space-y-5">
                                        <div className="flex justify-between items-end border-b border-white/10 pb-4">
                                            <span className="text-xs sm:text-sm font-medium text-gray-300">구매 합계</span>
                                            <span className="text-xl font-bold text-white">₩ {totals.purchase.toLocaleString()}</span>
                                        </div>
                                        <div className="flex justify-between items-end">
                                            <span className="text-xs sm:text-sm font-black text-white">월 렌탈 합계</span>
                                            <span className="text-2xl sm:text-3xl font-black text-accent tracking-tight">₩ {totals.rental.toLocaleString()}</span>
                                        </div>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <Link
                                        href={bulkInquiryHref}
                                        className="w-full py-4 bg-white text-black rounded-full font-black text-sm flex items-center justify-center gap-2.5 hover:bg-accent hover:text-charcoal transition-all duration-300 group"
                                    >
                                        <ShoppingBag className="w-4 h-4" />
                                        <span>찜한 작품 {wishlist.length}점 일괄 상담 문의</span>
                                        <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const eligible = wishlist.filter(
                                                (art) =>
                                                    (!art.rental_status || art.rental_status === 'available') &&
                                                    ((art.price || 0) > 0 || (art.rental_price || 0) > 0)
                                            );
                                            if (eligible.length === 0) {
                                                toast.info('바로 주문 가능한 작품이 없습니다. 일괄 상담 문의를 이용해 주세요.');
                                                return;
                                            }
                                            let addedCount = 0;
                                            for (const art of eligible) {
                                                const mode: 'purchase' | 'rental' = (art.rental_price || 0) > 0 ? 'rental' : 'purchase';
                                                const isNew = addItem({
                                                    artworkId: art._id,
                                                    title: art.title,
                                                    artistName: art.artist_id?.name || '작가 미상',
                                                    imageUrl: art.firebase_image_url,
                                                    price: art.price || 0,
                                                    rentalPrice: art.rental_price || 0,
                                                    type: mode,
                                                });
                                                if (isNew) addedCount += 1;
                                            }
                                            toast.success(
                                                addedCount > 0
                                                    ? `주문 가능한 ${addedCount}점을 장바구니에 담았습니다.`
                                                    : '주문 가능한 작품이 이미 장바구니에 담겨 있습니다.'
                                            );
                                        }}
                                        className="w-full py-3.5 bg-[#C5A059] text-charcoal rounded-full font-bold text-xs flex items-center justify-center gap-1.5 hover:bg-[#b58e44] transition-colors"
                                    >
                                        <Plus className="w-3.5 h-3.5" />
                                        주문 가능 작품 전체 장바구니 담기
                                    </button>
                                    <Link
                                        href="/cart"
                                        className="w-full py-3.5 bg-white/10 text-white rounded-full font-bold text-xs flex items-center justify-center gap-2 hover:bg-white/20 transition-colors"
                                    >
                                        장바구니 확인 및 일괄 주문하기
                                    </Link>
                                </div>

                                <p className="text-xs text-gray-300 text-center leading-relaxed">
                                    일괄 문의 클릭 시 찜한 {wishlist.length}점의 작품 목록이 문의 내용에 자동으로 채워집니다.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
