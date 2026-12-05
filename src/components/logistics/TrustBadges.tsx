'use client';

import React from 'react';
import { Truck, ShieldCheck, FileCheck, Smartphone } from 'lucide-react';
import { motion } from 'framer-motion';

const badges = [
    {
        icon: Truck,
        title: '미술품 전용 탑차 & 협력 네트워크',
        enTitle: 'Art-Dedicated Fleet & Partner Pool',
        desc: '안전 결박·완충 설비를 구비한 자체 1톤 미술품 전용 탑차를 즉시 가동하며, 2.5톤 이상 대형·장거리 물량은 권역별 검증된 무진동 협력 차량으로 연계 대응합니다.',
        highlight: '소규모부터 대형 프로젝트까지 유연 배차',
    },
    {
        icon: ShieldCheck,
        title: '종합보험 및 적재물 특약보험',
        enTitle: 'Vehicle & Fine Art Cargo Coverage',
        desc: '업무용 차량 종합보험(대인 무제한 · 대물 최대 5억 원) 및 미술품 적재물 배상책임보험으로 상차부터 운송·하차 구간까지 안심할 수 있는 운송 체계를 유지합니다.',
        highlight: '전 구간 안전 결박 및 적재물 책임 보장',
    },
    {
        icon: FileCheck,
        title: '관공서·공공기관 비교견적 대응',
        enTitle: 'Official Public B2G Documentation',
        desc: '지자체·경찰서·법원·문화재단 등 공공기관 예산 집행에 필요한 공식 비교견적서, 사업자등록증, 통장사본, 보험증권, 차량·인원 사전등록 서류를 신속 발급합니다.',
        highlight: '공공기관 반출입 규정 및 감사 완벽 대응',
    },
    {
        icon: Smartphone,
        title: '맞춤 특수포장 & 선택형 컨디션 리포트',
        enTitle: 'Tailored Packing & Condition Check',
        desc: '유리·아크릴·무액자 캔버스·조각 등 작품 특성에 맞춘 중성지·코너가드·크레이트 포장을 제공하며, 기관 및 요청 건에 대해 모바일 전자 컨디션 리포트를 발급합니다.',
        highlight: '작품 재질별 맞춤 보호 & 투명한 인수인계',
    },
];

export default function TrustBadges() {
    return (
        <section className="py-16 lg:py-24 bg-white/70 border-y border-[#121212]/5 backdrop-blur-sm">
            <div className="max-w-7xl mx-auto px-6 lg:px-12">
                <div className="text-center max-w-2xl mx-auto mb-16">
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.25em] block mb-3">
                        Art Logistics Standards
                    </span>
                    <h2 className="text-3xl lg:text-4xl font-serif font-bold text-[#121212] tracking-tight">
                        미술품 물류의 4대 핵심 신뢰 기준
                    </h2>
                    <p className="text-sm lg:text-base text-gray-700 mt-4 leading-relaxed font-medium">
                        단순 화물 운송과는 다른 차원의 보존 전문성과 공공기관 표준 규격을 엄격히 준수합니다.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-8">
                    {badges.map((b, idx) => {
                        const Icon = b.icon;
                        return (
                            <motion.div
                                key={b.title}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ duration: 0.5, delay: idx * 0.1 }}
                                className="bg-[#F4F1EE]/60 hover:bg-[#F4F1EE] p-8 rounded-3xl border border-[#121212]/5 transition-all duration-300 flex flex-col justify-between group hover:shadow-xl hover:shadow-[#121212]/5"
                            >
                                <div>
                                    <div className="w-14 h-14 rounded-2xl bg-white border border-[#121212]/10 flex items-center justify-center mb-6 text-[#C5A059] group-hover:bg-[#121212] group-hover:text-[#C5A059] transition-colors duration-300 shadow-sm">
                                        <Icon className="w-7 h-7" />
                                    </div>
                                    <span className="text-xs text-[#C5A059] font-bold uppercase tracking-wider block mb-1">
                                        {b.enTitle}
                                    </span>
                                    <h3 className="text-xl font-bold text-[#121212] tracking-tight mb-3">
                                        {b.title}
                                    </h3>
                                    <p className="text-sm text-gray-700 leading-relaxed font-medium">
                                        {b.desc}
                                    </p>
                                </div>
                                <div className="mt-6 pt-4 border-t border-[#121212]/5">
                                    <span className="inline-block text-xs font-bold text-[#121212] bg-white px-3 py-1 rounded-full border border-[#121212]/10">
                                        ✓ {b.highlight}
                                    </span>
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
