export const revalidate = 60;

import type { Metadata } from "next";
import dbConnect from "@/lib/mongodb";
import Artwork from "@/models/Artwork";
import User from "@/models/User";
import Magazine from "@/models/Magazine";
import { Suspense } from "react";
import Image from "next/image";
import GallerySkeleton from "@/components/gallery/GallerySkeleton";
import Link from "next/link";
import { ArrowUpRight, MousePointer2, Star, Heart, Truck } from 'lucide-react';
import { ArtHeroWrapper, RevealSection, ParallaxText } from "@/components/home/AnimatedHome";
import NoticeModal from "@/components/home/NoticeModal";
import ArtworkSlider from "@/components/home/ArtworkSlider";
import { fetchActiveNoticesServer, fetchSiteSettings } from "@/lib/queries";
import { getSiteBaseUrl, safeJsonLd } from "@/lib/jsonld";

export const metadata: Metadata = {
  alternates: {
    canonical: "/",
  },
};

// --- Data Fetching Components ---

async function HeroStats() {
  let artworkCount = 50;
  let artistCount = 20;

  try {
    const conn = await dbConnect();
    if (conn) {
      const [artCnt, artistCnt] = await Promise.all([
        Artwork.countDocuments({ status: 'approved' }),
        User.countDocuments({ role: 'partner', status: 'approved', partnerType: { $ne: 'logistics' } }),
      ]);
      artworkCount = artCnt;
      artistCount = artistCnt;
    }
  } catch (error) {
    console.error("HeroStats query error:", error);
  }

  return (
    <div className="flex gap-8 lg:gap-12 mt-4">
      <div className="flex flex-col">
        <span className="text-3xl lg:text-5xl font-serif font-light tracking-tighter tabular-nums">
          {artworkCount.toLocaleString()}+
        </span>
        <span className="text-xs lg:text-sm font-bold text-gray-600 tracking-wider mt-1.5">엄선된 작품들</span>
      </div>
      <div className="flex flex-col">
        <span className="text-3xl lg:text-5xl font-serif font-light tracking-tighter tabular-nums">
          {artistCount.toLocaleString()}+
        </span>
        <span className="text-xs lg:text-sm font-bold text-gray-600 tracking-wider mt-1.5">활동 작가군</span>
      </div>
    </div>
  );
}

interface IArtwork {
  _id: { toString(): string };
  title: string;
  firebase_image_url: string;
  artist_id?: {
    name: string;
  };
}

async function HeroArtworkPreview() {
  let heroArt: IArtwork | null = null;
  try {
    const conn = await dbConnect();
    if (conn) {
      heroArt = await Artwork.findOne({ isCurated: true, status: 'approved' })
        .sort({ createdAt: -1 })
        .populate('artist_id', 'name')
        .lean<IArtwork | null>();
      if (!heroArt) {
        heroArt = await Artwork.findOne({ status: 'approved' })
          .sort({ createdAt: -1 })
          .populate('artist_id', 'name')
          .lean<IArtwork | null>();
      }
    }
  } catch (error) {
    console.error("HeroArtworkPreview query error:", error);
  }

  if (!heroArt) return null;

  return (
    <Link
      href={`/artwork/${heroArt._id.toString()}`}
      className="group block relative w-full max-w-md lg:max-w-none mx-auto"
    >
      <div className="relative aspect-[4/3] sm:aspect-[5/4] rounded-3xl lg:rounded-[40px] bg-white p-4 sm:p-6 shadow-[0_30px_60px_rgba(0,0,0,0.08)] border border-black/5 overflow-hidden">
        <div className="relative w-full h-full bg-[#F7F6F3] rounded-2xl overflow-hidden">
          <Image
            src={heroArt.firebase_image_url}
            alt={heroArt.title}
            fill
            priority
            sizes="(max-width: 1024px) 100vw, 45vw"
            className="object-contain p-3 transition-transform duration-700 group-hover:scale-[1.03]"
          />
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between px-2 text-xs text-gray-600">
        <span className="font-bold text-charcoal truncate max-w-[65%] group-hover:text-accent transition-colors">
          추천 작품 · {heroArt.title}
        </span>
        <span className="text-gray-500 shrink-0">{heroArt.artist_id?.name || '전속 작가'}</span>
      </div>
    </Link>
  );
}

