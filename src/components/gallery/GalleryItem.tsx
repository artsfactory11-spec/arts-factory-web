'use client';

import Image from 'next/image';
import { motion } from 'framer-motion';
import { useState } from 'react';
import Link from 'next/link';
import { Heart, BarChart2 } from 'lucide-react';
import { toggleWishlist } from '@/app/actions/wishlist';
import { useSession } from 'next-auth/react';
import { useCompare } from '@/context/CompareContext';

interface GalleryItemProps {
    artwork: {
        _id: string;
        title: string;
        artist_name: string;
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
        isWished?: boolean;
    };
}

export default function GalleryItem({ artwork }: GalleryItemProps) {
    const [isHovered, setIsHovered] = useState(false);
    const [wishedOverride, setWishedOverride] = useState<boolean | null>(null);
    const [feedback, setFeedback] = useState<string | null>(null);
    const { data: session } = useSession();
    const { addToCompare, removeFromCompare, isInCompare } = useCompare();

    const isWished = wishedOverride ?? Boolean(artwork.isWished);
    const isCompared = isInCompare(artwork._id);

    const showFeedback = (msg: string) => {
        setFeedback(msg);
        setTimeout(() => setFeedback(null), 2200);
    };

    const handleWishToggle = async () => {
        if (!session) {
            showFeedback('로그인이 필요합니다');
            return;
        }

        const prev = isWished;
        setWishedOverride(!prev);

        const res = await toggleWishlist(artwork._id);
        if (!res.success) {
            setWishedOverride(prev);
            showFeedback(res.error || '처리 실패');
        }
    };

    const handleCompareToggle = () => {
        if (isCompared) {
            removeFromCompare(artwork._id);
        } else {
            const sizeLabel =
                artwork.size ||
                (artwork.width && artwork.height
                    ? `${artwork.width} × ${artwork.height}cm${artwork.ho ? ` (${artwork.ho}호)` : ''}`
                    : artwork.ho
                    ? `${artwork.ho}호`
                    : undefined);

            const added = addToCompare({
                _id: artwork._id,
                title: artwork.title,
                artist_name: artwork.artist_name,
                firebase_image_url: artwork.firebase_image_url,
                category: artwork.category,
                price: artwork.price,
                rental_price: artwork.rental_price,
                size: sizeLabel,
                material: artwork.material,
            });
            if (!added) {
                showFeedback('최대 4개까지 비교 가능합니다');
            }
        }
    };

    return (
        <motion.div
            className="relative overflow-hidden bg-white group"
            onHoverStart={() => setIsHovered(true)}
            onHoverEnd={() => setIsHovered(false)}
            initial={{ opacity: 0, y: 24 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
        >
            <div className="aspect-[3/4] relative overflow-hidden bg-gray-50 border border-transparent group-hover:border-gray-100 transition-all rounded-[30px]">
                {/* 이미지 및 상세 이동 링크 */}
                <Link href={`/artwork/${artwork._id}`} className="block w-full h-full relative">
                    <motion.div
                        animate={{ scale: isHovered ? 1.08 : 1 }}
                        transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
                        className="w-full h-full relative"
                    >
                        <Image
                            src={artwork.firebase_image_url}
                            alt={artwork.title}
                            fill
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
                            className="object-cover"
                            placeholder="blur"
                            blurDataURL="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="
                        />
                    </motion.div>

                    {/* 데스크톱 호버 오버레이 */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: isHovered ? 1 : 0 }}
                        transition={{ duration: 0.4 }}
                        className="hidden md:flex absolute inset-0 bg-black/35 backdrop-blur-[3px] flex-col justify-end p-8 text-white transition-all pointer-events-none"
                    >
                        <div className="flex justify-between items-start mb-2">
                            <span className="text-xs uppercase tracking-wider opacity-90">{artwork.category}</span>
                            {artwork.rental_status && artwork.rental_status !== 'available' && (
                                <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full uppercase tracking-wider ${
                                    artwork.rental_status === 'rented' || artwork.rental_status === 'sold'
                                        ? 'bg-red-500 text-white'
                                        : artwork.rental_status === 'processing'
                                        ? 'bg-yellow-500 text-black'
                                        : 'bg-gray-500 text-white'
                                }`}>
                                    {artwork.rental_status === 'rented'
                                        ? 'Rented'
                                        : artwork.rental_status === 'sold'
                                        ? 'Sold Out'
                                        : artwork.rental_status === 'processing'
                                        ? 'Reserved'
                                        : 'Unavailable'}
                                </span>
                            )}
                        </div>
                        <p className="text-xl font-normal leading-tight mb-1 font-serif">{artwork.title}</p>
                        <p className="text-sm opacity-90 font-light tracking-wider uppercase mb-4">{artwork.artist_name}</p>

                        <div className="flex flex-col border-t border-white/20 pt-4 gap-1.5">
                            {artwork.rental_price ? (
                                <div className="flex justify-between items-center">
                                    <span className="text-xs font-normal uppercase">월 렌탈료</span>
                                    <span className="text-sm font-medium">₩ {artwork.rental_price.toLocaleString()}</span>
                                </div>
                            ) : null}
                            <div className="flex justify-between items-center opacity-90">
                                <span className="text-xs font-normal uppercase">구매가</span>
                                <span className="text-sm font-medium">₩ {artwork.price.toLocaleString()}</span>
                            </div>
                        </div>
                    </motion.div>
                </Link>

                {/* 제어 버튼 영역 (<Link> 외부 형제 요소로 HTML5 중첩 위반 해소 + 모바일 상시 노출) */}
                <div
                    className={`absolute top-4 right-4 sm:top-6 sm:right-6 z-20 flex flex-col gap-2.5 transition-all duration-300 opacity-100 md:opacity-0 md:group-hover:opacity-100 ${
                        isHovered ? 'md:translate-y-0 md:opacity-100' : 'md:translate-y-2'
                    }`}
                >
                    <button
                        type="button"
                        onClick={handleWishToggle}
                        title={isWished ? "찜 해제" : "찜하기"}
                        aria-label={isWished ? "찜 해제" : "찜하기"}
                        className={`p-2.5 sm:p-3 rounded-full backdrop-blur-md transition-all duration-300 shadow-md ${
                            isWished
                                ? 'bg-accent text-white'
                                : 'bg-black/45 text-white hover:bg-black/70'
                        }`}
                    >
                        <Heart className={`w-4 h-4 ${isWished ? 'fill-current' : ''}`} />
                    </button>

                    <button
                        type="button"
                        onClick={handleCompareToggle}
                        title={isCompared ? "비교 목록에서 제거" : "비교 목록에 추가"}
                        aria-label={isCompared ? "비교 목록에서 제거" : "비교 목록에 추가"}
                        className={`p-2.5 sm:p-3 rounded-full backdrop-blur-md transition-all duration-300 shadow-md ${
                            isCompared
                                ? 'bg-black text-white'
                                : 'bg-black/45 text-white hover:bg-black/70'
                        }`}
                    >
                        <BarChart2 className={`w-4 h-4 ${isCompared ? 'rotate-90' : ''} transition-transform`} />
                    </button>
                </div>

                {feedback && (
                    <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-30 bg-black/85 text-white text-xs font-bold px-4 py-2 rounded-full whitespace-nowrap shadow-lg">
                        {feedback}
                    </div>
                )}
            </div>

            {/* 하단 텍스트 정보 */}
            <Link href={`/artwork/${artwork._id}`} className="block mt-5 space-y-1.5 px-2">
                <div className="flex justify-between items-start gap-2">
                    <h3 className="text-lg font-bold text-black leading-snug group-hover:text-accent transition-colors">
                        {artwork.title}
                    </h3>
                    <span className="text-xs font-bold tracking-wider text-gray-600 uppercase shrink-0 pt-0.5">
                        {artwork.category}
                    </span>
                </div>
                <p className="text-xs text-gray-600 uppercase tracking-wider font-bold">{artwork.artist_name}</p>
                <p className="text-sm text-black font-bold pt-1">
                    ₩ {artwork.price.toLocaleString()}
                </p>
            </Link>
        </motion.div>
    );
}
