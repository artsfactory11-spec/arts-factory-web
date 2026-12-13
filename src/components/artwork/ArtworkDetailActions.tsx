'use client';

import React, { useState } from 'react';
import { Heart, BarChart2 } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { toggleWishlist } from '@/app/actions/wishlist';
import { toggleGuestWishlistId, useGuestWishlistIds } from '@/lib/guest-wishlist';
import { useCompare } from '@/context/CompareContext';
import { useToast } from '@/components/common/UIProvider';

interface ArtworkDetailActionsProps {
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
    };
    initialIsWished?: boolean;
}

export default function ArtworkDetailActions({
    artwork,
    initialIsWished = false,
}: ArtworkDetailActionsProps) {
    const { data: session } = useSession();
    const toast = useToast();
    const guestWishlistIds = useGuestWishlistIds();
    const { addToCompare, removeFromCompare, isInCompare } = useCompare();
    const [wishedOverride, setWishedOverride] = useState<boolean | null>(null);

    const isWished = session
        ? wishedOverride ?? initialIsWished
        : guestWishlistIds.includes(artwork._id);
    const isCompared = isInCompare(artwork._id);

    const handleWishToggle = async () => {
        if (!session) {
            const added = toggleGuestWishlistId(artwork._id);
            toast.success(added ? '위시리스트에 담았습니다.' : '위시리스트에서 제외했습니다.');
            return;
        }
        const prev = isWished;
        setWishedOverride(!prev);
        const res = await toggleWishlist(artwork._id);
        if (res.success) {
            toast.success(res.isWished ? '위시리스트에 담았습니다.' : '위시리스트에서 제외했습니다.');
        } else {
            setWishedOverride(prev);
            toast.error(res.error || '처리 중 오류가 발생했습니다.');
        }
    };

    const handleCompareToggle = () => {
        if (isCompared) {
            removeFromCompare(artwork._id);
            toast.success('비교 목록에서 제외했습니다.');
            return;
        }
        const added = addToCompare({
            _id: artwork._id,
            title: artwork.title,
            artist_name: artwork.artist_name,
            firebase_image_url: artwork.firebase_image_url,
            category: artwork.category,
            price: artwork.price,
            rental_price: artwork.rental_price,
            size: artwork.size,
            material: artwork.material,
        });
        if (added) {
            toast.success('비교 목록에 담았습니다.');
        } else {
            toast.error('최대 4점까지 비교할 수 있습니다.');
        }
    };

    return (
        <div className="flex items-center gap-2">
            <button
                type="button"
                onClick={handleWishToggle}
                aria-label={isWished ? '위시리스트 해제' : '위시리스트 담기'}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-xs font-bold border transition-all ${
                    isWished
                        ? 'bg-red-50 text-red-600 border-red-200'
                        : 'bg-white text-charcoal border-gray-200 hover:border-black'
                }`}
            >
                <Heart className={`w-3.5 h-3.5 ${isWished ? 'fill-current' : ''}`} />
                <span className="hidden sm:inline">{isWished ? '찜함' : '찜하기'}</span>
            </button>
            <button
                type="button"
                onClick={handleCompareToggle}
                aria-label={isCompared ? '비교 목록에서 제외' : '비교 목록에 담기'}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full text-xs font-bold border transition-all ${
                    isCompared
                        ? 'bg-charcoal text-white border-charcoal'
                        : 'bg-white text-charcoal border-gray-200 hover:border-black'
                }`}
            >
                <BarChart2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{isCompared ? '비교중' : '비교'}</span>
            </button>
        </div>
    );
}
