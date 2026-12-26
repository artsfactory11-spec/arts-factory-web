export const revalidate = 60;

import { fetchPublishedMagazineById } from "@/lib/queries";
import { getSiteBaseUrl, safeJsonLd } from "@/lib/jsonld";
import Link from "next/link";
import NextImage from "next/image";
import { notFound } from "next/navigation";
import { Eye, ChevronLeft, Calendar, User, Heart, MessageCircle } from "lucide-react";
import ShareButton from "@/components/magazine/ShareButton";
import { Metadata, ResolvingMetadata } from "next";
import MagazineEditorial from "@/components/magazine/MagazineEditorial";
import ImageMagazineViewer from "@/components/magazine/ImageMagazineViewer";
import MagazineEngagementSection from "@/components/magazine/MagazineEngagementSection";

interface Props {
    params: Promise<{ id: string }>;
}

function getMagazinePlainSummary(magazine: {
    title: string;
    summary?: string;
    content?: string;
}, maxLen = 160): string {
    const cleanSummary = (magazine.summary || '').trim();
    if (cleanSummary) return cleanSummary.slice(0, maxLen);
    const stripped = (magazine.content || '')
        .replace(/<[^>]*>?/gm, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
    if (stripped) return stripped.slice(0, maxLen);
    return `${magazine.title} — 아트팩토리 매거진`;
}

export async function generateMetadata(
    { params }: Props,
    parent: ResolvingMetadata
): Promise<Metadata> {
    const { id } = await params;
    const magazine = await fetchPublishedMagazineById(id, false);
    if (!magazine) return { title: 'Magazine' };

    const previousImages = (await parent).openGraph?.images || [];
    const plainDesc = getMagazinePlainSummary(magazine, 160);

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
        twitter: {
            card: 'summary_large_image',
            title: magazine.title,
            description: plainDesc,
            images: [magazine.thumbnail_url],
        },
    };
}

