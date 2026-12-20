export const revalidate = 60;

import dbConnect from "@/lib/mongodb";
import Artwork from "@/models/Artwork";
import { Metadata, ResolvingMetadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import InquiryButtons from "@/components/gallery/InquiryButtons";
import ArtworkImageViewer from "@/components/gallery/ArtworkImageViewer";
import ShareButtons from "@/components/artwork/ShareButtons";
import ArtworkQRCode from "@/components/artwork/ArtworkQRCode";
import ArtworkDetailActions from "@/components/artwork/ArtworkDetailActions";
import TaxBenefits from "@/components/artwork/TaxBenefits";
import BackToGalleryButton from "@/components/gallery/BackToGalleryButton";
import GalleryItem from "@/components/gallery/GalleryItem";
import { isValidObjectId } from "@/lib/auth-guards";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { getSiteBaseUrl, safeJsonLd } from "@/lib/jsonld";
import React from 'react';

interface Props {
    params: Promise<{ id: string }>;
}

export async function generateMetadata(
    { params }: Props,
    parent: ResolvingMetadata
): Promise<Metadata> {
    const { id } = await params;
    if (!isValidObjectId(id)) return { title: '작품을 찾을 수 없습니다' };

    const conn = await dbConnect();
    if (!conn) return { title: '작품 상세' };

    const artwork = await Artwork.findOne({ _id: id, status: 'approved' })
        .populate('artist_id', 'name')
        .lean<{
            title: string;
            description?: string;
            firebase_image_url: string;
            artist_id?: { name?: string } | null;
        } | null>();

    if (!artwork) {
        return { title: '작품을 찾을 수 없습니다' };
    }

    const artistName = artwork.artist_id?.name || '아트팩토리 작가';
    const previousImages = (await parent).openGraph?.images || [];

    return {
        title: `${artwork.title} - ${artistName}`,
        description: artwork.description || `${artistName} 작가의 원화 작품 "${artwork.title}" 상세 정보 및 구매·렌탈 안내`,
        alternates: {
            canonical: `/artwork/${id}`,
        },
        openGraph: {
            title: `${artwork.title} - ${artistName}`,
            description: artwork.description,
            images: [artwork.firebase_image_url, ...previousImages],
            type: 'article',
        },
    };
}

interface RelatedArtwork {
    _id: { toString(): string };
    title: string;
    firebase_image_url: string;
    category: string;
    price: number;
    rental_price?: number;
    size?: string;
    material?: string;
    ho?: number;
    width?: number;
    height?: number;
    rental_status?: 'available' | 'processing' | 'rented' | 'unavailable' | 'sold';
}

export default async function ArtworkPage({ params }: Props) {
    const { id } = await params;
    if (!isValidObjectId(id)) notFound();

    const conn = await dbConnect();
    if (!conn) return (
        <div className="min-h-screen flex items-center justify-center">
            <p>데이터베이스 연결이 필요합니다. 환경 변수를 설정해 주세요.</p>
        </div>
    );

    const artwork = await Artwork.findById(id).populate('artist_id', 'name').lean<{
        _id: { toString(): string };
        title: string;
        description?: string;
        year?: string;
        category: string;
        style?: string;
        subject?: string;
        space?: string;
        size?: string;
        width?: number;
        height?: number;
        ho?: number;
        material?: string;
        season?: string;
        price: number;
        rental_price: number;
        firebase_image_url: string;
        status: string;
        rental_status?: string;
        artist_id?: { _id?: { toString(): string }; name?: string } | null;
    } | null>();

    if (!artwork) notFound();

    // 승인된 공개 작품은 세션을 조회하지 않아 60초 ISR 캐싱이 유지됨; 비승인 미리보기만 동적 세션 검사
    if (artwork.status !== 'approved') {
        const session = await getServerSession(authOptions);
        const isAdmin = session?.user?.role === 'admin';
        const isOwner = artwork.artist_id?._id?.toString() === session?.user?.id;
        if (!isAdmin && !isOwner) {
            notFound();
        }
    }

    const isApproved = artwork.status === 'approved';

    const artistId = artwork.artist_id?._id?.toString() || null;
    const artistName = artwork.artist_id?.name || '작가 미상';

    // 같은 작가의 다른 작품 4점 추천 (막다른 페이지 해소)
    let relatedArtworks: RelatedArtwork[] = [];
    if (artistId) {
        relatedArtworks = await Artwork.find({
            artist_id: artistId,
            status: 'approved',
            _id: { $ne: artwork._id },
        })
            .sort({ createdAt: -1 })
            .limit(4)
            .lean<RelatedArtwork[]>();
    }

    const rentalStatus = artwork.rental_status || 'available';
    const isAvailable = rentalStatus === 'available';

    const statusInfo: Record<string, { banner: string; button: string; cls: string }> = {
        rented: {
            banner: '현재 렌탈 중인 작품입니다',
            button: '현재 렌탈 중',
            cls: 'bg-red-50 text-red-700 border border-red-100',
        },
        sold: {
            banner: '판매 완료된 작품입니다',
            button: '판매 완료',
            cls: 'bg-gray-100 text-charcoal border border-gray-200',
        },
        processing: {
            banner: '현재 예약 · 상담 진행 중인 작품입니다',
            button: '예약 · 상담 중',
            cls: 'bg-amber-50 text-amber-800 border border-amber-200',
        },
        unavailable: {
            banner: '현재 대여 및 구매가 불가한 작품입니다',
            button: '이용 불가',
            cls: 'bg-gray-100 text-gray-700 border border-gray-200',
        },
    };
    const currentStatusInfo = statusInfo[rentalStatus] || statusInfo.unavailable;

    const baseUrl = getSiteBaseUrl();
    const visualArtworkJsonLd = isApproved
        ? {
              '@context': 'https://schema.org',
              '@type': 'VisualArtwork',
              name: artwork.title,
              url: `${baseUrl}/artwork/${id}`,
              image: artwork.firebase_image_url,
              description:
                  artwork.description ||
                  `${artistName} 작가의 원화 작품 "${artwork.title}"`,
              artform: artwork.category,
              ...(artwork.material ? { artMedium: artwork.material } : {}),
              ...(artwork.year ? { dateCreated: artwork.year } : {}),
              creator: {
                  '@type': 'Person',
                  name: artistName,
                  ...(artistId ? { url: `${baseUrl}/artists/${artistId}` } : {}),
              },
              ...(artwork.price > 0
                  ? {
                        offers: {
                            '@type': 'Offer',
                            price: artwork.price,
                            priceCurrency: 'KRW',
                            availability: isAvailable
                                ? 'https://schema.org/InStock'
                                : 'https://schema.org/OutOfStock',
                            url: `${baseUrl}/artwork/${id}`,
                        },
                    }
                  : {}),
          }
        : null;

    return (
        <main className="min-h-screen bg-white pt-6 sm:pt-10 pb-20 px-4 sm:px-6 lg:px-12">
            {visualArtworkJsonLd && (
                <script
                    type="application/ld+json"
                    dangerouslySetInnerHTML={{ __html: safeJsonLd(visualArtworkJsonLd) }}
                />
            )}
            {!isApproved && (
                <div className="max-w-7xl mx-auto mb-6">
                    <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm font-bold text-center">
                        비공개 미리보기 화면입니다 — 현재 상태: {artwork.status === 'pending' ? '관리자 심사 대기 중' : '보완 요청(반려)'} (승인 완료 전까지 일반 방문자에게 노출되지 않습니다)
                    </div>
                </div>
            )}

            <div className="max-w-7xl mx-auto mb-8 sm:mb-12">
                <div className="flex flex-wrap justify-between items-center gap-3 bg-gray-50/80 rounded-2xl sm:rounded-full px-4 sm:px-7 py-2.5 sm:py-3 border border-gray-100">
                    <BackToGalleryButton />
                    <div className="flex flex-wrap items-center gap-2 sm:gap-3">
                        {isApproved && (
                            <ArtworkDetailActions
                                artwork={{
                                    _id: id,
                                    title: artwork.title,
                                    artist_name: artistName,
                                    firebase_image_url: artwork.firebase_image_url,
                                    category: artwork.category,
                                    price: artwork.price || 0,
                                    rental_price: artwork.rental_price || 0,
                                    size:
                                        artwork.width && artwork.height
                                            ? `${artwork.width} × ${artwork.height}cm${artwork.ho ? ` (${artwork.ho}호)` : ''}`
                                            : artwork.size,
                                    material: artwork.material,
                                }}
                            />
                        )}
                        <ArtworkQRCode
                            artworkId={id}
                            title={artwork.title}
                            artistName={artistName}
                            price={artwork.price || 0}
                        />
                        <ShareButtons title={artwork.title} />
                    </div>
                </div>
            </div>

            <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-10 lg:gap-16">
                {/* 작품 이미지 영역 */}
                <div className="lg:sticky lg:top-24 self-start">
                    <ArtworkImageViewer src={artwork.firebase_image_url} alt={artwork.title} />
                </div>

                {/* 작품 상세 정보 영역 */}
                <div className="flex flex-col">
                    <div className="border-b border-gray-100 pb-6 sm:pb-8 mb-6 sm:mb-8">
                        <div className="flex justify-between items-start gap-4 mb-2">
                            <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-black">{artwork.title}</h1>
                            {artwork.year && <span className="text-gray-600 font-bold shrink-0 pt-1">{artwork.year}</span>}
                        </div>
                        {artistId ? (
                            <Link
                                href={`/artists/${artistId}`}
                                className="inline-flex items-center gap-1.5 text-lg sm:text-xl text-charcoal hover:text-accent font-bold transition-colors mb-4 group"
                            >
                                <span>{artistName} 작가</span>
                                <ArrowUpRight className="w-4 h-4 text-gray-400 group-hover:text-accent group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all" />
                            </Link>
                        ) : (
                            <p className="text-lg sm:text-xl text-gray-900 font-bold mb-4">
                                {artistName}
                            </p>
                        )}
                        <div className="flex flex-wrap gap-2">
                            <span className="text-xs px-3 py-1 bg-black text-white font-bold rounded-full">
                                {artwork.category}
                            </span>
                            {artwork.style && (
                                <span className="text-xs px-3 py-1 border border-gray-200 text-gray-800 font-bold rounded-full">
                                    {artwork.style}
                                </span>
                            )}
                            {artwork.subject && (
                                <span className="text-xs px-3 py-1 border border-gray-200 text-gray-800 font-bold rounded-full">
                                    {artwork.subject}
                                </span>
                            )}
                            {artwork.space && (
                                <span className="text-xs px-3 py-1 bg-gray-100 text-gray-700 font-bold rounded-full">
                                    {artwork.space}
                                </span>
                            )}
                        </div>
                    </div>

                    <div className="space-y-8 sm:space-y-10 flex-grow">
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-y-6 gap-x-10">
                            <div>
                                <h2 className="text-xs tracking-wider text-gray-500 mb-2 font-black">작품 크기</h2>
                                <div className="space-y-1">
                                    <p className="font-bold text-lg text-black">
                                        {artwork.width && artwork.height ? `${artwork.width} × ${artwork.height} cm` : artwork.size || '별도 문의'}
                                    </p>
                                    {artwork.ho ? (
                                        <p className="text-xs sm:text-sm text-gray-600 font-medium">{artwork.ho}호</p>
                                    ) : null}
                                </div>
                            </div>
                            <div>
                                <h2 className="text-xs tracking-wider text-gray-500 mb-2 font-black">작품 사양</h2>
                                <div className="space-y-2.5">
                                    {artwork.material && (
                                        <div className="flex justify-between items-center border-b border-gray-100 pb-2">
                                            <span className="text-sm text-gray-600 font-medium">재료 · 기법</span>
                                            <span className="text-xs sm:text-sm text-black font-bold">{artwork.material}</span>
                                        </div>
                                    )}
                                    {artwork.season && artwork.season !== 'All' && (
                                        <div className="flex justify-between items-center border-b border-gray-100 pb-2">
                                            <span className="text-sm text-gray-600 font-medium">어울리는 계절</span>
                                            <span className="text-xs sm:text-sm text-black font-bold">{artwork.season}</span>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>

                        <div>
                            <h2 className="text-xs tracking-wider text-gray-500 mb-3 font-black">작품 설명</h2>
                            <p className="leading-loose text-gray-800 text-[15px] whitespace-pre-wrap max-w-lg font-medium">
                                {artwork.description || "이 작품에 대한 상세 설명이 준비 중입니다."}
                            </p>
                        </div>
                    </div>

                    <div className="mt-12 pt-8 border-t border-gray-100">
                        <div className="grid grid-cols-2 gap-6 mb-6">
                            <div className="space-y-1">
                                <span className="text-xs text-gray-600 font-bold block mb-1.5">구매가 (VAT 포함)</span>
                                <span className="text-xl sm:text-3xl font-black text-black tracking-tight whitespace-nowrap tabular-nums">
                                    {(artwork.price || 0) > 0 ? `₩ ${artwork.price.toLocaleString()}` : '별도 문의'}
                                </span>
                            </div>
                            <div className="space-y-1 border-l border-gray-100 pl-6">
                                <span className="text-xs text-accent font-bold block mb-1.5">월 렌탈료 (VAT 포함)</span>
                                <span className="text-xl sm:text-3xl font-black text-black tracking-tight whitespace-nowrap tabular-nums">
                                    {(artwork.rental_price || 0) > 0 ? `₩ ${artwork.rental_price.toLocaleString()}` : '별도 문의'}
                                </span>
                            </div>
                        </div>

                        {/* 이용 안내 */}
                        <div className="mb-8 bg-gray-50 rounded-2xl p-5 border border-gray-100">
                            <h2 className="text-xs text-gray-900 mb-3 font-black">구매 · 렌탈 안내</h2>
                            <ul className="space-y-1.5 text-sm text-gray-700 font-medium leading-relaxed">
                                <li className="flex items-start gap-2">
                                    <span className="text-accent font-bold">•</span>
                                    <span>부가세 포함 가격 (운송비·설치비 별도)</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-accent font-bold">•</span>
                                    <span>렌탈 서비스 최소 이용 기간은 3개월입니다.</span>
                                </li>
                                <li className="flex items-start gap-2">
                                    <span className="text-accent font-bold">•</span>
                                    <span>렌탈 중 해당 작품 구매 전환 시 기납부 렌탈료 할인 (1개월차 전액 / 2~3개월차 50%)</span>
                                </li>
                            </ul>
                        </div>

                        {/* 렌탈/판매 상태 표시 */}
                        {!isAvailable && (
                            <div className={`mb-6 p-4 rounded-2xl text-center font-bold text-sm ${currentStatusInfo.cls}`}>
                                {currentStatusInfo.banner}
                            </div>
                        )}

                        {!isApproved ? (
                            <div className="p-4 rounded-2xl bg-gray-100 text-gray-600 text-center text-xs sm:text-sm font-bold">
                                승인 완료 후 구매·렌탈 신청 버튼이 활성화됩니다.
                            </div>
                        ) : isAvailable ? (
                            <InquiryButtons
                                artwork={{
                                    id: id,
                                    title: artwork.title,
                                    artist: artistName,
                                    imageUrl: artwork.firebase_image_url,
                                    price: artwork.price || 0,
                                    rentalPrice: artwork.rental_price || 0,
                                }}
                            />
                        ) : (
                            <div className="space-y-3">
                                <button
                                    type="button"
                                    disabled
                                    className="w-full py-4 bg-gray-200 text-gray-600 rounded-full font-bold cursor-not-allowed"
                                >
                                    {currentStatusInfo.button}
                                </button>
                                <Link
                                    href={`/inquiry?subject=${encodeURIComponent(`[유사작품 문의] ${artwork.title} (${artistName})`)}`}
                                    className="block w-full py-3.5 text-center border border-gray-300 text-charcoal rounded-full text-sm font-bold hover:border-black transition-colors"
                                >
                                    비슷한 작품 · 재입고 알림 문의하기
                                </Link>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* 같은 작가의 다른 작품 추천 */}
            {relatedArtworks.length > 0 && artistId && (
                <section className="max-w-7xl mx-auto mt-24 pt-14 border-t border-gray-100">
                    <div className="flex flex-wrap items-end justify-between gap-4 mb-10">
                        <div>
                            <span className="text-xs font-black tracking-[0.2em] text-accent uppercase block mb-2">더 둘러보기</span>
                            <h2 className="text-2xl sm:text-3xl font-serif font-light text-charcoal">
                                {artistName} 작가의 다른 작품
                            </h2>
                        </div>
                        <Link
                            href={`/artists/${artistId}`}
                            className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-charcoal hover:text-accent border-b border-charcoal hover:border-accent pb-1 transition-colors"
                        >
                            작가 전체 포트폴리오 보기 <ArrowUpRight className="w-4 h-4" />
                        </Link>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8">
                        {relatedArtworks.map((rel) => (
                            <GalleryItem
                                key={rel._id.toString()}
                                artwork={{
                                    _id: rel._id.toString(),
                                    title: rel.title,
                                    artist_name: artistName,
                                    firebase_image_url: rel.firebase_image_url,
                                    category: rel.category,
                                    price: rel.price,
                                    rental_price: rel.rental_price,
                                    size: rel.size,
                                    material: rel.material,
                                    ho: rel.ho,
                                    width: rel.width,
                                    height: rel.height,
                                    rental_status: rel.rental_status,
                                }}
                            />
                        ))}
                    </div>
                </section>
            )}

            {/* 절세 혜택 시각화 */}
            <div className="max-w-7xl mx-auto">
                <TaxBenefits />
            </div>
        </main>
    );
}
