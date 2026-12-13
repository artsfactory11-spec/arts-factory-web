'use client';

import React from 'react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Calculator, ArrowRight, Shield, MessageSquareText } from 'lucide-react';

export default function LogisticsHero() {
    return (
        <section className="relative pt-14 pb-16 lg:pt-24 lg:pb-24 overflow-hidden bg-[#F4F1EE]">
            {/* Background Aesthetic Elements */}
            <div className="absolute top-0 right-0 w-[600px] h-[600px] bg-gradient-to-br from-[#C5A059]/15 to-transparent rounded-full blur-3xl pointer-events-none -mr-40 -mt-20" />
            <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-[#121212]/5 rounded-full blur-3xl pointer-events-none -ml-40" />

            <div className="max-w-7xl mx-auto px-6 lg:px-12 relative z-10">
                <div className="max-w-4xl">
                    <motion.div
                        initial={{ opacity: 0, y: 15 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                        className="inline-flex items-center gap-2 px-4 py-2 bg-white rounded-full border border-[#121212]/10 shadow-sm mb-6"
                    >
                        <Shield className="w-4 h-4 text-[#C5A059]" />
                        <span className="text-xs font-bold text-[#121212] uppercase tracking-wider">
                            작가협회 · 공공기관 · 갤러리 · 아트페어 전문 아트물류 파트너
                        </span>
                    </motion.div>

                    <motion.h1
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.7, delay: 0.1 }}
                        className="text-4xl sm:text-6xl lg:text-7xl font-serif font-bold text-[#121212] tracking-tight leading-[1.08] mb-6"
                    >
                        Art Logistics <br />
                        <span className="italic font-normal text-[#C5A059]">&amp;</span> Installation
                    </motion.h1>

                    <motion.p
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.7, delay: 0.2 }}
                        className="text-base sm:text-xl text-gray-700 leading-relaxed font-medium mb-10 max-w-3xl"
                    >
                        작품의 가치까지 안전하게 이동합니다. <br className="hidden sm:inline" />
                        안전 결박·완충 설비를 갖춘 <strong>미술품 전용 탑차</strong>와 전문 아트 핸들러가 함께하며,
                        대형(2.5톤 이상)·원거리 물량은 권역별 검증된 <strong>무진동 협력 차량</strong>을 연계해 합리적으로 대응합니다.
                    </motion.p>

                    {/* Consultation-First 2 Big Choice Cards */}
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.7, delay: 0.3 }}
                        className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-12 max-w-3xl"
                    >
                        <a
                            href="#quick-consult"
                            className="p-6 rounded-3xl bg-[#121212] text-white hover:bg-[#1e1e1e] border-2 border-[#C5A059] shadow-xl shadow-black/10 transition-all group flex flex-col justify-between gap-4"
                        >
                            <div className="flex items-center justify-between">
                                <span className="px-2.5 py-1 rounded-full bg-[#C5A059] text-[#121212] text-[11px] font-black">
                                    추천 · 30초 접수
                                </span>
                                <MessageSquareText className="w-5 h-5 text-[#C5A059]" />
                            </div>
                            <div>
                                <p className="text-lg sm:text-xl font-bold flex items-center gap-2">
                                    ① 간편 상담 요청
                                    <ArrowRight className="w-4 h-4 text-[#C5A059] transition-transform group-hover:translate-x-1" />
                                </p>
                                <p className="text-xs text-gray-300 mt-1.5 leading-relaxed">
                                    규격·액자 재질 입력이 번거로울 때! 사진과 일정만 남기시면 실무자가 직접 맞춤 견적을 안내합니다.
                                </p>
                            </div>
                        </a>

                        <Link
                            href="/logistics/calculator"
                            className="p-6 rounded-3xl bg-white text-[#121212] hover:border-[#121212] border-2 border-[#121212]/15 shadow-sm transition-all group flex flex-col justify-between gap-4"
                        >
                            <div className="flex items-center justify-between">
                                <span className="px-2.5 py-1 rounded-full bg-[#F4F1EE] text-[#121212] text-[11px] font-bold">
                                    전용 페이지 · 비교견적서 인쇄
                                </span>
                                <Calculator className="w-5 h-5 text-[#C5A059]" />
                            </div>
                            <div>
                                <p className="text-lg sm:text-xl font-bold flex items-center gap-2">
                                    ② 자동 견적 계산기
                                    <ArrowRight className="w-4 h-4 text-[#C5A059] transition-transform group-hover:translate-x-1" />
                                </p>
                                <p className="text-xs text-gray-600 mt-1.5 leading-relaxed">
                                    작품 호수·액자 재질·설치(DP) 옵션을 직접 선택해 즉시 예상 견적과 예상 견적서(PDF)를 확인·출력합니다.
                                </p>
                            </div>
                        </Link>
                    </motion.div>

                    <div className="mb-10">
                        <Link
                            href="/logistics/track"
                            className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-[#121212] hover:text-[#9e7c38] underline underline-offset-4 transition-colors"
                        >
                            이미 접수하신 건이 있으신가요? 비회원 견적 진행 조회 바로가기
                            <ArrowRight className="w-3.5 h-3.5" />
                        </Link>
                    </div>

                    {/* Realistic Trust Highlights Strip */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.8, delay: 0.4 }}
                        className="grid grid-cols-2 sm:grid-cols-4 gap-6 pt-10 border-t border-[#121212]/10"
                    >
                        <div>
                            <span className="text-xl sm:text-2xl font-serif font-bold text-[#121212] block">
                                전용 탑차
                            </span>
                            <span className="text-xs text-gray-700 font-bold mt-1 block">
                                1톤 전용 탑차 + 무진동 협력 연계
                            </span>
                        </div>
                        <div>
                            <span className="text-xl sm:text-2xl font-serif font-bold text-[#121212] block">
                                대물 5억·특약
                            </span>
                            <span className="text-xs text-gray-700 font-bold mt-1 block">
                                차량 종합보험 &amp; 적재물 보험
                            </span>
                        </div>
                        <div>
                            <span className="text-xl sm:text-2xl font-serif font-bold text-[#121212] block">
                                2인 / 3인 1조
                            </span>
                            <span className="text-xs text-gray-700 font-bold mt-1 block">
                                운송 단독 · DP 설치 명확 분리
                            </span>
                        </div>
                        <div>
                            <span className="text-xl sm:text-2xl font-serif font-bold text-[#121212] block">
                                G2B 대응
                            </span>
                            <span className="text-xs text-gray-700 font-bold mt-1 block">
                                관공서 비교견적·행정서류 완비
                            </span>
                        </div>
                    </motion.div>
                </div>
            </div>
        </section>
    );
}
