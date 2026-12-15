export const revalidate = 60;

import { fetchApprovedArtists } from "@/lib/queries";
import ArtistDirectoryClient from "@/components/artist/ArtistDirectoryClient";
import { Suspense } from "react";
import Link from "next/link";
import { Metadata } from "next";

export const metadata: Metadata = {
    title: "작가 소개",
    description: "아트팩토리와 함께하는 현대 미술 작가들의 포트폴리오와 작품 세계를 만나보세요.",
    alternates: {
        canonical: "/artists",
    },
};

async function ArtistListContent() {
    const artists = await fetchApprovedArtists();

    if (!artists.length) {
        return (
            <div className="py-24 text-center text-gray-500">
                <p className="text-xl font-light">등록된 작가가 없습니다.</p>
            </div>
        );
    }

    return <ArtistDirectoryClient artists={artists} />;
}

export default function ArtistsPage() {
    return (
        <main className="min-h-screen bg-white">
            {/* Premium Header */}
            <header className="pt-8 sm:pt-12 pb-12 px-6 lg:px-12 bg-[#fafafa]">
                <div className="max-w-7xl mx-auto">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase mb-3 block">
                        파트너 아티스트
                    </span>
                    <h1 className="text-4xl sm:text-6xl font-serif font-light tracking-tight text-black mb-5">
                        작가 소개
                    </h1>
                    <p className="max-w-xl text-base sm:text-lg text-gray-600 leading-relaxed">
                        아트팩토리와 함께하는 동시대 작가들의 작업 세계와 대표작을 만나보세요.
                    </p>
                </div>
            </header>

            {/* Artist Grid Section */}
            <section className="px-6 lg:px-12 py-14 sm:py-20">
                <div className="max-w-7xl mx-auto">
                    <Suspense fallback={
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8 animate-pulse">
                            {[...Array(8)].map((_, i) => (
                                <div key={i} className="aspect-[4/5] bg-gray-50 rounded-3xl" />
                            ))}
                        </div>
                    }>
                        <ArtistListContent />
                    </Suspense>
                </div>
            </section>

            {/* Partnership Call to Action */}
            <section className="bg-black text-white py-20 sm:py-24 px-6 lg:px-12 text-center">
                <div className="max-w-3xl mx-auto">
                    <h2 className="text-2xl sm:text-4xl font-serif font-light tracking-tight mb-5">
                        당신도 아트팩토리의 파트너 작가가 될 수 있습니다
                    </h2>
                    <p className="text-gray-300 mb-10 text-sm sm:text-base leading-relaxed">
                        작품 큐레이션부터 렌탈·판매·안전한 아트물류까지 <br className="hidden sm:block" />
                        작가님의 창작 활동에 집중할 수 있도록 아트팩토리가 함께합니다.
                    </p>
                    <Link
                        href="/partner/join"
                        className="inline-block px-9 py-4 bg-white text-black rounded-full font-bold text-sm hover:bg-accent hover:text-charcoal transition-all"
                    >
                        작가 입점 신청하기
                    </Link>
                </div>
            </section>
        </main>
    );
}