export default async function MagazineDetailPage({ params }: Props) {
    const { id } = await params;
    const magazine = await fetchPublishedMagazineById(id, true);

    if (!magazine) {
        notFound();
    }

    const pages: { url: string; caption?: string }[] = Array.isArray(magazine.pages)
        ? magazine.pages.filter((p: { url?: string }) => Boolean(p?.url))
        : [];
    const isImageMagazine = magazine.layoutType === 'image_magazine' && pages.length > 0;
    const showSeparateThumbnail =
        !isImageMagazine || (pages[0]?.url !== magazine.thumbnail_url && Boolean(magazine.thumbnail_url));

    // 한글 기준 읽기 시간 계산 (분당 약 500자)
    const charCount = (magazine.content || '').replace(/<[^>]*>?/gm, '').replace(/\s+/g, '').length;
    const readTime = Math.max(1, Math.ceil(charCount / 500));

    const baseUrl = getSiteBaseUrl();
    const plainSummary = getMagazinePlainSummary(magazine, 200);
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
                <div className="flex justify-between items-center py-4 border-b border-gray-100 gap-4">
                    <Link href="/magazine?tab=magazine" className="flex items-center gap-2 text-gray-600 hover:text-black transition-all font-bold text-xs sm:text-sm group">
                        <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" /> 매거진 목록으로
                    </Link>
                    <ShareButton
                        title={magazine.title}
                        summary={plainSummary}
                        path={`/magazine/${id}`}
                        variant="header"
                    />
                </div>
            </div>

            {/* Article Header */}
            <header className="pt-12 sm:pt-16 pb-12 sm:pb-16 px-6 lg:px-12">
                <div className="max-w-4xl mx-auto">
                    <div className="flex flex-col items-center text-center space-y-6 sm:space-y-8">
                        <div className="flex items-center gap-4">
                            <span className="px-6 py-2 bg-black text-white text-xs font-black rounded-full shadow-2xl shadow-black/20">
                                {magazine.category}
                            </span>
                            <span className="text-xs font-bold text-gray-500">
                                {isImageMagazine ? `총 ${pages.length}페이지` : `약 ${readTime}분 소요`}
                            </span>
                        </div>
                        <h1 className="text-3xl sm:text-4xl md:text-6xl font-black tracking-tighter text-black leading-[1.12] break-keep">
                            {magazine.title}
                        </h1>
                        {isImageMagazine && magazine.summary && (
                            <p className="max-w-2xl text-sm sm:text-base text-gray-600 leading-relaxed break-keep">
                                {magazine.summary}
                            </p>
                        )}
                        <div className="flex flex-wrap items-center justify-center gap-5 sm:gap-10 text-xs font-bold text-gray-500 border-y border-gray-100 py-5 sm:py-6 w-full">
                            <span className="flex items-center gap-2"><Calendar className="w-4 h-4" /> {new Date(magazine.createdAt).toLocaleDateString('ko-KR')}</span>
                            <span className="flex items-center gap-2"><User className="w-4 h-4" /> {magazine.author || '아트팩토리'}</span>
                            <span className="flex items-center gap-2 tabular-nums"><Eye className="w-4 h-4" /> 조회 {(magazine.view_count || 0).toLocaleString()}</span>
                            <span className="flex items-center gap-1.5 tabular-nums"><Heart className="w-4 h-4 text-rose-500" /> {(magazine.like_count || 0).toLocaleString()}</span>
                            <a href="#comments" className="flex items-center gap-1.5 tabular-nums hover:text-black transition-colors"><MessageCircle className="w-4 h-4" /> {(magazine.comment_count || 0).toLocaleString()}</a>
                        </div>
                    </div>
                </div>
            </header>

            {/* Thumbnail (텍스트 기사 또는 별도 표지 썸네일 지정 시에만 노출) */}
            {showSeparateThumbnail && (
                <div className="px-6 lg:px-12 mb-8 sm:mb-12">
                    <div
                        className={`mx-auto rounded-3xl sm:rounded-[48px] overflow-hidden shadow-2xl shadow-black/5 border border-gray-100 relative ${
                            isImageMagazine
                                ? 'max-w-5xl aspect-[16/9] bg-[#F7F6F3]'
                                : 'max-w-7xl aspect-[16/9] sm:aspect-[21/9] bg-gray-50'
                        }`}
                    >
                        <NextImage
                            src={magazine.thumbnail_url}
                            alt={magazine.title}
                            fill
                            sizes="(max-width: 1280px) 100vw, 1280px"
                            className={isImageMagazine ? 'object-contain' : 'object-cover'}
                            priority
                            placeholder="blur"
                            blurDataURL="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8/5+hHgAHggJ/PchI7wAAAABJRU5ErkJggg=="
                        />
                    </div>
                </div>
            )}

            {/* Content */}
            {isImageMagazine ? (
                <section className="pt-2 pb-12 sm:pb-20">
                    <ImageMagazineViewer
                        title={magazine.title}
                        pages={pages}
                        defaultViewMode={magazine.defaultViewMode === 'slide' ? 'slide' : 'vertical'}
                    />

                    {magazine.content && magazine.content.trim().length > 0 && (
                        <article className="max-w-4xl mx-auto px-6 pt-14 sm:pt-20">
                            <MagazineEditorial content={magazine.content} />
                        </article>
                    )}

                    <MagazineEngagementSection
                        magazineId={id}
                        title={magazine.title}
                        summary={plainSummary}
                        initialLikeCount={magazine.like_count || 0}
                        initialCommentCount={magazine.comment_count || 0}
                        backLabel="다른 매거진 더 보기"
                    />
                </section>
            ) : (
                <article className="max-w-4xl mx-auto px-6 py-12 sm:py-24">
                    <MagazineEditorial content={magazine.content || ''} />

                    <MagazineEngagementSection
                        magazineId={id}
                        title={magazine.title}
                        summary={plainSummary}
                        initialLikeCount={magazine.like_count || 0}
                        initialCommentCount={magazine.comment_count || 0}
                        backLabel="다른 기사 더 보기"
                    />
                </article>
            )}

        </main>
    );
}
