'use client';

import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import GalleryItem from '@/components/gallery/GalleryItem';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface IArtwork {
    _id: string;
    title: string;
    artist_id?: {
        _id: string;
        name: string;
    };
    firebase_image_url: string;
    category: string;
    price: number;
    rental_price?: number;
    size?: string;
    material?: string;
    ho?: number;
    width?: number;
    height?: number;
    rental_status?: 'available' | 'processing' | 'rented' | 'unavailable' | 'sold';
}

interface ArtworkSliderProps {
    artworks: IArtwork[];
}

export default function ArtworkSlider({ artworks }: ArtworkSliderProps) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isPaused, setIsPaused] = useState(false);
    const itemsPerPage = 8;
    const totalPages = Math.ceil(artworks.length / itemsPerPage);

    useEffect(() => {
        if (isPaused || totalPages <= 1) return;

        const timer = setInterval(() => {
            setCurrentIndex((prev) => (prev + 1) % totalPages);
        }, 7000);

        return () => clearInterval(timer);
    }, [totalPages, isPaused]);

    if (artworks.length === 0) {
        return (
            <div className="py-20 text-center text-gray-500">
                등록된 작품이 없습니다.
            </div>
        );
    }

    const safeIndex = totalPages > 0 ? currentIndex % totalPages : 0;
    const currentArtworks = artworks.slice(
        safeIndex * itemsPerPage,
        (safeIndex + 1) * itemsPerPage
    );

    const handlePrev = () => {
        if (totalPages <= 1) return;
        setCurrentIndex((prev) => (prev - 1 + totalPages) % totalPages);
    };

    const handleNext = () => {
        if (totalPages <= 1) return;
        setCurrentIndex((prev) => (prev + 1) % totalPages);
    };

    return (
        <div
            className="relative group"
            onMouseEnter={() => setIsPaused(true)}
            onMouseLeave={() => setIsPaused(false)}
        >
            <div className="overflow-hidden">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={safeIndex}
                        initial={{ x: 60, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={{ x: -60, opacity: 0 }}
                        transition={{ duration: 0.45, ease: "easeInOut" }}
                        className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-12"
                    >
                        {currentArtworks.map((art: IArtwork) => (
                            <GalleryItem
                                key={art._id}
                                artwork={{
                                    ...art,
                                    artist_name: art.artist_id?.name || '작가 미상'
                                }}
                            />
                        ))}
                    </motion.div>
                </AnimatePresence>
            </div>

            {totalPages > 1 && (
                <div className="flex items-center justify-center gap-6 mt-12">
                    <button
                        type="button"
                        onClick={handlePrev}
                        title="이전 작품 목록"
                        aria-label="이전 작품 목록"
                        className="p-2 rounded-full hover:bg-gray-100 text-gray-600 hover:text-black transition-colors"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>

                    <div className="flex gap-2">
                        {Array.from({ length: totalPages }).map((_, idx) => (
                            <button
                                type="button"
                                key={idx}
                                onClick={() => setCurrentIndex(idx)}
                                title={`${idx + 1}페이지로 이동`}
                                aria-label={`${idx + 1}페이지로 이동`}
                                className={`h-2 rounded-full transition-all duration-300 ${
                                    idx === safeIndex
                                        ? 'w-8 bg-black'
                                        : 'w-2 bg-gray-300 hover:bg-gray-400'
                                }`}
                            />
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={handleNext}
                        title="다음 작품 목록"
                        aria-label="다음 작품 목록"
                        className="p-2 rounded-full hover:bg-gray-100 text-gray-600 hover:text-black transition-colors"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            )}
        </div>
    );
}
