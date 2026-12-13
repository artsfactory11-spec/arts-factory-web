'use client';

import { useState } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Trash2, ShoppingBag, Heart, ChevronRight } from 'lucide-react';
import { toggleWishlist } from '@/app/actions/wishlist';

interface WishlistItem {
    _id: string;
    title: string;
    artist_id: {
        _id: string;
        name: string;
    };
    firebase_image_url: string;
    price: number;
    rental_price: number;
    category: string;
}

export default function WishlistContainer({ initialWishlist }: { initialWishlist: WishlistItem[] }) {
    const [wishlist, setWishlist] = useState<WishlistItem[]>(initialWishlist);
    const [isRemoving, setIsRemoving] = useState<string | null>(null);

    const totals = wishlist.reduce((acc, item) => {
        return {
            purchase: acc.purchase + (item.price || 0),
            rental: acc.rental + (item.rental_price || 0)
        };
    }, { purchase: 0, rental: 0 });

    const handleRemove = async (id: string) => {
        setIsRemoving(id);
        const res = await toggleWishlist(id);
        if (res.success && !res.isWished) {
            setWishlist(prev => prev.filter(item => item._id !== id));
        }
        setIsRemoving(null);
    };

    const bulkInquiryItemsParam = wishlist
        .map((item) => `${item.title}${item.artist_id?.name ? ` (${item.artist_id.name})` : ''}`)
        .join(', ');
    const bulkInquiryHref = `/inquiry?type=rental&items=${encodeURIComponent(bulkInquiryItemsParam)}`;

    if (wishlist.length === 0) {
        return (
            <div className="min-h-[50vh] flex flex-col items-center justify-center text-center px-6">
                <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-6">
                    <Heart className="w-9 h-9 text-gray-400" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-serif text-black mb-3">위시리스트가 비어 있습니다.</h2>
                <p className="text-gray-600 mb-8 max-w-sm text-sm sm:text-base">마음에 드는 작품을 찜하여 나만의 컬렉션을 구성해 보세요.</p>
                <Link
                    href="/gallery"
                    className="px-9 py-4 bg-black text-white rounded-full font-bold text-sm hover:bg-accent transition-all duration-300"
                >
                    작품 보러가기
                </Link>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-12 lg:gap-16">
            {/* Wishlist Items */}
            <div className="lg:col-span-2 space-y-6">
                <div className="flex justify-between items-end border-b border-black pb-4">
                    <h2 className="text-sm font-black text-charcoal">찜한 작품 ({wishlist.length}점)</h2>
                </div>

                <div className="space-y-5">
                    <AnimatePresence mode="popLayout">
                        {wishlist.map((item) => (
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

                                    <div className="mt-5 flex flex-wrap gap-x-10 gap-y-3">
                                        <div className="space-y-0.5">
                                            <span className="text-xs text-gray-500 font-bold block">구매가</span>
                                            <span className="text-lg font-bold text-gray-800">
                                                {(item.price || 0) > 0 ? `₩ ${item.price.toLocaleString()}` : '별도 문의'}
                                            </span>
                                        </div>
                                        <div className="space-y-0.5">
                                            <span className="text-xs text-accent font-bold block">월 렌탈료</span>
                                            <span className="text-lg font-black text-black">
                                                {(item.rental_price || 0) > 0 ? `₩ ${item.rental_price.toLocaleString()}` : '별도 문의'}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </motion.div>
                        ))}
                    </AnimatePresence>
                </div>
            </div>

            {/* Price Summary (Sidebar) */}
            <div className="lg:col-span-1">
                <div className="sticky top-28 space-y-6">
                    <div className="bg-gray-900 rounded-[36px] p-8 sm:p-9 text-white relative overflow-hidden shadow-2xl">
                        <div className="relative z-10 space-y-8">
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

                            <Link
                                href={bulkInquiryHref}
                                className="w-full py-4 bg-white text-black rounded-full font-black text-sm flex items-center justify-center gap-2.5 hover:bg-accent hover:text-charcoal transition-all duration-300 group"
                            >
                                <ShoppingBag className="w-4 h-4" />
                                <span>선택 작품 {wishlist.length}점 일괄 상담 문의</span>
                                <ChevronRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" />
                            </Link>

                            <p className="text-xs text-gray-300 text-center leading-relaxed">
                                클릭 시 찜한 {wishlist.length}점의 작품 목록이 문의 내용에 자동으로 채워집니다.
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}
