'use client';

import Image from 'next/image';
import { useState, useEffect, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Maximize2, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface ArtworkImageViewerProps {
    src: string;
    alt: string;
}

export default function ArtworkImageViewer({ src, alt }: ArtworkImageViewerProps) {
    const [isFullscreen, setIsFullscreen] = useState(false);

    const closeFullscreen = useCallback(() => setIsFullscreen(false), []);
    const dialogRef = useFocusTrap<HTMLDivElement>(isFullscreen, closeFullscreen);

    // 전체화면 시 스크롤 방지 (언마운트 시 정리 포함)
    useEffect(() => {
        if (isFullscreen) {
            document.body.style.overflow = 'hidden';
        } else {
            document.body.style.overflow = '';
        }
        return () => {
            document.body.style.overflow = '';
        };
    }, [isFullscreen]);

    return (
        <>
            {/* 기본 이미지 영역 */}
            <div
                role="button"
                tabIndex={0}
                aria-label={`${alt} 전체화면 확대 보기`}
                className="relative aspect-[4/4] sm:aspect-[3/4] bg-[#F7F6F3] rounded-3xl flex items-center justify-center overflow-hidden cursor-zoom-in group focus:outline-none focus:ring-2 focus:ring-black p-4 sm:p-6"
                onClick={() => setIsFullscreen(true)}
                onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setIsFullscreen(true);
                    }
                }}
            >
                <div className="relative w-full h-full">
                    <Image
                        src={src}
                        alt={alt}
                        fill
                        priority
                        sizes="(max-width: 1024px) 100vw, 50vw"
                        className="object-contain transition-transform duration-700 group-hover:scale-[1.03] drop-shadow-[0_12px_28px_rgba(0,0,0,0.12)]"
                    />
                </div>

                {/* 힌트 오버레이 */}
                <div className="absolute inset-0 bg-black/0 group-hover:bg-black/5 transition-colors flex items-center justify-center pointer-events-none">
                    <div className="p-3.5 bg-white/90 backdrop-blur-md rounded-full opacity-0 group-hover:opacity-100 transition-all transform translate-y-3 group-hover:translate-y-0 shadow-xl">
                        <Maximize2 className="w-5 h-5 text-black" />
                    </div>
                </div>
            </div>

            {/* 전체화면 오버레이 */}
            <AnimatePresence>
                {isFullscreen && (
                    <motion.div
                        ref={dialogRef}
                        tabIndex={-1}
                        role="dialog"
                        aria-modal="true"
                        aria-label={`${alt} 전체화면 확대 보기`}
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        className="fixed inset-0 z-[100] bg-white/95 backdrop-blur-xl flex items-center justify-center p-4 md:p-12 cursor-zoom-out"
                        onClick={closeFullscreen}
                    >
                        <motion.div
                            initial={{ scale: 0.92, opacity: 0 }}
                            animate={{ scale: 1, opacity: 1 }}
                            exit={{ scale: 0.92, opacity: 0 }}
                            transition={{ type: "spring", damping: 25, stiffness: 200 }}
                            className="relative w-full h-full"
                        >
                            <Image
                                src={src}
                                alt={alt}
                                fill
                                className="object-contain"
                                priority
                            />
                        </motion.div>

                        {/* 닫기 버튼 */}
                        <div className="absolute top-6 right-6 flex gap-4">
                            <button
                                type="button"
                                className="p-3.5 bg-black text-white rounded-full shadow-2xl hover:scale-110 active:scale-95 transition-all"
                                onClick={(e) => {
                                    e.stopPropagation();
                                    closeFullscreen();
                                }}
                                title="전체화면 닫기"
                                aria-label="전체화면 닫기"
                            >
                                <X className="w-6 h-6" />
                            </button>
                        </div>

                        {/* 안내 텍스트 */}
                        <div className="absolute bottom-6 left-1/2 -translate-x-1/2 bg-black/70 text-white px-4 py-1.5 rounded-full text-xs font-bold whitespace-nowrap">
                            아무 곳이나 클릭하면 돌아갑니다
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
