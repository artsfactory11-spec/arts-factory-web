'use client';

import { useState, useMemo } from 'react';
import { Search, X } from 'lucide-react';
import ArtistCard from '@/components/gallery/ArtistCard';

interface ArtistItem {
    _id: string;
    name: string;
    artist_specialty?: string;
    artist_bio?: string;
    avatar_url?: string;
    signature_url?: string;
    activity_region?: string;
    activity_material?: string;
}

export default function ArtistDirectoryClient({ artists }: { artists: ArtistItem[] }) {
    const [query, setQuery] = useState('');
    const [selectedSpecialty, setSelectedSpecialty] = useState('전체');

    const specialties = useMemo(() => {
        const counts = new Map<string, number>();
        for (const a of artists) {
            const sp = (a.artist_specialty || '').trim();
            if (sp) counts.set(sp, (counts.get(sp) || 0) + 1);
        }
        const sorted = [...counts.entries()]
            .sort((a, b) => b[1] - a[1])
            .slice(0, 8)
            .map(([k]) => k);
        return ['전체', ...sorted];
    }, [artists]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        return artists.filter((a) => {
            const matchSpecialty =
                selectedSpecialty === '전체' || (a.artist_specialty || '').trim() === selectedSpecialty;
            const matchQuery =
                !q ||
                a.name.toLowerCase().includes(q) ||
                (a.artist_specialty || '').toLowerCase().includes(q) ||
                (a.activity_region || '').toLowerCase().includes(q) ||
                (a.activity_material || '').toLowerCase().includes(q);
            return matchSpecialty && matchQuery;
        });
    }, [artists, query, selectedSpecialty]);

    return (
        <div className="space-y-10">
            {/* 검색 & 분야 필터 바 */}
            <div className="flex flex-col gap-5 pb-8 border-b border-gray-100">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div className="relative flex-1 max-w-lg">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                        <input
                            type="text"
                            value={query}
                            onChange={(e) => setQuery(e.target.value)}
                            placeholder="작가명, 분야, 활동 지역으로 검색..."
                            aria-label="작가 검색"
                            className="w-full pl-11 pr-10 py-3 bg-gray-50 border border-gray-200 rounded-full text-sm focus:bg-white focus:border-black focus:ring-2 focus:ring-black/10 outline-none transition-all"
                        />
                        {query && (
                            <button
                                type="button"
                                onClick={() => setQuery('')}
                                aria-label="검색어 초기화"
                                className="absolute right-3.5 top-1/2 -translate-y-1/2 p-1 rounded-full hover:bg-gray-200"
                            >
                                <X className="w-3.5 h-3.5 text-gray-600" />
                            </button>
                        )}
                    </div>
                    <p className="text-sm font-bold text-charcoal shrink-0">
                        총 <span className="text-accent">{filtered.length.toLocaleString()}</span>명의 작가
                    </p>
                </div>

                {specialties.length > 2 && (
                    <div className="flex flex-wrap gap-2">
                        {specialties.map((sp) => (
                            <button
                                type="button"
                                key={sp}
                                onClick={() => setSelectedSpecialty(sp)}
                                className={`px-4 py-1.5 rounded-full text-xs font-bold border transition-all ${
                                    selectedSpecialty === sp
                                        ? 'bg-black text-white border-black'
                                        : 'bg-white text-gray-700 border-gray-200 hover:border-black'
                                }`}
                            >
                                {sp}
                            </button>
                        ))}
                    </div>
                )}
            </div>

            {filtered.length === 0 ? (
                <div className="py-24 text-center bg-gray-50 rounded-[32px] border border-gray-100 space-y-4">
                    <p className="text-xl font-serif text-charcoal">검색 조건에 맞는 작가가 없습니다.</p>
                    <button
                        type="button"
                        onClick={() => {
                            setQuery('');
                            setSelectedSpecialty('전체');
                        }}
                        className="px-6 py-2.5 bg-black text-white rounded-full text-xs font-bold hover:bg-accent hover:text-charcoal transition-colors"
                    >
                        검색 초기화
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
                    {filtered.map((artist) => (
                        <ArtistCard key={artist._id} artist={artist} />
                    ))}
                </div>
            )}
        </div>
    );
}
