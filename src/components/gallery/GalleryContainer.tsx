'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import GalleryItem from './GalleryItem';
import { getArtworks } from '@/app/actions/gallery';
import { Loader2, Search, RotateCcw, X, ChevronLeft, ChevronRight, SlidersHorizontal, CheckCircle2 } from 'lucide-react';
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
    availableOnly: boolean;
}

function readFilterFromParams(sp: URLSearchParams): IGalleryFilter {
    const rawCat = sp.get('category') || 'All';
    return {
        category: rawCat === 'all' ? 'All' : rawCat,
        style: sp.get('style') || 'All',
        subject: sp.get('subject') || 'All',
        season: sp.get('season') || 'All',
        space: sp.get('space') || 'All',
        price_range: sp.get('price_range') || 'All',
        size: sp.get('size') || 'All',
        sort: sp.get('sort') || 'latest',
        availableOnly: sp.get('availableOnly') === '1' || sp.get('availableOnly') === 'true',
    };
}

function buildQueryString(f: IGalleryFilter, searchStr: string, page: number, limit: number): string {
    const params = new URLSearchParams();
    if (f.category !== 'All') params.set('category', f.category);
    if (f.style !== 'All') params.set('style', f.style);
    if (f.subject !== 'All') params.set('subject', f.subject);
    if (f.season !== 'All') params.set('season', f.season);
    if (f.space !== 'All') params.set('space', f.space);
    if (f.price_range !== 'All') params.set('price_range', f.price_range);
    if (f.size !== 'All') params.set('size', f.size);
    if (f.sort && f.sort !== 'latest') params.set('sort', f.sort);
    if (f.availableOnly) params.set('availableOnly', '1');
    if (searchStr.trim()) params.set('search', searchStr.trim());
    if (page > 1) params.set('page', String(page));
    if (limit === 40) params.set('limit', '40');
    return params.toString();
}

const FILTER_LABELS: Record<string, string> = {
    category: '장르',
    style: '스타일',
    subject: '주제',
    space: '공간',
    season: '계절',
    price_range: '가격',
    size: '크기',
};