async function FeaturedSection() {
  let featured: IArtwork[] = [];

  try {
    const conn = await dbConnect();
    if (!conn) return null;

    const curatedAll = await Artwork.find({ isCurated: true, status: 'approved' })
      .sort({ createdAt: -1 })
      .limit(3)
      .populate('artist_id', 'name')
      .lean<IArtwork[]>();

    // 히어로에 1번 추천작품이 노출되므로 3점 이상이면 2~3번을 우선 노출해 중복 방지
    featured = curatedAll.length >= 3 ? curatedAll.slice(1, 3) : curatedAll.slice(0, 2);

    if (featured.length < 2) {
      const excludeIds = featured.map((f) => f._id);
      const additional = await Artwork.find({
        _id: { $nin: excludeIds },
        status: 'approved',
      })
        .sort({ createdAt: -1 })
        .limit(2 - featured.length)
        .populate('artist_id', 'name')
        .lean<IArtwork[]>();
      featured = [...featured, ...additional];
    }
  } catch (error) {
    console.error("FeaturedSection query error:", error);
    return null;
  }

  if (featured.length === 0) return null;

  return (
    <section className="px-6 lg:px-12 py-20 lg:py-28 bg-surface overflow-hidden relative">
      <div className="max-w-7xl mx-auto">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-start">
          <div className="lg:col-span-5 lg:sticky lg:top-32 z-10">
            <span className="text-xs font-bold tracking-[0.25em] text-accent uppercase mb-4 block">큐레이션 시리즈</span>
            <h2 className="text-5xl lg:text-7xl font-serif font-light tracking-tighter leading-[0.9] italic mb-8 text-charcoal">
              The <br /> Modern <br /> Archive
            </h2>
            <p className="text-gray-600 font-serif text-base lg:text-lg leading-relaxed max-w-sm">
              예술적 가치와 공간의 품격을 동시에 높여주는, 아트팩토리 큐레이터가 엄선한 이달의 핵심 컬렉션입니다.
            </p>
            <div className="mt-10 w-20 h-[1px] bg-accent/30" />
          </div>

          <div className="lg:col-span-7 space-y-20 lg:space-y-28 relative">
            {featured.map((item: IArtwork, i: number) => (
              <RevealSection key={item._id.toString()} delay={i * 0.2}>
                <Link
                  href={`/artwork/${item._id.toString()}`}
                  className={`block relative group ${i % 2 !== 0 ? 'lg:ml-20' : 'lg:mr-20'}`}
                >
                  <div className="aspect-[4/3] sm:aspect-[5/4] overflow-hidden rounded-3xl lg:rounded-[40px] shadow-[0_30px_60px_rgba(0,0,0,0.08)] bg-white p-4 sm:p-6 transition-transform duration-700 group-hover:-translate-y-3 relative">
                    <div className="relative w-full h-full bg-[#F7F6F3] rounded-2xl overflow-hidden">
                      <Image
                        src={item.firebase_image_url}
                        alt={item.title}
                        fill
                        sizes="(max-width: 1024px) 100vw, 55vw"
                        className="object-contain p-4 transition-transform duration-700 group-hover:scale-[1.03]"
                      />
                    </div>
                  </div>
                  <div className="mt-4 lg:mt-0 lg:absolute lg:-bottom-8 lg:right-6 bg-white/95 backdrop-blur-xl p-6 lg:p-7 rounded-2xl lg:rounded-3xl shadow-[0_20px_40px_rgba(0,0,0,0.06)] border border-black/5 max-w-xs group-hover:-translate-y-2 transition-transform duration-500">
                    <span className="text-xs font-bold tracking-[0.2em] text-accent uppercase mb-1.5 block">추천 작품 0{i + 1}</span>
                    <h3 className="text-xl lg:text-2xl font-serif mb-1.5 text-charcoal group-hover:text-accent transition-colors">{item.title}</h3>
                    <p className="text-xs text-gray-600 font-medium">{item.artist_id?.name || '작가 미상'} 작가</p>
                  </div>
                </Link>
              </RevealSection>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

async function ArtworkContent() {
  let formattedArtworks = [];

  try {
    const conn = await dbConnect();
    if (!conn) return null;

    const artworks = await Artwork.find({ status: 'approved' })
      .sort({ createdAt: -1 })
      .limit(16)
      .populate('artist_id', 'name')
      .lean();

    formattedArtworks = JSON.parse(JSON.stringify(artworks));
  } catch (error) {
    console.error("ArtworkContent query error:", error);
    return null;
  }

  return <ArtworkSlider artworks={formattedArtworks} />;
}

interface ISpotlightArtist {
  _id: { toString(): string };
  name: string;
  avatar_url?: string;
  artist_bio?: string;
  artist_specialty?: string;
}

async function ArtistSpotlight() {
  let artist: ISpotlightArtist | null = null;
  let fallbackArtworkUrl: string | null = null;

  try {
    const conn = await dbConnect();
    if (!conn) return null;

    // 1) 스포트라이트 지정 작가 우선
    artist = await User.findOne({ isSpotlight: true, role: 'partner', status: 'approved', partnerType: { $ne: 'logistics' } })
      .select('_id name avatar_url artist_bio artist_specialty')
      .lean<ISpotlightArtist | null>();

    // 2) 미지정 시 프로필 사진과 소개가 모두 있는 작가 우선 선정
    if (!artist) {
      artist = await User.findOne({
        role: 'partner',
        status: 'approved',
        partnerType: { $ne: 'logistics' },
        avatar_url: { $exists: true, $nin: ['', null] },
        artist_bio: { $exists: true, $nin: ['', null] },
      })
        .select('_id name avatar_url artist_bio artist_specialty')
        .sort({ createdAt: -1 })
        .lean<ISpotlightArtist | null>();
    }

    if (!artist) {
      artist = await User.findOne({ role: 'partner', status: 'approved', partnerType: { $ne: 'logistics' } })
        .select('_id name avatar_url artist_bio artist_specialty')
        .sort({ createdAt: -1 })
        .lean<ISpotlightArtist | null>();
    }

    if (artist && !artist.avatar_url) {
      const sampleWork = await Artwork.findOne({ artist_id: artist._id, status: 'approved' })
        .select('firebase_image_url')
        .sort({ createdAt: -1 })
        .lean<{ firebase_image_url?: string } | null>();
      fallbackArtworkUrl = sampleWork?.firebase_image_url || null;
    }
  } catch (error) {
    console.error("ArtistSpotlight query error:", error);
    return null;
  }

  if (!artist) return null;

  const displayImage = artist.avatar_url || fallbackArtworkUrl;
  const displayBio =
    artist.artist_bio && artist.artist_bio.trim()
      ? artist.artist_bio.trim()
      : `${artist.artist_specialty ? `${artist.artist_specialty} 분야에서 ` : ''}독창적인 조형 언어로 활동 중인 아트팩토리 선정 이달의 작가입니다.`;

  return (
    <section className="py-20 lg:py-28 bg-charcoal text-white relative overflow-hidden flex items-center">
      <ParallaxText
        text="SPOTLIGHT"
        speed={-180}
        className="absolute top-0 left-0 w-full h-full opacity-[0.03] pointer-events-none select-none overflow-hidden text-[65vw] font-black italic whitespace-nowrap -left-32 text-white"
      />

      <div className="max-w-7xl mx-auto px-6 lg:px-12 relative z-10 w-full">
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16 items-center">
          <RevealSection>
            <div className="relative group">
              <div className="aspect-[3/4] rounded-3xl lg:rounded-[40px] overflow-hidden border border-white/10 p-4 bg-white/5 backdrop-blur-sm relative">
                {displayImage ? (
                  <Image
                    src={displayImage}
                    alt={`${artist.name} 작가`}
                    fill
                    sizes="(max-width: 1024px) 100vw, 45vw"
                    className={`${artist.avatar_url ? 'object-cover' : 'object-contain p-4'} rounded-2xl lg:rounded-[32px] transition-all duration-1000`}
                  />
                ) : (
                  <div className="w-full h-full rounded-2xl lg:rounded-[32px] bg-white/5 flex items-center justify-center">
                    <span className="text-7xl font-serif text-accent">{artist.name.slice(0, 1)}</span>
                  </div>
                )}
              </div>
              <div className="absolute top-6 right-4 sm:top-8 sm:-right-6 w-28 h-28 sm:w-36 sm:h-36 bg-accent rounded-full flex flex-col items-center justify-center text-charcoal shadow-[0_20px_40px_rgba(197,160,89,0.3)] rotate-12">
                <span className="text-xs sm:text-sm font-black tracking-tight text-center leading-tight">이달의<br />추천 작가</span>
              </div>
            </div>
          </RevealSection>

          <div className="space-y-8 lg:space-y-10">
            <RevealSection delay={0.1}>
              <div className="space-y-6">
                <span className="text-xs font-bold tracking-[0.25em] text-accent uppercase block">이달의 작가</span>
                <h2 className="text-5xl sm:text-7xl lg:text-8xl font-serif font-light leading-[0.95] tracking-tighter">
                  {artist.name}
                </h2>
                <p className="text-lg lg:text-xl text-gray-300 font-serif leading-relaxed max-w-xl line-clamp-4">
                  {displayBio}
                </p>
              </div>
              <div className="flex gap-6 pt-8 lg:pt-10 border-t border-white/10">
                <Link
                  href={`/artists/${artist._id.toString()}`}
                  className="group inline-flex items-center gap-4 px-9 py-4 lg:px-11 lg:py-5 border border-white/25 rounded-full text-xs sm:text-sm font-bold tracking-wider hover:bg-white hover:text-charcoal transition-all duration-500"
                >
                  포트폴리오 보기 <ArrowUpRight className="w-4 h-4 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                </Link>
              </div>
            </RevealSection>
          </div>
        </div>
      </div>
    </section>
  );
}

interface IMagazine {
  _id: { toString(): string };
  title: string;
  thumbnail_url: string;
  category: string;
  content?: string;
  summary?: string;
  layoutType?: 'article' | 'image_magazine';
  pages?: { url: string; caption?: string }[];
}

async function MagazineSection() {
  let highlights: IMagazine[] = [];

  try {
    const conn = await dbConnect();
    if (!conn) return null;

    highlights = await Magazine.find({ isFeatured: true, is_published: true })
      .sort({ createdAt: -1 })
      .limit(2)
      .lean<IMagazine[]>();

    if (highlights.length < 2) {
      const additional = await Magazine.find({ isFeatured: { $ne: true }, is_published: true })
        .sort({ createdAt: -1 })
        .limit(2 - highlights.length)
        .lean<IMagazine[]>();
      highlights = [...highlights, ...additional];
    }
  } catch (error) {
    console.error("MagazineSection query error:", error);
    return null;
  }

  if (highlights.length === 0) return null;

  return (
    <section className="px-6 lg:px-12 py-20 lg:py-28 bg-white">
      <div className="max-w-7xl mx-auto">
        <RevealSection>
          <div className="flex flex-col items-center text-center mb-12 lg:mb-16 space-y-4">
            <span className="text-xs font-bold tracking-[0.25em] text-accent uppercase">예술적 관점</span>
            <h2 className="text-4xl lg:text-6xl font-serif font-light tracking-tighter">매거진 하이라이트</h2>
          </div>
        </RevealSection>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-12 lg:gap-16">
          {highlights.map((mag: IMagazine, i: number) => {
            const isImageMag = mag.layoutType === 'image_magazine';
            const pageCount = Array.isArray(mag.pages) ? mag.pages.length : 0;
            const plainContent = (mag.content || '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
            const excerpt = (mag.summary || '').trim() || plainContent;
            const displayExcerpt = excerpt
              ? (excerpt.length > 100 ? `${excerpt.slice(0, 100)}...` : excerpt)
              : '';

            return (
              <RevealSection key={mag._id.toString()} delay={i * 0.2}>
                <div className={`group space-y-8 ${i % 2 !== 0 ? 'lg:mt-16' : ''}`}>
                  <Link
                    href={`/magazine/${mag._id.toString()}`}
                    className={`block rounded-3xl lg:rounded-[40px] overflow-hidden relative shadow-lg ${
                      isImageMag ? 'aspect-[16/9] bg-[#F7F6F3]' : 'aspect-[4/3] bg-gray-50'
                    }`}
                  >
                    <Image
                      src={mag.thumbnail_url}
                      alt={mag.title}
                      fill
                      sizes="(max-width: 1024px) 100vw, 50vw"
                      className={`${isImageMag ? 'object-contain' : 'object-cover'} group-hover:scale-105 transition-transform duration-1000`}
                    />
                    <div className="absolute top-5 left-5 flex items-center gap-2">
                      <span className="px-4 py-1.5 bg-white/90 backdrop-blur-md rounded-full text-xs font-bold uppercase tracking-wider">{mag.category}</span>
                      {isImageMag && pageCount > 0 && (
                        <span className="px-3 py-1.5 bg-black/75 backdrop-blur-md text-white rounded-full text-xs font-bold tabular-nums">
                          {pageCount}p
                        </span>
                      )}
                    </div>
                  </Link>
                  <div className="space-y-4">
                    <h3 className="text-2xl lg:text-3xl font-serif leading-tight group-hover:text-accent transition-colors">{mag.title}</h3>
                    {displayExcerpt && (
                      <p className="text-gray-600 font-sans text-base lg:text-lg leading-relaxed line-clamp-2">
                        {displayExcerpt}
                      </p>
                    )}
                    <Link href={`/magazine/${mag._id.toString()}`} className="inline-block text-xs sm:text-sm font-bold tracking-wider border-b border-black pb-1.5">
                      {isImageMag ? '매거진 보기' : '기사 자세히 보기'}
                    </Link>
                  </div>
                </div>
              </RevealSection>
            );
          })}
        </div>
      </div>
    </section>
  );
}

export default async function Home() {
  const [activeNotices, siteSettings] = await Promise.all([
    fetchActiveNoticesServer(),
    fetchSiteSettings(),
  ]);
  const baseUrl = getSiteBaseUrl();
  const orgName = (siteSettings?.companyName || '(주)아츠팩토리').trim();
  const orgPhone = (siteSettings?.phone || '062-224-0801').toString().trim();
  const orgEmail = (siteSettings?.email || 'artrental09@naver.com').toString().trim();
  const orgAddress = (siteSettings?.address || '광주광역시 동구 문화전당로23번길 7, 2층 202호(남동)').toString().trim();
  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "Organization",
    name: `ARTS FACTORY (${orgName})`,
    url: baseUrl,
    logo: `${baseUrl}/opengraph-image.png`,
    telephone: orgPhone,
    email: orgEmail,
    address: {
      "@type": "PostalAddress",
      streetAddress: orgAddress,
      addressRegion: "광주광역시",
      addressCountry: "KR",
    },
  };

  return (
    <main className="min-h-screen bg-surface text-charcoal grain overflow-x-hidden">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: safeJsonLd(organizationJsonLd) }}
      />
      <NoticeModal initialNotices={activeNotices} />
      {/* 프리미엄 히어로 섹션 (첫 화면 대표 작품 + 듀얼 CTA) */}
      <ArtHeroWrapper stats={{ artworks: 0, artists: 0 }}>
        <div className="flex items-center gap-3 sm:gap-6 mb-8 lg:mb-10">
          <div className="w-8 sm:w-16 h-[1px] bg-accent shrink-0" />
          <span className="text-xs font-bold uppercase tracking-[0.12em] sm:tracking-[0.25em] text-accent whitespace-nowrap">프리미엄 아트 큐레이션 · 렌탈 · 물류</span>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
          <div className="lg:col-span-7 space-y-8">
            <h1 className="text-5xl sm:text-7xl lg:text-[108px] font-serif font-light tracking-tighter text-charcoal leading-[0.9]">
              Arts <span className="italic relative inline-block">
                Factory
                <span className="block absolute -bottom-2 left-0 w-full h-[3px] bg-accent/30" />
              </span>
            </h1>

            <p className="text-gray-700 font-serif leading-relaxed text-xl sm:text-2xl lg:text-3xl max-w-xl">
              &quot;당신의 공간에 숨 쉬는 원화를 제안하고, <br className="hidden sm:block" />
              안전한 운송·설치까지 함께합니다.&quot;
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href="/gallery"
                className="group relative inline-flex items-center gap-4 px-8 py-4 bg-charcoal text-white rounded-full text-sm font-bold tracking-wide hover:bg-accent hover:text-charcoal transition-all duration-500 shadow-[0_16px_32px_rgba(0,0,0,0.14)]"
              >
                <span>작품 탐색하기</span>
                <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
              </Link>
              <Link
                href="/logistics"
                className="inline-flex items-center gap-3 px-7 py-4 bg-white text-charcoal border border-charcoal/15 rounded-full text-sm font-bold tracking-wide hover:border-accent hover:text-accent transition-all duration-300 shadow-sm"
              >
                <Truck className="w-4 h-4 text-accent" />
                <span>아트물류 · 설치 상담</span>
              </Link>
            </div>

            <Suspense fallback={<div className="h-16" />}>
              <HeroStats />
            </Suspense>
          </div>

          <div className="lg:col-span-5">
            <Suspense fallback={<div className="aspect-[5/4] rounded-3xl bg-white/60 animate-pulse" />}>
              <HeroArtworkPreview />
            </Suspense>
          </div>
        </div>
      </ArtHeroWrapper>

      {/* Featured Collection */}
      <Suspense fallback={<div className="h-96 bg-surface" />}>
        <FeaturedSection />
      </Suspense>

      {/* 최근 작품 섹션 */}
      <section className="px-6 lg:px-12 py-16 lg:py-20 border-t border-gray-50 bg-white">
        <div className="max-w-7xl mx-auto">
          <RevealSection>
            <div className="mb-14 flex flex-col lg:flex-row justify-between items-start lg:items-end gap-6">
              <div>
                <span className="text-xs font-bold tracking-[0.25em] text-accent uppercase mb-3 block">갤러리 둘러보기</span>
                <h2 className="text-4xl lg:text-6xl font-serif font-light tracking-tighter">최신 작품</h2>
              </div>
              <Link href="/gallery" className="group flex items-center gap-3 text-xs sm:text-sm font-bold tracking-wider border-b border-black pb-1.5 hover:text-accent hover:border-accent transition-colors">
                전체 아카이브 보기 <ArrowUpRight className="w-4 h-4 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
              </Link>
            </div>
          </RevealSection>

          <Suspense fallback={<GallerySkeleton />}>
            <ArtworkContent />
          </Suspense>
        </div>
      </section>

      {/* Artist Spotlight */}
      <Suspense fallback={<div className="h-96 bg-[#111]" />}>
        <ArtistSpotlight />
      </Suspense>

      {/* Magazine Preview (0건일 때 레이아웃 점프 방지를 위해 빈 fallback) */}
      <Suspense fallback={null}>
        <MagazineSection />
      </Suspense>

      {/* Service Guide (클릭 가능한 4대 핵심 서비스 카드) */}
      <section className="py-20 lg:py-28 px-6 lg:px-12 bg-surface">
        <div className="max-w-7xl mx-auto">
          <div className="mb-12">
            <span className="text-xs font-bold tracking-[0.25em] text-accent uppercase mb-2 block">서비스 안내</span>
            <h2 className="text-3xl lg:text-5xl font-serif font-light tracking-tighter">아트팩토리 핵심 서비스</h2>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            {[
              {
                title: '아트 큐레이션',
                desc: '취향과 공간에 맞춘 2,000여 점 이상의 동시대 원화를 맞춤 추천합니다.',
                icon: MousePointer2,
                href: '/gallery',
                cta: '작품 보러가기',
              },
              {
                title: '그림 렌탈 서비스',
                desc: '합리적인 월 렌탈료로 원화를 경험하고, 법인·개인사업자 비용 처리가 가능합니다.',
                icon: Heart,
                href: '/gallery?availableOnly=1',
                cta: '렌탈 가능 작품',
              },
              {
                title: '아트물류 · 전시 설치',
                desc: '미술품 전용 탑차 운송부터 3인 1조 전시장 설치(DP), 지방 1점 혼적 셔틀까지 지원합니다.',
                icon: Truck,
                href: '/logistics',
                cta: '물류 상담 · 견적',
              },
              {
                title: '기업 · 전시 맞춤 상담',
                desc: '사옥·병원·호텔·공공기관 대량 렌탈 및 전시 기획을 전담 큐레이터가 상담합니다.',
                icon: Star,
                href: '/inquiry',
                cta: '1:1 문의하기',
              },
            ].map((item, i) => (
              <RevealSection key={item.title} delay={i * 0.08}>
                <Link
                  href={item.href}
                  className="group flex flex-col justify-between h-full p-7 lg:p-8 bg-white rounded-3xl border border-gray-100 shadow-sm transition-all duration-500 hover:shadow-xl hover:-translate-y-1.5 hover:border-accent/40"
                >
                  <div>
                    <div className="w-12 h-12 bg-gray-50 group-hover:bg-accent/10 rounded-2xl flex items-center justify-center mb-6 text-accent transition-colors">
                      <item.icon className="w-6 h-6" />
                    </div>
                    <h3 className="text-xl font-serif font-semibold mb-3 text-charcoal group-hover:text-accent transition-colors">{item.title}</h3>
                    <p className="text-gray-600 font-sans text-sm leading-relaxed">{item.desc}</p>
                  </div>
                  <div className="mt-6 pt-4 border-t border-gray-100 flex items-center justify-between text-xs font-bold text-charcoal group-hover:text-accent transition-colors">
                    <span>{item.cta}</span>
                    <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                  </div>
                </Link>
              </RevealSection>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
