export const revalidate = 60;

import { fetchApprovedArtists } from "@/lib/queries";
import ArtistCard from "@/components/gallery/ArtistCard";
import { Suspense } from "react";
import Link from "next/link";
import { Metadata } from "next";

export const metadata: Metadata = {
    title: "작가 소개",
    description: "아트팩토리와 함께하는 현대 미술 작가들의 포트폴리오와 작품 세계를 만나보세요.",
};

async function ArtistListContent() {
    const artists = await fetchApprovedArtists();

    if (!artists.length) {
        return (
            <div className="col-span-full py-32 text-center text-gray-500">
                <p className="text-xl font-light">등록된 작가가 없습니다.</p>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-8">
            {artists.map((artist: { _id: string;[key: string]: unknown }) => (
                <ArtistCard key={artist._id} artist={artist as unknown as Parameters<typeof ArtistCard>[0]['artist']} />
            ))}
        </div>
    );
}

export default function ArtistsPage() {
    return (
        <main className="min-h-screen bg-white">
            {/* Premium Header */}
            <header className="pt-16 pb-12 px-6 lg:px-12 bg-[#fafafa]">
                <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
                        <div>
                            <span className="text-xs font-black tracking-[0.25em] text-gray-600 uppercase mb-4 block">
                                우리의 작가들을 만나보세요
                            </span>
                            <h1 className="text-5xl sm:text-7xl font-extralight tracking-tighter text-black mb-8">
                                작가
                            </h1>
                            <p className="max-w-xl text-lg text-gray-700 font-light leading-relaxed">
                                아트팩토리와 함께하는 재능 있는 아티스트들을 소개합니다. <br />
                                각자의 고유한 세계관과 철학을 가진 작가들의 작품을 통해 <br />
                                당신의 공간에 새로운 영감을 더해보세요.
                            </p>
                        </div>
                        <div className="flex gap-8 sm:gap-12 text-xs font-black tracking-[0.3em] uppercase text-gray-500">
                            <Link href="/gallery" className="hover:text-black transition-colors">작품</Link>
                            <Link href="/artists" className="text-black hover:text-black transition-colors">작가</Link>
                            <Link href="/magazine" className="hover:text-black transition-colors">매거진</Link>
                            <Link href="/partner" className="hover:text-black transition-colors">파트너</Link>
                        </div>
                    </div>
                </div>
            </header>

            {/* Artist Grid Section */}
            <section className="px-6 lg:px-12 py-24">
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
            <section className="bg-black text-white py-28 px-6 lg:px-12 text-center">
                <div className="max-w-3xl mx-auto">
                    <h2 className="text-3xl sm:text-4xl font-light tracking-tight mb-6">
                        당신도 아트팩토리의 작가가 될 수 있습니다
                    </h2>
                    <p className="text-gray-300 mb-12 font-light text-lg">
                        자신의 작품을 더 많은 사람들에게 알리고 <br />
                        일상 속에 예술을 전하고 싶은 작가님들을 기다립니다.
                    </p>
                    <Link
                        href="/partner/join"
                        className="inline-block px-10 py-5 bg-white text-black rounded-full font-bold hover:bg-accent hover:text-white transition-all hover:scale-105 active:scale-95"
                    >
                        작가 신청하기
                    </Link>
                </div>
            </section>
        </main>
    );
}
