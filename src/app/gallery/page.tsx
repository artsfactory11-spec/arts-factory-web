import type { Metadata } from "next";
import dbConnect from "@/lib/mongodb";
import { getArtworks } from "@/app/actions/gallery";
import GalleryContainer from "@/components/gallery/GalleryContainer";

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: '전체 컬렉션 (갤러리)',
    description: '아트팩토리가 큐레이션한 현대 미술 원화 작품을 장르, 스타일, 호수, 가격대별로 탐색하고 구매 및 렌탈하실 수 있습니다.',
    alternates: {
        canonical: '/gallery',
    },
    openGraph: {
        title: 'ARTS FACTORY | 전체 컬렉션',
        description: '엄선된 현대 미술 원화 작품 전체 컬렉션',
        type: 'website',
    },
};

interface Props {
    searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}

const pickStr = (val: string | string[] | undefined) => (typeof val === 'string' ? val : undefined);

export default async function GalleryPage({ searchParams }: Props) {
    await dbConnect();

    const sp = await searchParams;

    const category = pickStr(sp.category);
    const style = pickStr(sp.style);
    const subject = pickStr(sp.subject);
    const season = pickStr(sp.season);
    const space = pickStr(sp.space);
    const size = pickStr(sp.size);
    const sort = pickStr(sp.sort) || 'latest';
    const availableOnly = pickStr(sp.availableOnly) === '1' || pickStr(sp.availableOnly) === 'true';
    const search = pickStr(sp.search) || '';
    const page = Math.max(1, parseInt(pickStr(sp.page) || '1', 10) || 1);
    const limitParam = parseInt(pickStr(sp.limit) || '20', 10);
    const limit = limitParam === 40 ? 40 : 20;

    let priceRange = pickStr(sp.price_range);
    if (!priceRange) {
        const minPrice = pickStr(sp.minPrice);
        const maxPrice = pickStr(sp.maxPrice);
        if (minPrice !== undefined || maxPrice !== undefined) {
            priceRange = `${minPrice || 0}-${maxPrice || ''}`;
        }
    }

    const res = await getArtworks({
        page,
        limit,
        filter: {
            category: category && category !== 'all' && category !== 'All' ? category : undefined,
            style: style && style !== 'All' ? style : undefined,
            subject: subject && subject !== 'All' ? subject : undefined,
            season: season && season !== 'All' ? season : undefined,
            space: space && space !== 'All' ? space : undefined,
            price_range: priceRange && priceRange !== 'All' ? priceRange : undefined,
            size: size && size !== 'All' ? size : undefined,
            sort,
            availableOnly,
        },
        search,
    });

    const artworks = res.success ? res.artworks : [];
    const pagination = res.pagination || { currentPage: 1, totalPages: 1, totalCount: 0, hasMore: false };

    return (
        <main className="min-h-screen bg-white pt-8 sm:pt-10 pb-20">
            <div className="max-w-7xl mx-auto px-6 lg:px-12">
                <header className="mb-10">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase mb-3 block">아카이브</span>
                    <h1 className="text-4xl sm:text-6xl font-serif font-light tracking-tight">전체 컬렉션</h1>
                    <p className="text-gray-600 mt-4 text-base sm:text-lg font-serif max-w-xl">
                        아트팩토리가 엄선한 동시대 원화 작품을 취향과 공간에 맞게 탐색해 보세요.
                    </p>
                </header>

                <GalleryContainer initialArtworks={artworks} initialPagination={pagination} />
            </div>
        </main>
    );
}
