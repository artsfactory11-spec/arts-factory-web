'use client';

import { useState } from 'react';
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
    const itemsPerPage = 8;
    const totalPages = Math.ceil(artworks.length / itemsPerPage);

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
        <div className="relative">
            <div className="overflow-hidden">
                <AnimatePresence mode="wait">
                    <motion.div
                        key={safeIndex}
                        initial={{ x: 40, opacity: 0 }}
                        animate={{ x: 0, opacity: 1 }}
                        exit={{ x: -40, opacity: 0 }}
                        transition={{ duration: 0.35, ease: "easeInOut" }}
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
                        className="p-2.5 rounded-full border border-gray-200 hover:bg-gray-100 text-gray-700 hover:text-black transition-colors"
                    >
                        <ChevronLeft className="w-5 h-5" />
                    </button>

                    <div className="flex gap-1">
                        {Array.from({ length: totalPages }).map((_, idx) => (
                            <button
                                type="button"
                                key={idx}
                                onClick={() => setCurrentIndex(idx)}
                                title={`${idx + 1}페이지로 이동`}
                                aria-label={`${idx + 1}페이지로 이동`}
                                aria-current={idx === safeIndex ? 'true' : undefined}
                                className="p-2 flex items-center justify-center"
                            >
                                <span
                                    className={`block h-2 rounded-full transition-all duration-300 ${
                                        idx === safeIndex
                                            ? 'w-8 bg-black'
                                            : 'w-2 bg-gray-300 hover:bg-gray-400'
                                    }`}
                                />
                            </button>
                        ))}
                    </div>

                    <button
                        type="button"
                        onClick={handleNext}
                        title="다음 작품 목록"
                        aria-label="다음 작품 목록"
                        className="p-2.5 rounded-full border border-gray-200 hover:bg-gray-100 text-gray-700 hover:text-black transition-colors"
                    >
                        <ChevronRight className="w-5 h-5" />
                    </button>
                </div>
            )}
        </div>
    );
}
