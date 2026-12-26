'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, useScroll, useSpring } from 'framer-motion';
import {
    Rows3,
    GalleryHorizontal,
    ChevronLeft,
    ChevronRight,
    Maximize2,
    X,
} from 'lucide-react';

export interface MagazinePageItem {
    url: string;
    caption?: string;
}

interface ImageMagazineViewerProps {
    title: string;
    pages: MagazinePageItem[];
    defaultViewMode?: 'vertical' | 'slide';
}

export default function ImageMagazineViewer({
    title,
    pages,
    defaultViewMode = 'vertical',
}: ImageMagazineViewerProps) {
    const [viewMode, setViewMode] = useState<'vertical' | 'slide'>(defaultViewMode);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [lightboxIndex, setLightboxIndex] = useState<number | null>(null);
    const touchStartXRef = useRef<number | null>(null);
    const lightboxTouchStartXRef = useRef<number | null>(null);
    const filmstripRefs = useRef<(HTMLButtonElement | null)[]>([]);

    const { scrollYProgress } = useScroll();
    const scaleX = useSpring(scrollYProgress, {
        stiffness: 100,
        damping: 30,
        restDelta: 0.001,
    });

    const total = pages.length;
    const safeIndex = Math.min(Math.max(0, currentIndex), Math.max(0, total - 1));

    const goPrev = useCallback(() => {
        setCurrentIndex((prev) => (prev > 0 ? prev - 1 : prev));
    }, []);

    const goNext = useCallback(() => {
        setCurrentIndex((prev) => (prev < total - 1 ? prev + 1 : prev));
    }, [total]);

    const goLightboxPrev = useCallback(() => {
        setLightboxIndex((prev) => (prev !== null && prev > 0 ? prev - 1 : prev));
    }, []);

    const goLightboxNext = useCallback(() => {
        setLightboxIndex((prev) => (prev !== null && prev < total - 1 ? prev + 1 : prev));
    }, [total]);

    // 썸네일 필름스트립 현재 페이지 자동 스크롤
    useEffect(() => {
        if (viewMode !== 'slide') return;
        const btn = filmstripRefs.current[safeIndex];
        if (btn && typeof btn.scrollIntoView === 'function') {
            btn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
        }
    }, [safeIndex, viewMode]);

    // 키보드 내비게이션 (슬라이드 & 라이트박스)
    useEffect(() => {
        const handleKeyDown = (e: KeyboardEvent) => {
            const target = e.target as HTMLElement | null;
            if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;

            if (lightboxIndex !== null) {
                if (e.key === 'Escape') {
                    setLightboxIndex(null);
                } else if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    goLightboxPrev();
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    goLightboxNext();
                }
                return;
            }

            if (viewMode === 'slide') {
                if (e.key === 'ArrowLeft') {
                    e.preventDefault();
                    goPrev();
                } else if (e.key === 'ArrowRight') {
                    e.preventDefault();
                    goNext();
                }
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [lightboxIndex, viewMode, goPrev, goNext, goLightboxPrev, goLightboxNext]);

    // 라이트박스 열림 시 배경 스크롤 잠금
    useEffect(() => {
        if (lightboxIndex === null) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        return () => {
            document.body.style.overflow = prevOverflow;
        };
    }, [lightboxIndex]);

    if (total === 0) return null;

    const currentPage = pages[safeIndex];
    const progressPercent = total > 1 ? ((safeIndex + 1) / total) * 100 : 100;

    return (
        <div className="w-full space-y-6 sm:space-y-8">
            {/* 세로 연속 보기 전용 상단 스크롤 진행 바 */}
            {viewMode === 'vertical' && (
                <motion.div
                    className="fixed top-0 left-0 right-0 h-1 bg-black z-[100] origin-left"
                    style={{ scaleX }}
                />
            )}

            {/* 상단 보기 모드 전환 바 */}
            <div className="max-w-5xl mx-auto px-4 sm:px-6">
                <div className="flex flex-wrap items-center justify-between gap-3 bg-[#F7F6F3] border border-black/5 rounded-2xl p-2 sm:p-2.5">
                    <div className="inline-flex items-center gap-1 bg-white rounded-xl p-1 border border-black/5 shadow-xs">
                        <button
                            type="button"
                            aria-pressed={viewMode === 'vertical'}
                            onClick={() => setViewMode('vertical')}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all min-h-[36px] whitespace-nowrap ${
                                viewMode === 'vertical'
                                    ? 'bg-black text-white shadow-sm'
                                    : 'text-gray-600 hover:text-black hover:bg-gray-50'
                            }`}
                        >
                            <Rows3 className="w-3.5 h-3.5" />
                            <span>연속 보기</span>
                        </button>
                        <button
                            type="button"
                            aria-pressed={viewMode === 'slide'}
                            onClick={() => setViewMode('slide')}
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition-all min-h-[36px] whitespace-nowrap ${
                                viewMode === 'slide'
                                    ? 'bg-black text-white shadow-sm'
                                    : 'text-gray-600 hover:text-black hover:bg-gray-50'
                            }`}
                        >
                            <GalleryHorizontal className="w-3.5 h-3.5" />
                            <span>슬라이드 보기</span>
                        </button>
                    </div>

                    <div className="flex items-center gap-2 sm:gap-3 pr-1">
                        <span className="text-xs font-bold text-gray-700 tabular-nums whitespace-nowrap">
                            {viewMode === 'slide'
                                ? `${safeIndex + 1} / ${total}`
                                : `총 ${total}페이지`}
                        </span>
                        <button
                            type="button"
                            onClick={() => setLightboxIndex(viewMode === 'slide' ? safeIndex : 0)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-200 text-xs font-bold text-gray-800 hover:border-black hover:text-black transition-colors min-h-[36px] whitespace-nowrap"
                            aria-label="전체화면 크게 보기"
                        >
                            <Maximize2 className="w-3.5 h-3.5" />
                            <span>크게 보기</span>
                        </button>
                    </div>
                </div>
            </div>

            {/* 세로 연속 보기 */}
            {viewMode === 'vertical' ? (
                <div className="max-w-5xl mx-auto px-4 sm:px-6 space-y-4 sm:space-y-6">
                    {pages.map((page, idx) => (
                        <figure key={`${page.url}-${idx}`} className="group space-y-2">
                            <button
                                type="button"
                                onClick={() => setLightboxIndex(idx)}
                                className="relative block w-full overflow-hidden rounded-xl sm:rounded-2xl bg-[#F7F6F3] border border-black/5 shadow-sm hover:shadow-lg transition-shadow cursor-zoom-in text-left"
                                aria-label={`${idx + 1}페이지 크게 보기`}
                            >
                                {/* 원본 비율 유지 (잘림 없음) */}
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={page.url}
                                    alt={page.caption || `${title} — ${idx + 1}페이지`}
                                    loading={idx < 2 ? 'eager' : 'lazy'}
                                    decoding="async"
                                    className="w-full h-auto block select-none"
                                    draggable={false}
                                />
                                <span className="absolute top-3 right-3 px-2.5 py-1 rounded-full bg-black/55 backdrop-blur-sm text-white text-[11px] font-bold tabular-nums opacity-80 sm:opacity-0 sm:group-hover:opacity-100 transition-opacity">
                                    {idx + 1} / {total}
                                </span>
                            </button>
                            {page.caption && (
                                <figcaption className="text-xs sm:text-sm text-gray-600 text-center px-2 pt-1 leading-relaxed">
                                    {page.caption}
                                </figcaption>
                            )}
                        </figure>
                    ))}
                </div>
            ) : (
                /* 가로 슬라이드 보기 */
                <div className="max-w-6xl mx-auto px-4 sm:px-6 space-y-5">
                    <div
                        className="relative bg-[#F7F6F3] rounded-2xl sm:rounded-3xl border border-black/5 overflow-hidden shadow-md touch-pan-y"
                        onTouchStart={(e) => {
                            touchStartXRef.current = e.touches[0]?.clientX ?? null;
                        }}
                        onTouchEnd={(e) => {
                            const startX = touchStartXRef.current;
                            const endX = e.changedTouches[0]?.clientX;
                            touchStartXRef.current = null;
                            if (startX === null || endX === undefined) return;
                            const delta = endX - startX;
                            if (delta > 40) {
                                goPrev();
                            } else if (delta < -40) {
                                goNext();
                            }
                        }}
                    >
                        <button
                            type="button"
                            onClick={() => setLightboxIndex(safeIndex)}
                            className="w-full flex items-center justify-center p-2 sm:p-4 cursor-zoom-in"
                            aria-label={`${safeIndex + 1}페이지 크게 보기`}
                        >
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img
                                key={`${currentPage.url}-${safeIndex}`}
                                src={currentPage.url}
                                alt={currentPage.caption || `${title} — ${safeIndex + 1}페이지`}
                                className="w-full h-auto max-h-[76dvh] object-contain mx-auto rounded-lg select-none"
                                draggable={false}
                            />
                        </button>

                        {/* 좌우 이동 버튼 (44px+ 터치 타깃) */}
                        {total > 1 && (
                            <>
                                <button
                                    type="button"
                                    onClick={goPrev}
                                    disabled={safeIndex === 0}
                                    aria-label="이전 페이지"
                                    className="absolute left-2 sm:left-4 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/90 hover:bg-white text-black border border-black/10 shadow-lg flex items-center justify-center transition-all disabled:opacity-25 disabled:pointer-events-none"
                                >
                                    <ChevronLeft className="w-5 h-5 sm:w-6 sm:h-6" />
                                </button>
                                <button
                                    type="button"
                                    onClick={goNext}
                                    disabled={safeIndex === total - 1}
                                    aria-label="다음 페이지"
                                    className="absolute right-2 sm:right-4 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/90 hover:bg-white text-black border border-black/10 shadow-lg flex items-center justify-center transition-all disabled:opacity-25 disabled:pointer-events-none"
                                >
                                    <ChevronRight className="w-5 h-5 sm:w-6 sm:h-6" />
                                </button>
                            </>
                        )}
                    </div>

                    {/* 캡션 및 진행 바 */}
                    <div className="space-y-3">
                        {currentPage.caption && (
                            <p className="text-xs sm:text-sm text-gray-700 text-center px-2 leading-relaxed">
                                {currentPage.caption}
                            </p>
                        )}
                        <div className="w-full h-1 bg-gray-200 rounded-full overflow-hidden">
                            <div
                                className="h-full bg-black transition-all duration-300 ease-out"
                                style={{ width: `${progressPercent}%` }}
                            />
                        </div>
                        <div className="flex items-center justify-between text-xs text-gray-500 font-medium px-1">
                            <span>좌우 화살표 키 또는 스와이프로 페이지를 넘길 수 있습니다.</span>
                            <span className="font-bold text-gray-800 tabular-nums">
                                {safeIndex + 1} / {total}
                            </span>
                        </div>
                    </div>

                    {/* 하단 썸네일 필름스트립 */}
                    {total > 1 && (
                        <div
                            className="flex gap-2.5 overflow-x-auto pb-2 px-1"
                            role="tablist"
                            aria-label="매거진 페이지 미리보기"
                        >
                            {pages.map((page, idx) => {
                                const isActive = idx === safeIndex;
                                return (
                                    <button
                                        key={`thumb-${page.url}-${idx}`}
                                        ref={(el) => {
                                            filmstripRefs.current[idx] = el;
                                        }}
                                        type="button"
                                        role="tab"
                                        aria-selected={isActive}
                                        aria-label={`${idx + 1}페이지로 이동`}
                                        onClick={() => setCurrentIndex(idx)}
                                        className={`relative shrink-0 w-24 sm:w-28 aspect-[16/9] rounded-lg overflow-hidden border-2 transition-all bg-[#F7F6F3] ${
                                            isActive
                                                ? 'border-black shadow-md scale-[1.03]'
                                                : 'border-transparent opacity-60 hover:opacity-100 hover:border-gray-300'
                                        }`}
                                    >
                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                        <img
                                            src={page.url}
                                            alt=""
                                            loading="lazy"
                                            className="w-full h-full object-contain"
                                            draggable={false}
                                        />
                                        <span
                                            className={`absolute bottom-1 right-1 px-1.5 py-0.5 rounded text-[10px] font-bold tabular-nums ${
                                                isActive
                                                    ? 'bg-black text-white'
                                                    : 'bg-black/55 text-white'
                                            }`}
                                        >
                                            {String(idx + 1).padStart(2, '0')}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>
                    )}
                </div>
            )}

            {/* 전체화면 라이트박스 모달 */}
            {lightboxIndex !== null && pages[lightboxIndex] && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label={`${title} — ${lightboxIndex + 1}페이지 확대 보기`}
                    className="fixed inset-0 z-[200] bg-black/95 flex flex-col items-center justify-center p-3 sm:p-6"
                    onClick={() => setLightboxIndex(null)}
                    onTouchStart={(e) => {
                        lightboxTouchStartXRef.current = e.touches[0]?.clientX ?? null;
                    }}
                    onTouchEnd={(e) => {
                        const startX = lightboxTouchStartXRef.current;
                        const endX = e.changedTouches[0]?.clientX;
                        lightboxTouchStartXRef.current = null;
                        if (startX === null || endX === undefined) return;
                        const delta = endX - startX;
                        if (delta > 40) {
                            goLightboxPrev();
                        } else if (delta < -40) {
                            goLightboxNext();
                        }
                    }}
                >
                    {/* 상단 바 */}
                    <div
                        className="absolute top-3 sm:top-5 left-4 right-4 flex items-center justify-between z-10"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <span className="px-3.5 py-1.5 rounded-full bg-white/15 backdrop-blur-sm text-white text-xs font-bold tabular-nums">
                            {lightboxIndex + 1} / {total}
                        </span>
                        <button
                            type="button"
                            onClick={() => setLightboxIndex(null)}
                            aria-label="확대 보기 닫기"
                            className="w-11 h-11 rounded-full bg-white/15 hover:bg-white/25 text-white flex items-center justify-center transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    {/* 이미지 영역 */}
                    <div
                        className="relative w-full h-full flex items-center justify-center"
                        onClick={(e) => e.stopPropagation()}
                    >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={pages[lightboxIndex].url}
                            alt={pages[lightboxIndex].caption || `${title} — ${lightboxIndex + 1}페이지`}
                            className="max-w-full max-h-[86dvh] w-auto h-auto object-contain rounded-lg select-none"
                            draggable={false}
                        />

                        {total > 1 && (
                            <>
                                <button
                                    type="button"
                                    onClick={goLightboxPrev}
                                    disabled={lightboxIndex === 0}
                                    aria-label="이전 페이지"
                                    className="absolute left-1 sm:left-3 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition-all disabled:opacity-20 disabled:pointer-events-none"
                                >
                                    <ChevronLeft className="w-6 h-6" />
                                </button>
                                <button
                                    type="button"
                                    onClick={goLightboxNext}
                                    disabled={lightboxIndex === total - 1}
                                    aria-label="다음 페이지"
                                    className="absolute right-1 sm:right-3 top-1/2 -translate-y-1/2 w-11 h-11 sm:w-12 sm:h-12 rounded-full bg-white/15 hover:bg-white/30 text-white flex items-center justify-center transition-all disabled:opacity-20 disabled:pointer-events-none"
                                >
                                    <ChevronRight className="w-6 h-6" />
                                </button>
                            </>
                        )}
                    </div>

                    {/* 하단 캡션 */}
                    {pages[lightboxIndex].caption && (
                        <p
                            className="absolute bottom-4 left-4 right-4 text-center text-xs sm:text-sm text-white/90 bg-black/50 backdrop-blur-sm rounded-xl px-4 py-2 max-w-2xl mx-auto"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {pages[lightboxIndex].caption}
                        </p>
                    )}
                </div>
            )}
        </div>
    );
}
