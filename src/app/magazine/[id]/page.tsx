export const revalidate = 60;

import { fetchPublishedMagazineById } from "@/lib/queries";
import { getSiteBaseUrl, safeJsonLd } from "@/lib/jsonld";
import Link from "next/link";
import NextImage from "next/image";
import { notFound } from "next/navigation";
import { Eye, ChevronLeft, Calendar, User } from "lucide-react";
import ShareButton from "@/components/magazine/ShareButton";
import { Metadata, ResolvingMetadata } from "next";
import MagazineEditorial from "@/components/magazine/MagazineEditorial";

interface Props {
    params: Promise<{ id: string }>;
}

export async function generateMetadata(
    { params }: Props,
    parent: ResolvingMetadata
): Promise<Metadata> {
    const { id } = await params;
    const magazine = await fetchPublishedMagazineById(id, false);
    if (!magazine) return { title: 'Magazine' };

    const previousImages = (await parent).openGraph?.images || [];
    const plainDesc = magazine.content?.replace(/<[^>]*>?/gm, '').substring(0, 160);

    return {
        title: magazine.title,
        description: plainDesc,
        alternates: {
            canonical: `/magazine/${id}`,
        },
        openGraph: {
            title: magazine.title,
            description: plainDesc,
            images: [magazine.thumbnail_url, ...previousImages],
            type: 'article',
        },
    };
}

export default async function MagazineDetailPage({ params }: Props) {
    const { id } = await params;
    const magazine = await fetchPublishedMagazineById(id, true);

    if (!magazine) {
        notFound();
    }

    // 한글 기준 읽기 시간 계산 (분당 약 500자)
    const charCount = (magazine.content || '').replace(/<[^>]*>?/gm, '').replace(/\s+/g, '').length;
    const readTime = Math.max(1, Math.ceil(charCount / 500));

    const baseUrl = getSiteBaseUrl();
    const plainSummary = (magazine.content || '').replace(/<[^>]*>?/gm, '').substring(0, 200);
    const articleJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Article',
        headline: magazine.title,
        description: plainSummary,
        image: magazine.thumbnail_url,
        url: `${baseUrl}/magazine/${id}`,
        datePublished: magazine.createdAt,
        dateModified: magazine.updatedAt || magazine.createdAt,
        author: {
            '@type': 'Person',
            name: magazine.author || '아트팩토리',
        },
        publisher: {
            '@type': 'Organization',
            name: 'ARTS FACTORY',
            logo: {
                '@type': 'ImageObject',
                url: `${baseUrl}/opengraph-image.png`,
            },
        },
    };

    return (
        <main className="min-h-screen bg-white">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(articleJsonLd) }}
            />
            {/* 상단 뒤로가기 바 */}
            <div className="max-w-7xl mx-auto px-6 lg:px-12 pt-8">
                <div className="flex justify-between items-center py-4 border-b border-gray-100">
                    <Link href="/magazine?tab=magazine" className="flex items-center gap-2 text-gray-600 hover:text-black transition-all font-bold text-xs sm:text-sm group">
                        <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" /> 매거진 목록으로
                    </Link>
                </div>
            </div>

            {/* Article Header */}
            <header className="pt-16 pb-20 px-6 lg:px-12">
                <div className="max-w-4xl mx-auto">
                    <div className="flex flex-col items-center text-center space-y-8">
                        <div className="flex items-center gap-4">
                            <span className="px-6 py-2 bg-black text-white text-xs font-black rounded-full shadow-2xl shadow-black/20">
                                {magazine.category}
                            </span>
                            <span className="text-xs font-bold text-gray-500">
                                약 {readTime}분 소요
                            </span>
                        </div>
                        <h1 className="text-4xl md:text-7xl font-black tracking-tighter text-black leading-[1.05]">
                            {magazine.title}
                        </h1>
                        <div className="flex flex-wrap items-center justify-center gap-6 sm:gap-12 text-xs font-bold text-gray-500 border-y border-gray-100 py-6 w-full">
                            <span className="flex items-center gap-2"><Calendar className="w-4 h-4" /> {new Date(magazine.createdAt).toLocaleDateString('ko-KR')}</span>
                            <span className="flex items-center gap-2"><User className="w-4 h-4" /> {magazine.author || '아트팩토리'}</span>
                            <span className="flex items-center gap-2"><Eye className="w-4 h-4" /> 조회 {(magazine.view_count || 0).toLocaleString()}</span>
                        </div>
                    </div>
                </div>
            </header>

            {/* Thumbnail */}
            <div className="px-6 lg:px-12">
                <div className="max-w-7xl mx-auto aspect-[16/9] sm:aspect-[21/9] rounded-3xl sm:rounded-[48px] overflow-hidden shadow-2xl shadow-black/5 bg-gray-50 border border-gray-100 relative">
                    <NextImage
                        src={magazine.thumbnail_url}
                        alt={magazine.title}
                        fill
                        sizes="(max-width: 1280px) 100vw, 1280px"
                        className="object-cover"
                        priority
                        placeholder="blur"
                        blurDataURL="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="
                    />
                </div>
            </div>

            {/* Content */}
            <article className="max-w-4xl mx-auto px-6 py-12 sm:py-24">
                <MagazineEditorial content={magazine.content || ''} />

                {/* Share/Actions */}
                <div className="mt-32 pt-20 border-t border-gray-50 flex flex-col items-center gap-12 text-center">
                    <div className="space-y-4">
                        <p className="text-xs font-bold text-gray-500">이 기사가 도움이 되셨나요?</p>
                        <ShareButton title={magazine.title} />
                    </div>
                    <Link
                        href="/magazine?tab=magazine"
                        className="text-gray-600 hover:text-black transition-colors font-bold text-sm border-b border-transparent hover:border-black pb-1"
                    >
                        다른 기사 더 보기
                    </Link>
                </div>
            </article>

        </main>
    );
}
