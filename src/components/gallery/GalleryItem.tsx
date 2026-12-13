'use client';

import Image from 'next/image';
import { motion } from 'framer-motion';
import { useState } from 'react';
import Link from 'next/link';
import { Heart, BarChart2 } from 'lucide-react';
import { toggleWishlist } from '@/app/actions/wishlist';
import { toggleGuestWishlistId, useGuestWishlistIds } from '@/lib/guest-wishlist';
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

function getStatusBadge(status?: string) {
    if (!status || status === 'available') return null;
    if (status === 'rented') return { label: '렌탈중', cls: 'bg-red-600 text-white' };
    if (status === 'sold') return { label: '판매완료', cls: 'bg-charcoal text-white' };
    if (status === 'processing') return { label: '예약·상담중', cls: 'bg-amber-500 text-black' };
    return { label: '대여불가', cls: 'bg-gray-600 text-white' };
}

export default function GalleryItem({ artwork }: GalleryItemProps) {
    const [isHovered, setIsHovered] = useState(false);
    const [wishedOverride, setWishedOverride] = useState<boolean | null>(null);
    const [feedback, setFeedback] = useState<string | null>(null);
    const { data: session } = useSession();
    const guestWishlistIds = useGuestWishlistIds();
    const { addToCompare, removeFromCompare, isInCompare } = useCompare();

    const isWished = session
        ? wishedOverride ?? Boolean(artwork.isWished)
        : guestWishlistIds.includes(artwork._id);
    const isCompared = isInCompare(artwork._id);
    const statusBadge = getStatusBadge(artwork.rental_status);

    const showFeedback = (msg: string) => {
        setFeedback(msg);
        setTimeout(() => setFeedback(null), 2400);
    };

    const handleWishToggle = async () => {
        if (!session) {
            const added = toggleGuestWishlistId(artwork._id);
            showFeedback(added ? '위시리스트에 담았습니다' : '위시리스트에서 제외했습니다');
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
            initial={{ opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        >
            {/* 원화 비율을 훼손하지 않는 뉴트럴 갤러리 매트 + object-contain */}
            <div className="aspect-[4/4] sm:aspect-[4/5] relative overflow-hidden bg-[#F7F6F3] border border-gray-100 group-hover:border-gray-300 transition-all rounded-[24px]">
                {/* 상시 노출 상태 배지 (모바일·데스크톱 공통) */}
                {statusBadge && (
                    <span
                        className={`absolute top-3.5 left-3.5 z-20 text-[11px] font-bold px-2.5 py-1 rounded-full shadow-sm ${statusBadge.cls}`}
                    >
                        {statusBadge.label}
                    </span>
                )}

                {/* 이미지 및 상세 이동 링크 */}
                <Link href={`/artwork/${artwork._id}`} className="block w-full h-full relative p-4 sm:p-5">
                    <motion.div
                        animate={{ scale: isHovered ? 1.04 : 1 }}
                        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
                        className="w-full h-full relative"
                    >
                        <Image
                            src={artwork.firebase_image_url}
                            alt={artwork.title}
                            fill
                            sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 25vw"
                            className="object-contain drop-shadow-[0_8px_18px_rgba(0,0,0,0.12)]"
                            placeholder="blur"
                            blurDataURL="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="
                        />
                    </motion.div>
                </Link>

                {/* 제어 버튼 영역 (모바일 상시 노출, 데스크톱 호버 노출) */}
                <div
                    className={`absolute top-3.5 right-3.5 z-20 flex flex-col gap-2 transition-all duration-300 opacity-100 md:opacity-0 md:group-hover:opacity-100 ${
                        isHovered ? 'md:translate-y-0 md:opacity-100' : 'md:translate-y-1'
                    }`}
                >
                    <button
                        type="button"
                        onClick={handleWishToggle}
                        title={isWished ? "찜 해제" : "찜하기"}
                        aria-label={isWished ? "찜 해제" : "찜하기"}
                        className={`p-2.5 rounded-full backdrop-blur-md transition-all duration-300 shadow-md ${
                            isWished
                                ? 'bg-accent text-white'
                                : 'bg-white/90 text-charcoal hover:bg-black hover:text-white'
                        }`}
                    >
                        <Heart className={`w-4 h-4 ${isWished ? 'fill-current' : ''}`} />
                    </button>

                    <button
                        type="button"
                        onClick={handleCompareToggle}
                        title={isCompared ? "비교 목록에서 제거" : "비교 목록에 추가"}
                        aria-label={isCompared ? "비교 목록에서 제거" : "비교 목록에 추가"}
                        className={`p-2.5 rounded-full backdrop-blur-md transition-all duration-300 shadow-md ${
                            isCompared
                                ? 'bg-black text-white'
                                : 'bg-white/90 text-charcoal hover:bg-black hover:text-white'
                        }`}
                    >
                        <BarChart2 className={`w-4 h-4 ${isCompared ? 'rotate-90' : ''} transition-transform`} />
                    </button>
                </div>

                {feedback && (
                    <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-30 bg-black/85 text-white text-xs font-bold px-3.5 py-1.5 rounded-full whitespace-nowrap shadow-lg">
                        {feedback}
                    </div>
                )}
            </div>

            {/* 하단 텍스트 정보 (모바일·데스크톱 모두 구매가 + 월 렌탈료 상시 노출) */}
            <Link href={`/artwork/${artwork._id}`} className="block mt-4 space-y-1 px-1">
                <div className="flex justify-between items-start gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-black leading-snug group-hover:text-accent transition-colors line-clamp-1">
                        {artwork.title}
                    </h3>
                    <span className="text-[11px] font-bold text-gray-500 shrink-0 pt-0.5">
                        {artwork.category}
                    </span>
                </div>
                <p className="text-xs text-gray-600 font-bold">
                    {artwork.artist_name}
                    {artwork.ho ? ` · ${artwork.ho}호` : ''}
                </p>
                <div className="pt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 border-t border-gray-100">
                    <p className="text-sm font-black text-black">
                        {artwork.price > 0 ? `₩ ${artwork.price.toLocaleString()}` : '가격 별도 문의'}
                    </p>
                    {artwork.rental_price && artwork.rental_price > 0 ? (
                        <p className="text-xs font-bold text-accent">
                            월 렌탈 ₩ {artwork.rental_price.toLocaleString()}
                        </p>
                    ) : null}
                </div>
            </Link>
        </motion.div>
    );
}
