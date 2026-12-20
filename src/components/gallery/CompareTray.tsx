'use client';

import React from 'react';
import { usePathname } from 'next/navigation';
import { useCompare } from '@/context/CompareContext';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ArrowRight } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';

export default function CompareTray() {
    const pathname = usePathname();
    const { compareList, removeFromCompare, clearCompare } = useCompare();

    // 탐색 경로(/, /gallery, /artwork/*, /artists/*)에서만 노출 — 비교·결제·물류·로그인·관리자 등에서는 숨김
    const isBrowsingRoute =
        pathname === '/' ||
        pathname === '/gallery' ||
        pathname?.startsWith('/artwork/') ||
        pathname === '/artists' ||
        pathname?.startsWith('/artists/');

    if (!isBrowsingRoute) {
        return null;
    }

    return (
        <AnimatePresence>
            {compareList.length > 0 && (
                <motion.div
                    initial={{ y: 100, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    exit={{ y: 100, opacity: 0 }}
                    className="fixed bottom-[max(1rem,env(safe-area-inset-bottom))] sm:bottom-8 left-1/2 -translate-x-1/2 z-40 w-full max-w-4xl px-4 sm:px-6"
                >
                    <div className="bg-black/95 text-white rounded-[28px] sm:rounded-[40px] shadow-2xl overflow-hidden border border-white/10 backdrop-blur-xl">
                        <div className="px-4 sm:px-8 py-4 sm:py-5 flex items-center justify-between gap-3 sm:gap-6">
                            {/* Selected Count & Info */}
                            <div className="flex items-center gap-3 sm:gap-5 shrink-0">
                                <div className="w-10 h-10 sm:w-12 sm:h-12 bg-accent rounded-full flex items-center justify-center text-black font-black italic shadow-lg shadow-accent/20">
                                    {compareList.length}
                                </div>
                                <div className="hidden sm:block">
                                    <p className="text-sm font-bold tracking-tight">작품 비교하기</p>
                                    <p className="text-xs text-gray-400 uppercase tracking-widest font-black">최대 4작품</p>
                                </div>
                            </div>

                            {/* Artworks List */}
                            <div className="flex-grow flex gap-3 overflow-x-auto no-scrollbar py-2">
                                {compareList.map((art) => (
                                    <motion.div
                                        key={art._id}
                                        layout
                                        initial={{ scale: 0.8, opacity: 0 }}
                                        animate={{ scale: 1, opacity: 1 }}
                                        className="relative group shrink-0"
                                    >
                                        <div className="w-12 h-12 sm:w-16 sm:h-16 rounded-xl sm:rounded-2xl overflow-hidden border border-white/10 bg-white/5">
                                            <Image
                                                src={art.firebase_image_url}
                                                alt={art.title}
                                                width={64}
                                                height={64}
                                                className="w-full h-full object-cover"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => removeFromCompare(art._id)}
                                            className="absolute -top-2 -right-2 w-6 h-6 bg-red-500 text-white rounded-full flex items-center justify-center opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100 transition-all"
                                            title="삭제"
                                            aria-label={`${art.title} 비교 목록에서 제거`}
                                        >
                                            <X size={12} />
                                        </button>
                                    </motion.div>
                                ))}
                            </div>

                            {/* Actions */}
                            <div className="flex items-center gap-2 sm:gap-4 shrink-0">
                                <button
                                    type="button"
                                    onClick={clearCompare}
                                    className="text-xs font-bold text-gray-400 hover:text-white transition-colors px-2 py-1"
                                >
                                    초기화
                                </button>
                                {compareList.length >= 2 ? (
                                    <Link
                                        href="/gallery/compare"
                                        className="flex items-center gap-2 px-4 sm:px-7 py-3 sm:py-3.5 rounded-full text-xs font-black tracking-wider bg-white text-black hover:bg-gray-100 active:scale-95 transition-all shadow-xl"
                                    >
                                        비교하기
                                        <ArrowRight className="w-3.5 h-3.5" />
                                    </Link>
                                ) : (
                                    <button
                                        type="button"
                                        disabled
                                        title="작품 2점 이상을 선택하면 비교 화면으로 이동할 수 있습니다"
                                        className="flex items-center gap-2 px-4 sm:px-6 py-3 sm:py-3.5 rounded-full text-xs font-black tracking-wider bg-white/10 text-white/60 cursor-not-allowed"
                                    >
                                        <span className="sm:hidden">{compareList.length}/2 선택</span>
                                        <span className="hidden sm:inline">2점 이상 선택 시 비교</span>
                                    </button>
                                )}
                            </div>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    );
}
