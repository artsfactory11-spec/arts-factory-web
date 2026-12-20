export const revalidate = 60;

import { fetchPublicArtistArtworks, fetchPublicArtistById, fetchSiteSettings } from "@/lib/queries";
import { getSiteBaseUrl, safeJsonLd } from "@/lib/jsonld";
import Link from "next/link";
import NextImage from "next/image";
import { notFound } from "next/navigation";
import { ChevronLeft, Instagram, MapPin, Palette, History, Youtube, Globe, Video } from "lucide-react";
import { Metadata, ResolvingMetadata } from "next";
import ArtistInquiryButton from "@/components/artist/ArtistInquiryButton";
import ArtistArtworksGrid from "@/components/artist/ArtistArtworksGrid";

interface Props {
    params: Promise<{ id: string }>;
}

export async function generateMetadata(
    { params }: Props,
    parent: ResolvingMetadata
): Promise<Metadata> {
    const { id } = await params;
    const artist = await fetchPublicArtistById(id);
    if (!artist) return { title: '작가 상세' };

    const previousImages = (await parent).openGraph?.images || [];

    return {
        title: `${artist.name} 작가${artist.artist_specialty ? ` - ${artist.artist_specialty}` : ''}`,
        description: artist.artist_bio?.substring(0, 160) || `${artist.name} 작가의 포트폴리오 및 등록 작품`,
        alternates: {
            canonical: `/artists/${id}`,
        },
        openGraph: {
            title: `${artist.name} 작가`,
            description: artist.artist_bio?.substring(0, 160),
            images: artist.avatar_url ? [artist.avatar_url, ...previousImages] : previousImages,
            type: 'profile',
        },
    };
}

