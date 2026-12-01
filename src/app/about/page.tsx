import Link from "next/link";
import Image from "next/image";
import { Metadata } from "next";
import { ArrowUpRight, Sparkles, Heart, ShieldCheck } from "lucide-react";

export const metadata: Metadata = {
    title: "소개",
    description: "아트팩토리(예술공장)의 철학과 큐레이션 가치, 현대 미술 렌탈 및 소장 생태계를 소개합니다.",
};

export default function AboutPage() {
    return (
        <main className="min-h-screen bg-white">
            {/* Hero Section */}
            <section className="pt-28 pb-32 px-6 lg:px-12 bg-surface overflow-hidden relative">
                <div className="absolute top-0 right-0 w-2/3 h-full -z-0">
                    <div className="absolute inset-0 bg-gradient-to-l from-gray-50/80 to-transparent" />
                    <div className="absolute top-20 right-20 w-80 h-[1px] bg-black/5 -rotate-45" />
                    <div className="absolute bottom-40 right-60 w-[500px] h-[500px] rounded-full border border-black/[0.02]" />
                </div>

                <div className="max-w-7xl mx-auto relative z-10">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase mb-8 block">Our Story</span>
                    <h1 className="text-[12vw] lg:text-[140px] font-serif font-light tracking-tighter leading-[0.85] italic mb-12">
                        Arts <br /> Factory
                    </h1>
                    <p className="text-gray-700 font-serif text-2xl lg:text-4xl italic max-w-4xl leading-relaxed">
                        &ldquo;우리는 예술이 특정 계층의 전유물이 아닌, <br className="hidden md:block" />
                        모든 이의 일상 속에 자연스럽게 스며드는 세상을 꿈꿉니다.&rdquo;
                    </p>
                </div>
            </section>

            {/* Philosophy Section */}
            <section className="py-32 px-6 lg:px-12">
                <div className="max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-2 gap-16 lg:gap-28 items-center">
                    <div className="space-y-12">
                        <div className="space-y-6">
                            <h2 className="text-xs font-black tracking-[0.25em] text-gray-600 uppercase">Philosophy</h2>
                            <h3 className="text-4xl sm:text-5xl font-serif font-light tracking-tight italic">Beyond the Frame</h3>
                            <p className="text-lg sm:text-xl font-serif text-gray-700 leading-loose">
                                아트팩토리(예술공장)는 동시대의 유망한 작가들과 대중을 잇는 가장 건강한 통로입니다.
                                단순한 작품 거래를 넘어, 작가의 철학이 당신의 공간에서 새로운 이야기를 만들어낼 수 있도록
                                전문적인 큐레이션과 혁신적인 렌탈 시스템을 제공합니다.
                            </p>
                        </div>
                        <div className="grid grid-cols-2 gap-12 pt-10 border-t border-gray-100">
                            <div>
                                <span className="text-3xl font-serif font-light italic text-accent">Curated</span>
                                <p className="text-xs font-black uppercase tracking-widest text-gray-600 mt-2">Selection Spirit</p>
                            </div>
                            <div>
                                <span className="text-3xl font-serif font-light italic text-accent">Healthy</span>
                                <p className="text-xs font-black uppercase tracking-widest text-gray-600 mt-2">Art Ecosystem</p>
                            </div>
                        </div>
                    </div>
                    <div className="aspect-square bg-gray-50 rounded-[60px] overflow-hidden relative shadow-2xl shadow-black/5">
                        <Image
                            src="https://images.unsplash.com/photo-1494438639946-1ebd1d20bf85?q=80&w=1200&auto=format&fit=crop"
                            alt="아트팩토리 갤러리 공간"
                            fill
                            sizes="(max-width: 1024px) 100vw, 50vw"
                            className="object-cover grayscale-[20%]"
                        />
                    </div>
                </div>
            </section>

            {/* Value Section */}
            <section className="py-32 bg-black text-white px-6 lg:px-12">
                <div className="max-w-7xl mx-auto space-y-24">
                    <div className="text-center max-w-3xl mx-auto space-y-6">
                        <span className="text-xs font-black tracking-[0.25em] text-accent uppercase">Core Values</span>
                        <h2 className="text-4xl md:text-6xl font-serif font-light tracking-tight italic">Connecting Hearts through Art</h2>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-3 gap-12 lg:gap-16">
                        <div className="space-y-6 text-center">
                            <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center mx-auto">
                                <Sparkles className="w-8 h-8 text-accent" />
                            </div>
                            <h3 className="text-2xl font-serif font-light italic text-white">Authenticity</h3>
                            <p className="text-gray-300 leading-relaxed text-base">
                                작가의 진심이 담긴 원작만을 취급하며, 모든 작품의 진위와 가치를 보증합니다.
                            </p>
                        </div>
                        <div className="space-y-6 text-center">
                            <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center mx-auto">
                                <Heart className="w-8 h-8 text-accent" />
                            </div>
                            <h3 className="text-2xl font-serif font-light italic text-white">Accessibility</h3>
                            <p className="text-gray-300 leading-relaxed text-base">
                                합리적인 렌탈 시스템을 통해 예술적 경험의 문턱을 낮추고 대중화를 선도합니다.
                            </p>
                        </div>
                        <div className="space-y-6 text-center">
                            <div className="w-16 h-16 bg-white/10 rounded-2xl flex items-center justify-center mx-auto">
                                <ShieldCheck className="w-8 h-8 text-accent" />
                            </div>
                            <h3 className="text-2xl font-serif font-light italic text-white">Trust</h3>
                            <p className="text-gray-300 leading-relaxed text-base">
                                투명한 사후 관리와 전문적인 컨설팅으로 소장 그 이상의 만족감을 약속합니다.
                            </p>
                        </div>
                    </div>
                </div>
            </section>

            {/* CTA Section */}
            <section className="py-32 text-center px-6">
                <div className="max-w-4xl mx-auto space-y-10">
                    <h2 className="text-3xl md:text-5xl font-serif font-light tracking-tight italic">
                        정적이었던 당신의 공간에 <br />
                        새로운 숨결을 불어넣으세요.
                    </h2>
                    <Link
                        href="/gallery"
                        className="inline-flex items-center gap-4 px-12 py-5 bg-black text-white rounded-full text-xs font-black uppercase tracking-widest hover:bg-accent transition-all duration-500 shadow-2xl shadow-black/20 group"
                    >
                        컬렉션 둘러보기
                        <ArrowUpRight className="w-5 h-5 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" />
                    </Link>
                </div>
            </section>
        </main>
    );
}
