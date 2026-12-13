'use client';

import { useState } from 'react';
import GalleryItem from '@/components/gallery/GalleryItem';
import { getArtworks } from '@/app/actions/gallery';
import { Loader2 } from 'lucide-react';

interface ArtistArtworkItem {
    _id: string;
    title: string;
    category: string;
    price: number;
    rental_price?: number;
    size?: string;
    material?: string;
    ho?: number;
    width?: number;
    height?: number;
    rental_status?: 'available' | 'processing' | 'rented' | 'unavailable' | 'sold';
    firebase_image_url: string;
    isWished?: boolean;
}

export default function ArtistArtworksGrid({
    artistId,
    artistName,
    initialArtworks,
    totalCount,
    initialHasMore,
}: {
    artistId: string;
    artistName: string;
    initialArtworks: ArtistArtworkItem[];
    totalCount: number;
    initialHasMore: boolean;
}) {
    const [artworks, setArtworks] = useState<ArtistArtworkItem[]>(initialArtworks);
    const [page, setPage] = useState(1);
    const [hasMore, setHasMore] = useState(initialHasMore);
    const [loadingMore, setLoadingMore] = useState(false);

    const handleLoadMore = async () => {
        if (loadingMore || !hasMore) return;
        setLoadingMore(true);
        const nextPage = page + 1;
        const res = await getArtworks({
            filter: { artist_id: artistId },
            page: nextPage,
            limit: 24,
        });
        if (res.success && Array.isArray(res.artworks)) {
            setArtworks((prev) => {
                const seen = new Set(prev.map((a) => a._id));
                const next = (res.artworks as ArtistArtworkItem[]).filter((a) => !seen.has(a._id));
                return [...prev, ...next];
            });
            setPage(nextPage);
            setHasMore(Boolean(res.pagination?.hasMore));
        }
        setLoadingMore(false);
    };

    if (artworks.length === 0) {
        return (
            <div className="py-24 text-center">
                <p className="text-gray-500">아직 등록된 작품이 없습니다.</p>
            </div>
        );
    }

    return (
        <div className="space-y-12">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-12">
                {artworks.map((art) => (
                    <GalleryItem
                        key={art._id}
                        artwork={{
                            ...art,
                            artist_name: artistName,
                        }}
                    />
                ))}
            </div>

            {hasMore && (
                <div className="flex justify-center pt-4">
                    <button
                        type="button"
                        onClick={handleLoadMore}
                        disabled={loadingMore}
                        className="inline-flex items-center gap-2.5 px-8 py-3.5 rounded-full border border-charcoal text-charcoal font-bold text-sm hover:bg-charcoal hover:text-white transition-all disabled:opacity-50"
                    >
                        {loadingMore ? (
                            <>
                                <Loader2 className="w-4 h-4 animate-spin" />
                                불러오는 중...
                            </>
                        ) : (
                            <span>
                                작품 더 보기 ({artworks.length.toLocaleString()} / {totalCount.toLocaleString()}점)
                            </span>
                        )}
                    </button>
                </div>
            )}
        </div>
    );
}