export default async function ArtistPortfolioPage({ params }: Props) {
    const { id } = await params;
    const [artist, artworkRes, settings] = await Promise.all([
        fetchPublicArtistById(id),
        fetchPublicArtistArtworks(id, 24),
        fetchSiteSettings(),
    ]);

    if (!artist) {
        notFound();
    }

    const artworks = artworkRes.artworks;
    const totalCount = artworkRes.totalCount;
    const hasMore = artworkRes.hasMore;
    const officialInstagram = settings?.snsLinks?.instagram?.trim() || '';

    const baseUrl = getSiteBaseUrl();
    const sameAs = [artist.instagram_url, artist.youtube_url, artist.blog_url, artist.tiktok_url].filter(
        (u): u is string => Boolean(u && typeof u === 'string')
    );
    const personJsonLd = {
        '@context': 'https://schema.org',
        '@type': 'Person',
        name: artist.name,
        url: `${baseUrl}/artists/${id}`,
        jobTitle: artist.artist_specialty || '현대미술 작가',
        ...(artist.avatar_url ? { image: artist.avatar_url } : {}),
        ...(artist.artist_bio ? { description: artist.artist_bio.substring(0, 300) } : {}),
        ...(sameAs.length > 0 ? { sameAs } : {}),
    };

    return (
        <main className="min-h-screen bg-white">
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(personJsonLd) }}
            />
            {/* 상단 뒤로가기 바 */}
            <div className="max-w-7xl mx-auto px-6 lg:px-12 pt-8">
                <div className="flex justify-between items-center py-4 border-b border-gray-100">
                    <Link href="/artists" className="flex items-center gap-1.5 text-gray-600 hover:text-black transition-all font-bold text-xs sm:text-sm group">
                        <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" /> 작가 목록으로
                    </Link>
                </div>
            </div>

            {/* Hero Section */}
            <header className="pt-12 sm:pt-16 pb-16 sm:pb-20 px-6 lg:px-12">
                <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col lg:flex-row gap-12 lg:gap-16 items-center lg:items-end">
                        <div className="w-56 h-56 sm:w-64 sm:h-64 lg:w-72 lg:h-72 rounded-[48px] overflow-hidden shadow-xl shadow-black/5 bg-surface border border-gray-100 flex-shrink-0 relative flex items-center justify-center">
                            {artist.avatar_url ? (
                                <NextImage
                                    src={artist.avatar_url}
                                    alt={`${artist.name} 작가 프로필`}
                                    fill
                                    sizes="(max-width: 640px) 224px, (max-width: 1024px) 256px, 288px"
                                    className="object-cover"
                                />
                            ) : (
                                <span className="text-6xl font-serif font-light text-accent">
                                    {(artist.name || '작').slice(0, 1)}
                                </span>
                            )}
                        </div>
                        <div className="flex-1 space-y-6 text-center lg:text-left">
                            <div className="space-y-3">
                                <span className="text-xs font-black tracking-[0.2em] text-accent uppercase block">전속 · 파트너 작가</span>
                                <h1 className="text-5xl sm:text-6xl lg:text-8xl font-serif tracking-tight text-black leading-none">
                                    {artist.name}
                                </h1>
                                <p className="text-lg sm:text-2xl font-light text-gray-600 font-serif">
                                    {artist.artist_specialty || '현대미술 작가'}
                                </p>
                            </div>

                            {(artist.activity_region || artist.activity_material) && (
                                <div className="pt-6 border-t border-gray-100 flex flex-wrap justify-center lg:justify-start gap-6 text-xs sm:text-sm font-bold text-gray-600">
                                    {artist.activity_region && (
                                        <span className="flex items-center gap-2">
                                            <MapPin className="w-4 h-4 text-accent" /> {artist.activity_region}
                                        </span>
                                    )}
                                    {artist.activity_material && (
                                        <span className="flex items-center gap-2">
                                            <Palette className="w-4 h-4 text-accent" /> {artist.activity_material}
                                        </span>
                                    )}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            </header>

            {/* Bio & Exhibitions */}
            <section className="px-6 lg:px-12 py-16 sm:py-24 bg-[#fafafa]">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-14 lg:gap-24">
                    <div className="space-y-8">
                        <div className="space-y-4">
                            <h2 className="text-xs font-black tracking-[0.2em] text-accent uppercase">작가 소개</h2>
                            <p className="text-base sm:text-lg leading-relaxed text-gray-700 whitespace-pre-wrap">
                                {artist.artist_bio || '작가의 상세 소개가 준비 중입니다.'}
                            </p>
                        </div>
                        {artist.signature_url && (
                            <div className="pt-6">
                                <NextImage
                                    src={artist.signature_url}
                                    alt={`${artist.name} 작가 서명`}
                                    width={200}
                                    height={64}
                                    className="h-14 w-auto object-contain opacity-40 grayscale"
                                />
                            </div>
                        )}
                    </div>

                    <div className="space-y-8">
                        <h2 className="text-xs font-black tracking-[0.2em] text-accent uppercase">주요 경력 및 전시</h2>
                        <div>
                            {artist.activity_exhibitions ? (
                                <p className="text-base sm:text-lg font-medium leading-loose text-black whitespace-pre-wrap">
                                    {artist.activity_exhibitions}
                                </p>
                            ) : (
                                <div className="flex flex-col items-center justify-center py-14 bg-white rounded-3xl border border-gray-100 text-gray-500 gap-3">
                                    <History className="w-7 h-7 opacity-30" />
                                    <p className="text-xs sm:text-sm font-bold">등록된 전시 이력이 없습니다.</p>
                                </div>
                            )}
                        </div>

                        <div className="flex flex-wrap gap-3 pt-4">
                            <ArtistInquiryButton artistId={artist._id} artistName={artist.name} />
                            {artist.instagram_url && (
                                <a
                                    href={artist.instagram_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-6 py-4 bg-white border border-gray-200 text-black rounded-full text-xs sm:text-sm font-bold text-center hover:border-black transition-all flex items-center justify-center gap-2"
                                >
                                    <Instagram size={15} /> 작가 인스타그램
                                </a>
                            )}
                            {artist.youtube_url && (
                                <a
                                    href={artist.youtube_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-6 py-4 bg-white border border-gray-200 text-black rounded-full text-xs sm:text-sm font-bold text-center hover:border-black transition-all flex items-center justify-center gap-2"
                                >
                                    <Youtube size={15} /> 유튜브
                                </a>
                            )}
                            {artist.blog_url && (
                                <a
                                    href={artist.blog_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-6 py-4 bg-white border border-gray-200 text-black rounded-full text-xs sm:text-sm font-bold text-center hover:border-black transition-all flex items-center justify-center gap-2"
                                >
                                    <Globe size={15} /> 포트폴리오 · 블로그
                                </a>
                            )}
                            {artist.tiktok_url && (
                                <a
                                    href={artist.tiktok_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-6 py-4 bg-white border border-gray-200 text-black rounded-full text-xs sm:text-sm font-bold text-center hover:border-black transition-all flex items-center justify-center gap-2"
                                >
                                    <Video size={15} /> 틱톡
                                </a>
                            )}
                            {!artist.instagram_url && officialInstagram && (
                                <a
                                    href={officialInstagram}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="px-7 py-4 bg-white border border-gray-200 text-black rounded-full text-xs sm:text-sm font-bold text-center hover:border-black transition-all flex items-center justify-center gap-2"
                                >
                                    <Instagram size={15} /> 아트팩토리 공식 인스타그램
                                </a>
                            )}
                        </div>
                    </div>
                </div>
            </section>

            {/* Artist's Gallery (페이지네이션 지원 — 60점 이상 전체 조회 가능) */}
            <section className="px-6 lg:px-12 py-20 sm:py-24">
                <div className="max-w-7xl mx-auto space-y-12">
                    <div className="flex flex-col items-center text-center space-y-3">
                        <span className="text-xs font-black tracking-[0.2em] text-accent uppercase">포트폴리오</span>
                        <h2 className="text-3xl sm:text-5xl font-serif font-light text-charcoal">
                            등록 작품 ({totalCount.toLocaleString()}점)
                        </h2>
                    </div>

                    <ArtistArtworksGrid
                        artistId={id}
                        artistName={artist.name}
                        initialArtworks={artworks}
                        totalCount={totalCount}
                        initialHasMore={hasMore}
                    />
                </div>
            </section>
        </main>
    );
}
