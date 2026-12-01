'use client';

import React, { useState } from 'react';
import { useCompare } from '@/context/CompareContext';
import { motion } from 'framer-motion';
import { ChevronLeft, X, Heart, Check } from 'lucide-react';
import Link from 'next/link';
import Image from 'next/image';
import { toggleWishlist } from '@/app/actions/wishlist';
import { useSession } from 'next-auth/react';

export default function ComparePage() {
    const { compareList, removeFromCompare, clearCompare } = useCompare();
    const { data: session } = useSession();
    const [savedIds, setSavedIds] = useState<Record<string, boolean>>({});
    const [notice, setNotice] = useState<string | null>(null);

    const handleSaveToWishlist = async (artworkId: string) => {
        if (!session) {
            setNotice('위시리스트에 저장하려면 먼저 로그인해 주세요.');
            setTimeout(() => setNotice(null), 3000);
            return;
        }
        const res = await toggleWishlist(artworkId);
        if (res.success) {
            setSavedIds((prev) => ({ ...prev, [artworkId]: Boolean(res.isWished) }));
            setNotice(res.isWished ? '위시리스트에 저장했습니다.' : '위시리스트에서 제거했습니다.');
            setTimeout(() => setNotice(null), 2500);
        } else {
            setNotice(res.error || '처리 중 오류가 발생했습니다.');
            setTimeout(() => setNotice(null), 3000);
        }
    };

    if (compareList.length === 0) {
        return (
            <main className="min-h-screen bg-white flex flex-col items-center justify-center p-6 text-center">
                <div className="w-24 h-24 bg-gray-50 rounded-full flex items-center justify-center mb-10 text-gray-400">
                    <X size={48} strokeWidth={1} />
                </div>
                <h1 className="text-3xl sm:text-4xl font-serif font-light italic mb-6">비교할 작품이 없습니다.</h1>
                <p className="text-gray-600 font-serif italic mb-12">갤러리에서 관심 있는 작품을 선택하여 비교해보세요.</p>
                <Link
                    href="/gallery"
                    className="px-12 py-5 bg-black text-white rounded-full text-xs font-black uppercase tracking-widest hover:scale-105 transition-transform"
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
        <main className="min-h-screen bg-white pt-16 pb-40 px-6 lg:px-12">
            <div className="max-w-7xl mx-auto">
                {/* Header */}
                <div className="flex flex-col md:flex-row justify-between md:items-end gap-8 mb-16 pb-10 border-b border-gray-100">
                    <div className="space-y-4">
                        <Link
                            href="/gallery"
                            className="inline-flex items-center gap-2 text-xs font-black uppercase tracking-widest text-gray-600 hover:text-black transition-colors"
                        >
                            <ChevronLeft size={14} /> 갤러리로 돌아가기
                        </Link>
                        <h1 className="text-4xl sm:text-6xl font-serif font-light italic tracking-tighter">Compare Series</h1>
                        <p className="text-gray-600 font-serif text-lg">엄선된 작품들의 가치와 사양을 한눈에 비교해 보세요.</p>
                    </div>
                    <button
                        type="button"
                        onClick={clearCompare}
                        className="self-start md:self-auto text-xs font-black uppercase tracking-widest text-red-500 hover:text-red-600 transition-colors border-b border-red-100 pb-1"
                    >
                        비교 목록 전체 비우기
                    </button>
                </div>

                {notice && (
                    <div className="mb-8 p-4 rounded-2xl bg-gray-900 text-white text-sm font-medium text-center">
                        {notice}
                    </div>
                )}

                {/* Responsive Compare Grid */}
                <div className={`grid gap-10 items-start ${gridColsClass}`}>
                    {compareList.map((art) => {
                        const isSaved = Boolean(savedIds[art._id]);
                        return (
                            <motion.div
                                key={art._id}
                                initial={{ opacity: 0, y: 20 }}
                                animate={{ opacity: 1, y: 0 }}
                                className="space-y-8 group"
                            >
                                {/* Image Section */}
                                <div className="relative aspect-[3/4] rounded-[32px] overflow-hidden bg-gray-50 shadow-xl group-hover:-translate-y-2 transition-transform duration-500">
                                    <Image
                                        src={art.firebase_image_url}
                                        alt={art.title}
                                        fill
                                        className="object-cover"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => removeFromCompare(art._id)}
                                        title="비교 목록에서 제거"
                                        aria-label="비교 목록에서 제거"
                                        className="absolute top-4 right-4 w-10 h-10 bg-white/90 backdrop-blur-md rounded-full flex items-center justify-center text-black hover:bg-black hover:text-white transition-all shadow-xl"
                                    >
                                        <X size={16} />
                                    </button>
                                </div>

                                {/* Basic Info */}
                                <div className="space-y-2">
                                    <span className="text-xs font-black uppercase tracking-[0.25em] text-accent">{art.category}</span>
                                    <h3 className="text-2xl sm:text-3xl font-serif italic tracking-tight">{art.title}</h3>
                                    <p className="text-xs font-black uppercase tracking-widest text-gray-600">{art.artist_name}</p>
                                </div>

                                {/* Specs Table */}
                                <div className="space-y-6 py-8 border-y border-gray-100">
                                    <div className="space-y-1">
                                        <p className="text-xs font-black uppercase tracking-widest text-gray-500">재료/기법</p>
                                        <p className="text-sm text-gray-700">{art.material || 'Mixed Media'}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-xs font-black uppercase tracking-widest text-gray-500">크기</p>
                                        <p className="text-sm text-gray-700">{art.size || '상세 페이지 참조'}</p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-xs font-black uppercase tracking-widest text-gray-500">월 렌탈료</p>
                                        <p className="text-2xl font-black tracking-tighter">
                                            {art.rental_price ? `₩ ${art.rental_price.toLocaleString()}` : '별도 문의'}
                                        </p>
                                    </div>
                                    <div className="space-y-1">
                                        <p className="text-xs font-black uppercase tracking-widest text-gray-500">구매가</p>
                                        <p className="text-lg font-medium text-gray-700">₩ {art.price.toLocaleString()}</p>
                                    </div>
                                </div>

                                {/* Actions */}
                                <div className="flex flex-col gap-3">
                                    <Link
                                        href={`/artwork/${art._id}`}
                                        className="w-full py-4 bg-black text-white rounded-full text-xs sm:text-sm font-black uppercase tracking-widest text-center hover:bg-zinc-800 transition-colors shadow-xl"
                                    >
                                        상세 보기
                                    </Link>
                                    <button
                                        type="button"
                                        onClick={() => handleSaveToWishlist(art._id)}
                                        className={`w-full py-3.5 border rounded-full flex items-center justify-center gap-2 transition-colors ${
                                            isSaved
                                                ? 'bg-accent text-white border-accent'
                                                : 'border-gray-200 hover:bg-gray-50 text-charcoal'
                                        }`}
                                    >
                                        {isSaved ? <Check size={14} /> : <Heart size={14} className="text-accent" />}
                                        <span className="text-xs font-black uppercase tracking-wider">
                                            {isSaved ? '위시리스트 저장됨' : '위시리스트 저장'}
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