const SELECT_PILL_CLASS =
    'rounded-full border border-gray-200 bg-white px-3 py-1.5 text-xs sm:text-sm font-bold text-charcoal whitespace-nowrap shrink-0 cursor-pointer hover:border-black focus:outline-none focus:ring-2 focus:ring-black/20 focus:border-black transition-all';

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

    const [artworks, setArtworks] = useState(initialArtworks);
    const [pagination, setPagination] = useState(initialPagination);
    const [loading, setLoading] = useState(false);
    const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

    const [filter, setFilter] = useState<IGalleryFilter>(() => readFilterFromParams(searchParams));
    const [search, setSearch] = useState(() => searchParams.get('search') || '');
    const [debouncedSearch, setDebouncedSearch] = useState(() => searchParams.get('search') || '');
    const [page, setPage] = useState(() => Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1));
    const [limit, setLimit] = useState(() => (parseInt(searchParams.get('limit') || '20', 10) === 40 ? 40 : 20));

    // 브라우저 뒤로가기/앞으로가기 시 URL 파라미터 재동기화 (직접 푸시한 URL 변경은 검색 입력을 덮어쓰지 않음)
    const [lastInternalQs, setLastInternalQs] = useState<string | null>(null);
    const spKey = searchParams.toString();
    const [prevSpKey, setPrevSpKey] = useState(spKey);
    if (prevSpKey !== spKey) {
        setPrevSpKey(spKey);
        if (lastInternalQs === spKey) {
            setLastInternalQs(null);
        } else {
            const nextFilter = readFilterFromParams(searchParams);
            const nextSearch = searchParams.get('search') || '';
            const nextPage = Math.max(1, parseInt(searchParams.get('page') || '1', 10) || 1);
            const nextLimit = parseInt(searchParams.get('limit') || '20', 10) === 40 ? 40 : 20;
            setFilter((prev) => (JSON.stringify(prev) === JSON.stringify(nextFilter) ? prev : nextFilter));
            setSearch((prev) => (prev === nextSearch ? prev : nextSearch));
            setDebouncedSearch((prev) => (prev === nextSearch ? prev : nextSearch));
            setPage((prev) => (prev === nextPage ? prev : nextPage));
            setLimit((prev) => (prev === nextLimit ? prev : nextLimit));
        }
    }

    // 검색어 디바운스 후 URL 동기화
    useEffect(() => {
        const timer = setTimeout(() => {
            if (search !== debouncedSearch) {
                setDebouncedSearch(search);
                setPage(1);
                const qs = buildQueryString(filter, search, 1, limit);
                setLastInternalQs(qs);
                router.replace(qs ? `/gallery?${qs}` : '/gallery', { scroll: false });
            }
        }, 380);
        return () => clearTimeout(timer);
    }, [search, debouncedSearch, filter, limit, router]);

    // 현재 갤러리 URL을 sessionStorage에 저장 (작품 상세 → 목록 돌아가기 복원용)
    useEffect(() => {
        const qs = buildQueryString(filter, debouncedSearch, page, limit);
        const fullUrl = qs ? `/gallery?${qs}` : '/gallery';
        try {
            sessionStorage.setItem('artsfactory_last_gallery_url', fullUrl);
        } catch {
            // ignore
        }
    }, [filter, debouncedSearch, page, limit]);

    // 필터/검색/페이지/limit 변경 시 데이터 로드 (최초 SSR 마운트 제외)
    useEffect(() => {
        if (isInitialMount.current) {
            isInitialMount.current = false;
            return;
        }
        let cancelled = false;
        const fetchItems = async () => {
            setLoading(true);
            const res = await getArtworks({
                page,
                limit,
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
    }, [filter, debouncedSearch, page, limit]);

    const syncUrl = useCallback(
        (nextFilter: IGalleryFilter, nextSearch: string, nextPage: number, nextLimit: number, scroll = false) => {
            const qs = buildQueryString(nextFilter, nextSearch, nextPage, nextLimit);
            setLastInternalQs(qs);
            const target = qs ? `/gallery?${qs}` : '/gallery';
            if (scroll) {
                router.push(target, { scroll: true });
            } else {
                router.replace(target, { scroll: false });
            }
        },
        [router]
    );

    const handlePageChange = (newPage: number) => {
        setPage(newPage);
        syncUrl(filter, debouncedSearch, newPage, limit, true);
    };

    const handleFilterChange = (patch: Partial<IGalleryFilter>) => {
        const nextFilter = { ...filter, ...patch };
        setFilter(nextFilter);
        setPage(1);
        syncUrl(nextFilter, debouncedSearch, 1, limit, false);
    };

    const handleLimitChange = (newLimit: number) => {
        setLimit(newLimit);
        setPage(1);
        syncUrl(filter, debouncedSearch, 1, newLimit, false);
    };

    const resetFilters = () => {
        const defaultFilter: IGalleryFilter = {
            category: 'All',
            style: 'All',
            subject: 'All',
            season: 'All',
            space: 'All',
            price_range: 'All',
            size: 'All',
            sort: 'latest',
            availableOnly: false,
        };
        setFilter(defaultFilter);
        setSearch('');
        setDebouncedSearch('');
        setPage(1);
        syncUrl(defaultFilter, '', 1, limit, false);
    };

    const activeFilterCount =
        Object.entries(filter).filter(
            ([key, v]) => key !== 'sort' && key !== 'availableOnly' && v !== 'All'
        ).length + (filter.availableOnly ? 1 : 0);

    const hasActiveFilters = activeFilterCount > 0 || Boolean(debouncedSearch.trim());

    const renderFilterSelects = () => (
        <>
            <div className="flex items-center gap-1.5">
                <label htmlFor="filter-category" className="text-xs text-gray-600 font-bold">장르</label>
                <select
                    id="filter-category"
                    value={filter.category}
                    onChange={(e) => handleFilterChange({ category: e.target.value })}
                    className={SELECT_PILL_CLASS}
                >
                    <option value="All">전체</option>
                    {GENRES.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
            </div>

            <div className="flex items-center gap-1.5">
                <label htmlFor="filter-style" className="text-xs text-gray-600 font-bold">스타일</label>
                <select
                    id="filter-style"
                    value={filter.style}
                    onChange={(e) => handleFilterChange({ style: e.target.value })}
                    className={SELECT_PILL_CLASS}
                >
                    <option value="All">전체</option>
                    {STYLES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
            </div>

            <div className="flex items-center gap-1.5">
                <label htmlFor="filter-subject" className="text-xs text-gray-600 font-bold">주제</label>
                <select
                    id="filter-subject"
                    value={filter.subject}
                    onChange={(e) => handleFilterChange({ subject: e.target.value })}
                    className={SELECT_PILL_CLASS}
                >
                    <option value="All">전체</option>
                    {SUBJECTS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
            </div>

            <div className="flex items-center gap-1.5">
                <label htmlFor="filter-space" className="text-xs text-gray-600 font-bold">공간</label>
                <select
                    id="filter-space"
                    value={filter.space}
                    onChange={(e) => handleFilterChange({ space: e.target.value })}
                    className={SELECT_PILL_CLASS}
                >
                    <option value="All">전체</option>
                    {SPACES.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
            </div>

            <div className="flex items-center gap-1.5">
                <label htmlFor="filter-season" className="text-xs text-gray-600 font-bold">계절</label>
                <select
                    id="filter-season"
                    value={filter.season}
                    onChange={(e) => handleFilterChange({ season: e.target.value })}
                    className={SELECT_PILL_CLASS}
                >
                    <option value="All">전체</option>
                    {SEASONS.map(s => <option key={s} value={s}>{s}</option>)}
                </select>
            </div>

            <div className="flex items-center gap-1.5">
                <label htmlFor="filter-price" className="text-xs text-gray-600 font-bold">가격</label>
                <select
                    id="filter-price"
                    value={filter.price_range}
                    onChange={(e) => handleFilterChange({ price_range: e.target.value })}
                    className={SELECT_PILL_CLASS}
                >
                    <option value="All">전체</option>
                    <option value="0-1000000">100만원 이하</option>
                    <option value="1000000-5000000">100만~500만원</option>
                    <option value="5000000-10000000">500만~1,000만원</option>
                    <option value="10000000">1,000만원 이상</option>
                </select>
            </div>

            <div className="flex items-center gap-1.5">
                <label htmlFor="filter-size" className="text-xs text-gray-600 font-bold">크기</label>
                <select
                    id="filter-size"
                    value={filter.size}
                    onChange={(e) => handleFilterChange({ size: e.target.value })}
                    className={SELECT_PILL_CLASS}
                >
                    <option value="All">전체</option>
                    <option value="S">소형 (~10호)</option>
                    <option value="M">중형 (11~30호)</option>
                    <option value="L">대형 (31~60호)</option>
                    <option value="XL">특대형 (61호~)</option>
                </select>
            </div>
        </>
    );

    const searchInputRef = useRef<HTMLInputElement>(null);

    // Navbar 검색 아이콘(/gallery?focus=search) 클릭 시 검색창 자동 포커스
    const focusParam = searchParams.get('focus');
    useEffect(() => {
        if (focusParam === 'search' && searchInputRef.current) {
            searchInputRef.current.scrollIntoView({ behavior: 'smooth', block: 'center' });
            searchInputRef.current.focus();
        }
    }, [focusParam]);

    return (
        <div className="space-y-8 sm:space-y-10">
            {/* 검색 바 */}
            <div className="flex flex-col gap-4">
                <div className="relative group max-w-2xl">
                    <Search className="absolute left-5 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-500 group-focus-within:text-black transition-colors" />
                    <input
                        ref={searchInputRef}
                        id="gallery-search"
                        type="text"
                        aria-label="작품명 또는 작가명 검색"
                        placeholder="작품명 또는 작가명을 검색해보세요..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        className="w-full pl-14 pr-12 py-3.5 sm:py-4 bg-gray-50 border border-gray-200 rounded-full text-sm sm:text-base focus:ring-2 focus:ring-black/15 focus:border-black focus:bg-white transition-all outline-none placeholder:text-gray-500"
                        title="작품 검색"
                    />
                    {search && (
                        <button
                            type="button"
                            onClick={() => setSearch('')}
                            className="absolute right-4 top-1/2 -translate-y-1/2 p-1.5 hover:bg-gray-200 rounded-full transition-colors"
                            title="검색어 초기화"
                            aria-label="검색어 초기화"
                        >
                            <X className="w-4 h-4 text-gray-600" />
                        </button>
                    )}
                </div>

                {/* 컴팩트 상단 고정 필터 바 */}
                <div className="sticky top-[72px] z-30 bg-white/95 backdrop-blur-xl py-3 sm:py-4 border-y border-gray-100 space-y-3">
                    {/* 1행: 결과 건수 + 이용가능 토글 + 모바일 필터 토글 + 정렬/개수 */}
                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                        <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                            <span className="text-xs sm:text-sm font-black text-charcoal">
                                총 <span className="text-accent">{pagination.totalCount.toLocaleString()}</span>점
                            </span>

                            <button
                                type="button"
                                onClick={() => handleFilterChange({ availableOnly: !filter.availableOnly })}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                                    filter.availableOnly
                                        ? 'bg-black text-white border-black'
                                        : 'bg-white text-gray-700 border-gray-200 hover:border-black'
                                }`}
                            >
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                이용 가능만 보기
                            </button>

                            {/* 모바일 상세 필터 열기 버튼 */}
                            <button
                                type="button"
                                onClick={() => setMobileFiltersOpen((v) => !v)}
                                className={`lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold border transition-all ${
                                    mobileFiltersOpen || activeFilterCount > 0
                                        ? 'bg-surface border-black text-black'
                                        : 'bg-white border-gray-200 text-gray-700'
                                }`}
                                aria-expanded={mobileFiltersOpen}
                            >
                                <SlidersHorizontal className="w-3.5 h-3.5" />
                                상세 필터{activeFilterCount > 0 ? ` (${activeFilterCount})` : ''}
                            </button>
                        </div>

                        <div className="flex items-center gap-2 sm:gap-3">
                            <select
                                id="filter-sort"
                                aria-label="정렬 기준"
                                value={filter.sort}
                                onChange={(e) => handleFilterChange({ sort: e.target.value })}
                                className={SELECT_PILL_CLASS}
                            >
                                <option value="latest">최신순</option>
                                <option value="price_asc">가격 낮은순</option>
                                <option value="price_desc">가격 높은순</option>
                            </select>
                            <select
                                aria-label="페이지당 표시 개수"
                                value={limit}
                                onChange={(e) => handleLimitChange(Number(e.target.value))}
                                className={`hidden sm:inline-block ${SELECT_PILL_CLASS}`}
                            >
                                <option value={20}>20개씩</option>
                                <option value={40}>40개씩</option>
                            </select>
                            {hasActiveFilters && (
                                <button
                                    type="button"
                                    onClick={resetFilters}
                                    className="inline-flex items-center gap-1 text-xs font-bold text-gray-600 hover:text-black px-2 py-1"
                                >
                                    <RotateCcw className="w-3.5 h-3.5" />
                                    <span className="hidden sm:inline">초기화</span>
                                </button>
                            )}
                        </div>
                    </div>

                    {/* 2행: 데스크톱 상시 노출 / 모바일 접이식 상세 필터 */}
                    <div className={`${mobileFiltersOpen ? 'flex' : 'hidden lg:flex'} flex-wrap items-center gap-2.5 pt-2 border-t border-gray-50`}>
                        {renderFilterSelects()}
                    </div>
                </div>
            </div>

            {/* 활성 필터 & 검색어 칩 */}
            {hasActiveFilters && (
                <div className="flex flex-wrap gap-2 items-center">
                    <span className="text-xs font-bold text-gray-500 mr-1">적용 중</span>
                    {debouncedSearch.trim() && (
                        <button
                            type="button"
                            onClick={() => {
                                setSearch('');
                                setDebouncedSearch('');
                                setPage(1);
                                syncUrl(filter, '', 1, limit, false);
                            }}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-charcoal text-white rounded-full text-xs font-bold hover:bg-accent hover:text-charcoal transition-colors"
                        >
                            검색: &ldquo;{debouncedSearch.trim()}&rdquo;
                            <X size={13} />
                        </button>
                    )}
                    {filter.availableOnly && (
                        <button
                            type="button"
                            onClick={() => handleFilterChange({ availableOnly: false })}
                            className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gray-100 hover:bg-black hover:text-white rounded-full text-xs font-bold transition-all text-gray-700"
                        >
                            이용 가능만 보기
                            <X size={13} />
                        </button>
                    )}
                    {Object.entries(filter).map(([key, value]) => {
                        if (key === 'sort' || key === 'availableOnly' || value === 'All' || typeof value !== 'string') return null;
                        let displayValue = value;
                        if (key === 'price_range') {
                            if (value === '0-1000000') displayValue = '100만원 이하';
                            else if (value === '1000000-5000000') displayValue = '100만~500만원';
                            else if (value === '5000000-10000000') displayValue = '500만~1,000만원';
                            else if (value === '10000000') displayValue = '1,000만원 이상';
                        }
                        if (key === 'size') {
                            if (value === 'S') displayValue = '소형 (~10호)';
                            else if (value === 'M') displayValue = '중형 (11~30호)';
                            else if (value === 'L') displayValue = '대형 (31~60호)';
                            else if (value === 'XL') displayValue = '특대형 (61호~)';
                        }

                        return (
                            <button
                                type="button"
                                key={key}
                                onClick={() => handleFilterChange({ [key]: 'All' })}
                                className="flex items-center gap-1.5 px-3.5 py-1.5 bg-gray-100 hover:bg-black hover:text-white rounded-full text-xs font-bold transition-all text-gray-700"
                            >
                                {FILTER_LABELS[key] ? `${FILTER_LABELS[key]}: ` : ''}{displayValue}
                                <X size={13} />
                            </button>
                        );
                    })}
                    <button
                        type="button"
                        onClick={resetFilters}
                        className="text-xs font-bold text-accent hover:underline ml-1"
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
                <div className="py-24 text-center bg-gray-50 rounded-[32px] border border-gray-100 px-6">
                    <p className="text-2xl font-serif text-charcoal mb-3">조건에 맞는 작품이 없습니다.</p>
                    <p className="text-sm text-gray-600 mb-8">검색어나 필터 조건을 변경해 다른 작품을 탐색해 보세요.</p>
                    <button
                        type="button"
                        onClick={resetFilters}
                        className="px-8 py-3.5 bg-charcoal text-white rounded-full text-xs font-bold hover:bg-accent hover:text-charcoal transition-colors"
                    >
                        필터 초기화
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-8 gap-y-12">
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

            {/* 페이지네이션 (모바일 축약 / 데스크톱 숫자) */}
            {!loading && pagination.totalPages > 1 && (
                <div className="py-10 flex justify-center items-center gap-2">
                    <button
                        type="button"
                        onClick={() => handlePageChange(Math.max(1, pagination.currentPage - 1))}
                        disabled={pagination.currentPage === 1}
                        className="p-2.5 sm:p-3 rounded-full border border-gray-200 hover:bg-gray-100 disabled:opacity-25 disabled:cursor-not-allowed transition-all"
                        title="이전 페이지"
                        aria-label="이전 페이지"
                    >
                        <ChevronLeft size={18} />
                    </button>

                    {/* 모바일 컴팩트 표시 */}
                    <span className="sm:hidden px-4 text-sm font-bold text-charcoal">
                        {pagination.currentPage} <span className="text-gray-500">/ {pagination.totalPages}</span>
                    </span>

                    {/* 태블릿·데스크톱 페이지 번호 */}
                    <div className="hidden sm:flex items-center gap-1 mx-3">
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
                        className="p-2.5 sm:p-3 rounded-full border border-gray-200 hover:bg-gray-100 disabled:opacity-25 disabled:cursor-not-allowed transition-all"
                        title="다음 페이지"
                        aria-label="다음 페이지"
                    >
                        <ChevronRight size={18} />
                    </button>
                </div>
            )}
        </div>
    );
}
