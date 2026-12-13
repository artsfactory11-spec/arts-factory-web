"use client";

import React from 'react';
import NextImage from 'next/image';
import { MapPin, Palette } from 'lucide-react';
import Link from 'next/link';

interface ArtistCardProps {
    artist: {
        _id: string;
        name: string;
        artist_specialty?: string;
        artist_bio?: string;
        avatar_url?: string;
        signature_url?: string;
        activity_region?: string;
        activity_material?: string;
        instagram_url?: string;
        youtube_url?: string;
        blog_url?: string;
    };
}

const ArtistCard = ({ artist }: ArtistCardProps) => {
    const initialChar = (artist.name || '작').trim().slice(0, 1);

    return (
        <Link href={`/artists/${artist._id}`} className="group block h-full">
            <div className="bg-white rounded-3xl border border-gray-100 overflow-hidden hover:shadow-xl hover:border-gray-200 transition-all duration-500 flex flex-col items-center p-7 text-center h-full">
                {/* 아바타 (프로필 미등록 시 만화 아바타 대신 세련된 이니셜 모노그램) */}
                <div className="relative mb-5">
                    <div className="w-28 h-28 rounded-full border-4 border-white shadow-md overflow-hidden relative z-10 transition-transform duration-500 group-hover:scale-105 bg-surface flex items-center justify-center">
                        {artist.avatar_url ? (
                            <NextImage
                                src={artist.avatar_url}
                                alt={`${artist.name} 작가 프로필`}
                                fill
                                className="object-cover"
                                sizes="112px"
                            />
                        ) : (
                            <span className="text-3xl font-serif font-light text-accent select-none">
                                {initialChar}
                            </span>
                        )}
                    </div>
                </div>

                {/* 분야 배지 */}
                <span className="text-xs font-bold text-gray-600 px-3 py-1 bg-gray-50 rounded-full mb-2.5">
                    {artist.artist_specialty || "현대미술 작가"}
                </span>

                <h3 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight mb-2 group-hover:text-accent transition-colors">
                    {artist.name}
                </h3>

                <p className="text-sm text-gray-600 line-clamp-2 mb-5 leading-relaxed max-w-[240px]">
                    {artist.artist_bio || "작가의 철학과 감성이 담긴 작품 세계를 만나보세요."}
                </p>

                {/* 활동 지역 / 주요 재료 */}
                {(artist.activity_region || artist.activity_material) && (
                    <div className="flex flex-wrap justify-center gap-3 mb-6 text-gray-600 text-xs font-medium">
                        {artist.activity_region && (
                            <div className="flex items-center gap-1">
                                <MapPin className="w-3 h-3 text-accent" />
                                <span>{artist.activity_region}</span>
                            </div>
                        )}
                        {artist.activity_material && (
                            <div className="flex items-center gap-1">
                                <Palette className="w-3 h-3 text-accent" />
                                <span>{artist.activity_material}</span>
                            </div>
                        )}
                    </div>
                )}

                {/* 하단 배지 & 서명 */}
                <div className="w-full pt-5 border-t border-gray-50 flex items-center justify-between mt-auto">
                    <span className="px-3 py-1 bg-black text-white text-[11px] font-bold rounded-full">
                        파트너 작가
                    </span>

                    {artist.signature_url ? (
                        <NextImage
                            src={artist.signature_url}
                            alt={`${artist.name} 작가 서명`}
                            width={96}
                            height={24}
                            className="h-6 w-auto object-contain opacity-45 group-hover:opacity-80 transition-opacity"
                        />
                    ) : (
                        <span className="text-xs text-gray-500 font-bold group-hover:text-black transition-colors">
                            포트폴리오 →
                        </span>
                    )}
                </div>
            </div>
        </Link>
    );
};

export default ArtistCard;
