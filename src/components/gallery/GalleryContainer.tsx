'use client';

import { useState, useEffect, useRef } from 'react';
import GalleryItem from './GalleryItem';
import { getArtworks } from '@/app/actions/gallery';
import { Loader2, Search, RotateCcw, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { GENRES, STYLES, SUBJECTS, SPACES, SEASONS } from '@/lib/constants';
import { useRouter, useSearchParams } from 'next/navigation';

interface IGalleryArtwork {
    _id: string;
    title: string;
    artist_id?: {
        _id: string;
        name: string;
    };
    firebase_image_url: string;
    category: string;
    season?: string;
    space?: string;
    size?: string;
    material?: string;
    ho?: number;
    width?: number;
    height?: number;
    price: number;
    rental_price?: number;
    rental_status?: 'available' | 'processing' | 'rented' | 'unavailable' | 'sold';
    isWished?: boolean;
}

interface IGalleryFilter {
    category: string;
    style: string;
    subject: string;
    season: string;
    space: string;
    price_range: string;
    size: string;
    sort: string;
}

export default function GalleryContainer({
    initialArtworks,
    initialPagination
}: {
    initialArtworks: IGalleryArtwork[];
    initialPagination: {
        currentPage: number;
        totalPages: number;
        totalCount: number;
        hasMore: boolean;
    };
}) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const isInitialMount = useRef(true);

    const initialCategory = searchParams.get('category') || 'All';
    const initialSearch = searchParams.get('search') || '';

    const [artworks, setArtworks] = useState(initialArtworks);
    const [pagination, setPagination] = useState(initialPagination);
    const [loading, setLoading] = useState(false);
    const [filter, setFilter] = useState<IGalleryFilter>({
        category: initialCategory === 'all' ? 'All' : initialCategory,
        style: 'All',
        subject: 'All',
        season: 'All',
        space: 'All',
        price_range: 'All',
        size: 'All',
        sort: 'latest',
    });

    const [search, setSearch] = useState(initialSearch);
    const [debouncedSearch, setDebouncedSearch] = useState(initialSearch);
    const currentPageParam = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);

    // Debounce search input
    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(search);
        }, 400);
        return () => clearTimeout(timer);
    }, [search]);

    // 필터/검색/페이지 변경 시 로드 (초기 SSR 마운트 시 중복 덮어쓰기 방지)
    useEffect(() => {
        if (isInitialMount.current) {
            isInitialMount.current = false;
            return;
        }
        let cancelled = false;
        const fetchItems = async () => {
            setLoading(true);
            const res = await getArtworks({
                page: currentPageParam,
                limit: 20,
                filter,
                search: debouncedSearch,
            });
            if (!cancelled && res.success) {
                setArtworks(res.artworks);
                if (res.pagination) setPagination(res.pagination);
            }
            if (!cancelled) setLoading(false);
        };
        fetchItems();
        return () => {
            cancelled = true;
        };
    }, [filter, debouncedSearch, currentPageParam]);

    const handlePageChange = (newPage: number) => {
        const params = new URLSearchParams(searchParams.toString());
        params.set('page', newPage.toString());
        router.push(`/gallery?${params.toString()}`, { scroll: true });
    };

    const handleFilterChange = (newFilter: Partial<IGalleryFilter>) => {
        if (currentPageParam !== 1) {
            const params = new URLSearchParams(searchParams.toString());
            params.set('page', '1');
            router.replace(`/gallery?${params.toString()}`, { scroll: false });
        }
        setFilter((prev) => ({ ...prev, ...newFilter }));
    };

    const resetFilters = () => {
        if (currentPageParam !== 1 || searchParams.toString()) {
            router.replace('/gallery', { scroll: false });
        }
        setFilter({
            category: 'All',
            style: 'All',
            subject: 'All',
            season: 'All',
            space: 'All',
            price_range: 'All',
            size: 'All',
            sort: 'latest',
        });
        setSearch('');
        setDebouncedSearch('');
    };

    const hasActiveFilters = Object.entries(filter).some(
        ([key, v]) => key !== 'sort' && v !== 'All'
    ) || Boolean(debouncedSearch);

    return (
        <div className="space-y-12">
            {/* 검색 바 및 필터 바 헤더 */}
            <div className="flex flex-col gap-6">
                <div className="relative group max-w-2xl">
                    <Search className="absolute left-6 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 group-focus-within:text-black transition-colors" />
                    <input
                        id="gallery-search"
                        type="text"
                        placeholder="작품명 또는 작가명을 검색해보세요..."
                        value={search}
                        onChange={(e) => {
                            if (currentPageParam !== 1) {
                                const params = new URLSearchParams(searchParams.toString());
                                params.set('page', '1');
                                router.replace(`/gallery?${params.toString()}`, { scroll: false });
                            }
                            setSearch(e.target.value);
                        }}
                        className="w-full pl-16 pr-12 py-4 sm:py-5 bg-gray-50 border-none rounded-[30px] text-base sm:text-lg font-serif focus:ring-2 focus:ring-black/10 focus:bg-white transition-all outline-none placeholder:text-gray-500"
                        title="작품 검색"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute right-5 top-1/2 -translate-y-1/2 p-1.5 hover:bg-gray-100 rounded-full transition-colors"
                            title="검색어 초기화"
                            aria-label="검색어 초기화"
                        >
                            <X className="w-4 h-4 text-gray-600" />
                        </button>
                    )}
                </div>

                {/* 필터 바 (전역 Navbar 아래에 고정되도록 top-[72px]) */}
                <div className="sticky top-[72px] z-30 bg-white/95 backdrop-blur-xl py-4 sm:py-5 border-b border-gray-100 flex flex-wrap gap-y-3 gap-x-4 sm:gap-x-6 items-center justify-between">
                    <div className="flex flex-wrap gap-x-5 gap-y-3 items-center">
                        <div className="flex items-center gap-2">
                            <label htmlFor="filter-category" className="text-xs text-gray-600 font-bold tracking-wider">장르</label>
                            <select
                                id="filter-category"
                                value={filter.category}
                                onChange={(e) => handleFilterChange({ category: e.target.value })}
                                className="text-xs sm:text-sm border-none bg-transparent font-bold focus:ring-0 cursor-pointer p-0 hover:text-accent transition-colors"
                            >
                                <option value="All">전체</option>
                                {GENRES.map(g => <option key={g} value={g}>{g}</option>)}
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <label htmlFor="filter-style" className="text-xs text-gray-600 font-bold tracking-wider">스타일</label>
                            <select
                                id="filter-style"
                                value={filter.style}
                                onChange={(e) => handleFilterChange({ style: e.target.value })}
                                className="text-xs sm:text-sm border-none bg-transparent font-bold focus:ring-0 cursor-pointer p-0 hover:text-accent transition-colors"
                            >
                                <option value="All">전체</option>
                                {STYLES.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <label htmlFor="filter-subject" className="text-xs text-gray-600 font-bold tracking-wider">주제</label>
                            <select
                                id="filter-subject"
                                value={filter.subject}
                                onChange={(e) => handleFilterChange({ subject: e.target.value })}
                                className="text-xs sm:text-sm border-none bg-transparent font-bold focus:ring-0 cursor-pointer p-0 hover:text-accent transition-colors"
                            >
                                <option value="All">전체</option>
                                {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <label htmlFor="filter-space" className="text-xs text-gray-600 font-bold tracking-wider">공간</label>
                            <select
                                id="filter-space"
                                value={filter.space}
                                onChange={(e) => handleFilterChange({ space: e.target.value })}
                                className="text-xs sm:text-sm border-none bg-transparent font-bold focus:ring-0 cursor-pointer p-0 hover:text-accent transition-colors"
                            >
                                <option value="All">전체</option>
                                {SPACES.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <label htmlFor="filter-season" className="text-xs text-gray-600 font-bold tracking-wider">계절</label>
                            <select
                                id="filter-season"
                                value={filter.season}
                                onChange={(e) => handleFilterChange({ season: e.target.value })}
                                className="text-xs sm:text-sm border-none bg-transparent font-bold focus:ring-0 cursor-pointer p-0 hover:text-accent transition-colors"
                            >
                                <option value="All">전체</option>
                                {SEASONS.map(s => <option key={s} value={s}>{s}</option>)}
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <label htmlFor="filter-price" className="text-xs text-gray-600 font-bold tracking-wider">가격</label>
                            <select
                                id="filter-price"
                                value={filter.price_range}
                                onChange={(e) => handleFilterChange({ price_range: e.target.value })}
                                className="text-xs sm:text-sm border-none bg-transparent font-bold focus:ring-0 cursor-pointer p-0 hover:text-accent transition-colors"
                            >
                                <option value="All">전체</option>
                                <option value="0-1000000">100만원 이하</option>
                                <option value="1000000-5000000">100만 - 500만원</option>
                                <option value="5000000-10000000">500만 - 1000만원</option>
                                <option value="10000000">1000만원 이상</option>
                            </select>
                        </div>

                        <div className="flex items-center gap-2">
                            <label htmlFor="filter-size" className="text-xs text-gray-600 font-bold tracking-wider">크기</label>
                            <select
                                id="filter-size"
                                value={filter.size}
                                onChange={(e) => handleFilterChange({ size: e.target.value })}
                                className="text-xs sm:text-sm border-none bg-transparent font-bold focus:ring-0 cursor-pointer p-0 hover:text-accent transition-colors"
                            >
                                <option value="All">전체</option>
                                <option value="S">Small (~10호)</option>
                                <option value="M">Medium (11~30호)</option>
                                <option value="L">Large (31~60호)</option>
                                <option value="XL">X-Large (61호~)</option>
                            </select>
                        </div>
                    </div>

                    <div className="flex items-center gap-4">
                        <div className="flex items-center gap-2">
                            <label htmlFor="filter-sort" className="text-xs text-gray-600 font-bold">정렬</label>
                            <select
                                id="filter-sort"
                                value={filter.sort}
                                onChange={(e) => handleFilterChange({ sort: e.target.value })}
                                className="text-xs sm:text-sm border-none bg-transparent font-bold focus:ring-0 cursor-pointer p-0 hover:text-accent transition-colors"
                            >
                                <option value="latest">최신순</option>
                                <option value="price_asc">가격 낮은순</option>
                                <option value="price_desc">가격 높은순</option>
                            </select>
                        </div>
                        <button
                            type="button"
                            onClick={resetFilters}
                            className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-gray-600 hover:text-black transition-colors"
                        >
                            초기화
                            <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                    </div>
                </div>
            </div>

            {/* 활성 필터 태그 */}
            {hasActiveFilters && (
                <div className="flex flex-wrap gap-2 items-center">
                    <span className="text-xs font-bold uppercase text-gray-500 mr-2">적용된 필터</span>
                    {Object.entries(filter).map(([key, value]) => {
                        if (key === 'sort' || value === 'All') return null;
                        let displayValue = value;
                        if (key === 'price_range') {
                            if (value === '0-1000000') displayValue = '100만원 이하';
                            else if (value === '1000000-5000000') displayValue = '100만-500만';
                            else if (value === '5000000-10000000') displayValue = '500만-1000만';
                            else if (value === '10000000') displayValue = '1000만원 이상';
                        }
                        if (key === 'size') {
                            if (value === 'S') displayValue = 'Small (~10호)';
                            else if (value === 'M') displayValue = 'Medium (11~30호)';
                            else if (value === 'L') displayValue = 'Large (31~60호)';
                            else if (value === 'XL') displayValue = 'X-Large (61호~)';
                        }

                        return (
                            <button
                                type="button"
                                key={key}
                                onClick={() => handleFilterChange({ [key]: 'All' })}
                                className="flex items-center gap-1.5 px-4 py-1.5 bg-gray-100 hover:bg-black hover:text-white rounded-full text-xs sm:text-sm font-medium transition-all text-gray-700"
                            >
                                {displayValue}
                                <X size={14} />
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        onClick={resetFilters}
                        className="text-xs font-bold uppercase text-accent hover:underline ml-2"
                    >
                        전체 초기화
                    </button>
                </div>
            )}

            {/* 그리드 또는 빈 상태 */}
            {loading ? (
                <div className="py-32 flex justify-center">
                    <Loader2 className="animate-spin text-black opacity-40" size={32} />
                </div>
            ) : artworks.length === 0 ? (
                <div className="py-28 text-center bg-gray-50 rounded-[32px] border border-gray-100 px-6">
                    <p className="text-2xl font-serif italic text-charcoal mb-3">조건에 맞는 작품이 없습니다.</p>
                    <p className="text-sm text-gray-600 mb-8">검색어나 필터 조건을 변경해 다른 작품을 탐색해 보세요.</p>
                    <button
                        type="button"
                        onClick={resetFilters}
                        className="px-8 py-3.5 bg-charcoal text-white rounded-full text-xs font-bold uppercase tracking-widest hover:bg-accent transition-colors"
                    >
                        필터 초기화
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-16">
                    {artworks.map((art) => (
                        <GalleryItem
                            key={art._id}
                            artwork={{
                                ...art,
                                artist_name: art.artist_id?.name || '작가 미상',
                            }}
                        />
                    ))}
                </div>
            )}

            {/* 페이지네이션 */}
            {!loading && pagination.totalPages > 1 && (
                <div className="py-12 flex justify-center items-center gap-2">
                    <button
                        type="button"
                        onClick={() => handlePageChange(Math.max(1, pagination.currentPage - 1))}
                        disabled={pagination.currentPage === 1}
                        className="p-3 rounded-full hover:bg-gray-100 disabled:opacity-20 disabled:cursor-not-allowed transition-all"
                        title="이전 페이지"
                        aria-label="이전 페이지"
                    >
                        <ChevronLeft size={20} />
                    </button>

                    <div className="flex items-center gap-1 mx-4">
                        {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map((p) => {
                            if (
                                p === 1 ||
                                p === pagination.totalPages ||
                                (p >= pagination.currentPage - 2 && p <= pagination.currentPage + 2)
                            ) {
                                return (
                                    <button
                                        type="button"
                                        key={p}
                                        onClick={() => handlePageChange(p)}
                                        className={`w-10 h-10 rounded-full text-sm font-black transition-all ${
                                            pagination.currentPage === p
                                                ? 'bg-black text-white'
                                                : 'text-gray-600 hover:text-black hover:bg-gray-50'
                                        }`}
                                    >
                                        {p}
                                    </button>
                                );
                            }
                            if (
                                (p === 2 && pagination.currentPage > 4) ||
                                (p === pagination.totalPages - 1 && pagination.currentPage < pagination.totalPages - 3)
                            ) {
                                return <span key={p} className="text-gray-500 px-1">...</span>;
                            }
                            return null;
                        })}
                    </div>

                    <button
                        type="button"
                        onClick={() => handlePageChange(Math.min(pagination.totalPages, pagination.currentPage + 1))}
                        disabled={!pagination.hasMore}
                        className="p-3 rounded-full hover:bg-gray-100 disabled:opacity-20 disabled:cursor-not-allowed transition-all"
                        title="다음 페이지"
                        aria-label="다음 페이지"
                    >
                        <ChevronRight size={20} />
                    </button>
                </div>
            )}
        </div>
    );
}
