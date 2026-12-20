import Link from "next/link";
import Image from "next/image";
import { Metadata } from "next";
import { ArrowUpRight, Sparkles, Heart, ShieldCheck, Truck, MapPin, Phone, Clock } from "lucide-react";
import dbConnect from "@/lib/mongodb";
import Artwork from "@/models/Artwork";
import { fetchSiteSettings } from "@/lib/queries";

export const revalidate = 60;

export const metadata: Metadata = {
    title: "소개",
    description: "아트팩토리(예술공장)의 철학과 큐레이션 가치, 현대 미술 렌탈·소장 및 전문 아트물류 서비스를 소개합니다.",
    alternates: {
        canonical: "/about",
    },
};

export default async function AboutPage() {
    let featuredImageUrl: string | null = null;
    let featuredTitle = "아트팩토리 큐레이션 작품";

    try {
        const conn = await dbConnect();
        if (conn) {
            const sample = await Artwork.findOne({ isCurated: true, status: "approved" })
                .sort({ createdAt: -1 })
                .select("title firebase_image_url")
                .lean<{ title?: string; firebase_image_url?: string } | null>();
            const fallback =
                sample ||
                (await Artwork.findOne({ status: "approved" })
                    .sort({ createdAt: -1 })
                    .select("title firebase_image_url")
                    .lean<{ title?: string; firebase_image_url?: string } | null>());
            if (fallback?.firebase_image_url) {
                featuredImageUrl = fallback.firebase_image_url;
                featuredTitle = fallback.title || featuredTitle;
            }
        }
    } catch (error) {
        console.error("AboutPage artwork query error:", error);
    }

    const settings = await fetchSiteSettings();
    const address = settings?.address || "광주광역시 동구 문화전당로23번길 7, 2층 202호(남동)";
    const phone = settings?.phone || "062-224-0801";
    const telHref = `tel:${phone.replace(/\./g, "-").replace(/[^0-9-+]/g, "")}`;

    return (
        <main className="min-h-screen bg-white">
            {/* Hero Section */}
            <section className="pt-10 sm:pt-14 pb-24 sm:pb-32 px-6 lg:px-12 bg-surface overflow-hidden relative">
                <div className="max-w-7xl mx-auto relative z-10">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase mb-6 block">아트팩토리 소개</span>
                    <h1 className="text-5xl sm:text-7xl lg:text-[120px] font-serif font-light tracking-tighter leading-[0.9] italic mb-10">
                        Arts <br /> Factory
                    </h1>
                    <p className="text-gray-700 font-serif text-xl sm:text-2xl lg:text-4xl max-w-4xl leading-relaxed">
                        &ldquo;예술이 특정 계층의 전유물이 아닌, <br className="hidden md:block" />
                        모든 이의 일상과 공간 속에 자연스럽게 스며드는 세상을 만듭니다.&rdquo;
                    </p>
                </div>
            </section>

            {/* Philosophy Section */}
            <section className="py-24 sm:py-32 px-6 lg:px-12">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-14 lg:gap-24 items-center">
                    <div className="space-y-10">
                        <div className="space-y-5">
                            <h2 className="text-xs font-black tracking-[0.25em] text-accent uppercase">브랜드 철학</h2>
                            <h3 className="text-3xl sm:text-5xl font-serif font-light tracking-tight">프레임 너머, 공간의 완성</h3>
                            <p className="text-base sm:text-lg text-gray-700 leading-loose">
                                (주)아츠팩토리(예술공장)는 동시대 유망 작가들의 원화를 대중과 기업 공간에 연결하는
                                미술 큐레이션·렌탈·전문 아트물류 플랫폼입니다. 단순한 거래를 넘어 공간 컨설팅,
                                합리적인 그림 렌탈, 안전한 작품 운송 및 전시 설치(DP)까지 원스톱으로 제공합니다.
                            </p>
                        </div>
                        <div className="grid grid-cols-2 gap-8 pt-8 border-t border-gray-100">
                            <div>
                                <span className="text-2xl sm:text-3xl font-serif font-light text-accent">큐레이션</span>
                                <p className="text-xs font-bold text-gray-600 mt-1.5">검증된 동시대 원화 선별</p>
                            </div>
                            <div>
                                <span className="text-2xl sm:text-3xl font-serif font-light text-accent">원스톱 물류</span>
                                <p className="text-xs font-bold text-gray-600 mt-1.5">전용 탑차 운송 · 3인 1조 DP</p>
                            </div>
                        </div>
                    </div>
                    <div className="aspect-[4/3] sm:aspect-square bg-[#F7F6F3] rounded-[40px] p-6 overflow-hidden relative shadow-xl shadow-black/5 border border-gray-100">
                        {featuredImageUrl ? (
                            <Image
                                src={featuredImageUrl}
                                alt={featuredTitle}
                                fill
                                sizes="(max-width: 1024px) 100vw, 50vw"
                                className="object-contain p-6"
                            />
                        ) : (
                            <div className="w-full h-full flex items-center justify-center text-gray-400 font-serif text-2xl">
                                ARTS FACTORY
                            </div>
                        )}
                    </div>
                </div>
            </section>

            {/* Value Section */}
            <section className="py-24 sm:py-32 bg-black text-white px-6 lg:px-12">
                <div className="max-w-7xl mx-auto space-y-20">
                    <div className="text-center max-w-3xl mx-auto space-y-4">
                        <span className="text-xs font-black tracking-[0.25em] text-accent uppercase">핵심 가치</span>
                        <h2 className="text-3xl md:text-5xl font-serif font-light tracking-tight">예술로 연결되는 신뢰의 생태계</h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
                        <div className="space-y-5 text-center">
                            <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center mx-auto">
                                <Sparkles className="w-7 h-7 text-accent" />
                            </div>
                            <h3 className="text-xl font-serif font-medium text-white">원작 진품 보증</h3>
                            <p className="text-gray-300 leading-relaxed text-sm">
                                작가의 진심이 담긴 원작만을 취급하며 모든 작품의 진위와 가치를 투명하게 보증합니다.
                            </p>
                        </div>
                        <div className="space-y-5 text-center">
                            <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center mx-auto">
                                <Heart className="w-7 h-7 text-accent" />
                            </div>
                            <h3 className="text-xl font-serif font-medium text-white">합리적 그림 렌탈</h3>
                            <p className="text-gray-300 leading-relaxed text-sm">
                                부담 없는 월 렌탈료로 원화를 경험하고, 기업·사업자는 비용 처리 혜택도 누릴 수 있습니다.
                            </p>
                        </div>
                        <div className="space-y-5 text-center">
                            <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center mx-auto">
                                <Truck className="w-7 h-7 text-accent" />
                            </div>
                            <h3 className="text-xl font-serif font-medium text-white">미술품 전문 물류</h3>
                            <p className="text-gray-300 leading-relaxed text-sm">
                                미술품 전용 탑차 운송, 3인 1조 전시장 설치(DP), 지방 1점 혼적 셔틀까지 안전하게 전담합니다.
                            </p>
                        </div>
                        <div className="space-y-5 text-center">
                            <div className="w-14 h-14 bg-white/10 rounded-2xl flex items-center justify-center mx-auto">
                                <ShieldCheck className="w-7 h-7 text-accent" />
                            </div>
                            <h3 className="text-xl font-serif font-medium text-white">전담 사후 관리</h3>
                            <p className="text-gray-300 leading-relaxed text-sm">
                                작품 선정부터 설치, 교체, 반납까지 전담 큐레이터와 물류팀이 끝까지 책임집니다.
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* Location & Contact */}
            <section className="py-20 px-6 lg:px-12 bg-surface">
                <div className="max-w-5xl mx-auto bg-white rounded-[36px] p-8 sm:p-12 border border-gray-100 shadow-sm grid grid-cols-1 md:grid-cols-3 gap-8">
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-xs font-black text-accent">
                            <MapPin className="w-4 h-4" /> 오시는 길
                        </div>
                        <p className="text-sm font-bold text-charcoal leading-relaxed">{address}</p>
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-xs font-black text-accent">
                            <Phone className="w-4 h-4" /> 대표 상담전화
                        </div>
                        <a href={telHref} className="text-lg font-black text-charcoal hover:text-accent transition-colors block">
                            {phone}
                        </a>
                    </div>
                    <div className="space-y-2">
                        <div className="flex items-center gap-2 text-xs font-black text-accent">
                            <Clock className="w-4 h-4" /> 운영 시간
                        </div>
                        <p className="text-sm text-gray-600 leading-relaxed">
                            평일 10:00 ~ 18:00<br />(점심 12:00 ~ 13:00 / 주말·공휴일 휴무)
                        </p>
                    </div>
                </div>
            </section>

            {/* CTA Section */}
            <section className="py-24 text-center px-6 bg-white">
                <div className="max-w-4xl mx-auto space-y-8">
                    <h2 className="text-3xl md:text-5xl font-serif font-light tracking-tight">
                        당신의 공간에 <br />
                        새로운 예술의 숨결을 불어넣으세요.
                    </h2>
                    <div className="flex flex-wrap justify-center gap-4">
                        <Link
                            href="/gallery"
                            className="inline-flex items-center gap-3 px-10 py-4 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-all duration-300 shadow-xl shadow-black/15 group"
                        >
                            작품 컬렉션 보기
                            <ArrowUpRight className="w-4 h-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform" />
                        </Link>
                        <Link
                            href="/logistics"
                            className="inline-flex items-center gap-3 px-10 py-4 bg-surface text-charcoal border border-gray-200 rounded-full text-sm font-bold hover:border-black transition-all duration-300"
                        >
                            아트물류 · 설치 안내
                        </Link>
                    </div>
                </div>
            </section>
        </main>
    );
}
