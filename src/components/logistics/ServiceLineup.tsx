'use client';

import React from 'react';
import Link from 'next/link';
import { Truck, Compass, Repeat, Package, ArrowRight } from 'lucide-react';
import type { LogisticsPricingConfig } from '@/lib/logistics-pricing';

interface ServiceLineupProps {
    pricingConfig?: LogisticsPricingConfig;
}

export default function ServiceLineup({ pricingConfig }: ServiceLineupProps) {
    const crateMinMan = pricingConfig ? Math.round(pricingConfig.packagingCratePerPiece / 10000) : 18;
    const shuttleMinMan = pricingConfig ? Math.round(pricingConfig.shuttlePricePerPerson / 10000) : 25;
    const dpMinHandlers = pricingConfig?.dpMinHandlers ?? 3;

    const services = [
        {
            key: 'basic_transport',
            icon: Truck,
            badge: '운송 단독',
            title: '1. 베이직 아트 운송',
            enTitle: 'Transport Only',
            price: '35만 ~ 45만 원',
            priceNote: 'VAT 별도 · 거리/물량 차등',
            points: [
                '미술품 전용 탑차 (편도 배차 · 안전 결박/완충)',
                '전문 핸들러 2인 투입 (소형·단순 하차 기준)',
                '기본 완충 포장(에어캡·코너가드) 및 지정 장소 하차',
                '전시장 벽면 설치(DP) 미포함 (운송 전용)',
            ],
            highlight: false,
        },
        {
            key: 'transport_dp',
            icon: Compass,
            badge: '★ 전문 기획전 추천',
            title: '2. 전시 운송 + 설치 (DP)',
            enTitle: 'Transport & Display',
            price: '80만 ~ 120만 원+',
            priceNote: '기관·대형 프로젝트 250~350만 원',
            points: [
                '미술품 전용 탑차 (편도 또는 왕복 배차)',
                `전문 핸들러 ${dpMinHandlers}인 1조 필수 투입 (2인 고정 + 1인 수평·큐레이션)`,
                '박물관급 중성지 특수포장 + 레이저 수평 설치(DP)',
                '컨디션 리포트는 관공서·기관 및 요청 시 발급',
            ],
            highlight: true,
        },
        {
            key: 'regional_shuttle',
            icon: Repeat,
            badge: '1점 소량·단체전 최적',
            title: '3. 지방 정기 혼적 셔틀',
            enTitle: 'Regional Art Shuttle',
            price: `약 ${shuttleMinMan}만 원 / 인`,
            priceNote: '20만 ~ 35만 원/인 · 작품 1점부터 이용 가능',
            points: [
                '광주·호남 ↔ 수도권·영남·충청 정기 노선 합적',
                '작품 1점 소량부터 3~5점까지 개별 완충 포장 및 안전 결박',
                '단독 배차 대비 운임 절감형 스케줄 운송',
                '개인 작가 단품 발송 · 미술협회·아트페어·미대 졸전 최적화',
            ],
            highlight: false,
        },
        {
            key: 'crate_storage',
            icon: Package,
            badge: '파손 고위험·대형',
            title: '4. 특수 크레이트 & 보관',
            enTitle: 'Crating & Storage',
            price: `크레이트 ${crateMinMan}만 원~/점`,
            priceNote: '임시 보관·무진동 협력 특수차 실비 별도',
            points: [
                '도자·기와·조각 등 파손 고위험 작품 맞춤 상자 제작',
                '전시 전후 단기 임시 보관 연계 지원',
                '2.5톤 이상 대형·무진동 특수차량 권역별 협력 배차',
                '박물관·문화재단 대여전 반출입 규정 완벽 대응',
            ],
            highlight: false,
        },
    ];

    return (
        <section className="py-20 lg:py-28 bg-[#F4F1EE] border-t border-[#121212]/10">
            <div className="max-w-7xl mx-auto px-6 lg:px-12">
                <div className="text-center max-w-3xl mx-auto mb-14">
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.25em] block mb-3">
                        Service Lineup &amp; Clear Option Separation
                    </span>
                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-bold text-[#121212] tracking-tight">
                        4대 아트물류 상품 · 운송과 설치(DP) 명확 분리
                    </h2>
                    <p className="text-sm sm:text-base text-gray-700 mt-4 leading-relaxed font-medium">
                        초기 상담 단계부터 <strong>단순 운송(2인 기준)</strong>과{' '}
                        <strong>전시장 설치 DP 포함({dpMinHandlers}인 1조 필수)</strong>을 투명하게 구분하여 현장 추가 비용 누락을 방지합니다.
                    </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {services.map((s) => {
                        const Icon = s.icon;
                        return (
                            <div
                                key={s.key}
                                className={`rounded-3xl p-7 flex flex-col justify-between transition-all ${
                                    s.highlight
                                        ? 'bg-[#121212] text-white border-2 border-[#C5A059] shadow-2xl'
                                        : 'bg-white text-[#121212] border border-[#121212]/10 shadow-sm hover:shadow-md'
                                }`}
                            >
                                <div>
                                    <div className="flex items-center justify-between gap-2 mb-5">
                                        <div
                                            className={`w-11 h-11 rounded-2xl flex items-center justify-center ${
                                                s.highlight ? 'bg-[#C5A059] text-[#121212]' : 'bg-[#F4F1EE] text-[#C5A059]'
                                            }`}
                                        >
                                            <Icon className="w-5 h-5" />
                                        </div>
                                        <span
                                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                                                s.highlight
                                                    ? 'bg-[#C5A059]/20 text-[#C5A059]'
                                                    : 'bg-gray-100 text-gray-700'
                                            }`}
                                        >
                                            {s.badge}
                                        </span>
                                    </div>
                                    <span
                                        className={`text-[11px] font-bold uppercase tracking-wider block ${
                                            s.highlight ? 'text-[#C5A059]' : 'text-gray-500'
                                        }`}
                                    >
                                        {s.enTitle}
                                    </span>
                                    <h3 className="text-lg font-bold mt-1">{s.title}</h3>
                                    <div className="mt-4 pb-4 border-b border-current/10">
                                        <p
                                            className={`text-xl font-black font-mono ${
                                                s.highlight ? 'text-[#C5A059]' : 'text-[#121212]'
                                            }`}
                                        >
                                            {s.price}
                                        </p>
                                        <p className={`text-[11px] mt-0.5 ${s.highlight ? 'text-gray-300' : 'text-gray-500'}`}>
                                            {s.priceNote}
                                        </p>
                                    </div>
                                    <ul className="mt-4 space-y-2 text-xs leading-relaxed">
                                        {s.points.map((pt) => (
                                            <li
                                                key={pt}
                                                className={`flex items-start gap-2 ${
                                                    s.highlight ? 'text-gray-200' : 'text-gray-700'
                                                }`}
                                            >
                                                <span className="w-1.5 h-1.5 rounded-full bg-[#C5A059] mt-1.5 shrink-0" />
                                                <span>{pt}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>

                                <div className="mt-6 pt-4 border-t border-current/10 flex flex-col gap-2">
                                    <Link
                                        href={`/logistics/calculator?service=${s.key}`}
                                        className={`w-full py-2.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                                            s.highlight
                                                ? 'bg-[#C5A059] text-[#121212] hover:bg-[#b58e44]'
                                                : 'bg-[#121212] text-white hover:bg-[#C5A059] hover:text-[#121212]'
                                        }`}
                                    >
                                        이 조건으로 자동 견적
                                        <ArrowRight className="w-3.5 h-3.5" />
                                    </Link>
                                    <a
                                        href="#quick-consult"
                                        onClick={() => {
                                            if (typeof window !== 'undefined') {
                                                window.dispatchEvent(
                                                    new CustomEvent('artsfactory:select-logistics-package', {
                                                        detail: s.key,
                                                    })
                                                );
                                            }
                                        }}
                                        className={`w-full py-2 px-4 rounded-xl text-xs font-bold text-center transition-colors ${
                                            s.highlight
                                                ? 'bg-white/10 text-white hover:bg-white/20'
                                                : 'bg-[#F4F1EE] text-[#121212] hover:bg-[#e5dfd8]'
                                        }`}
                                    >
                                        간편 상담 요청
                                    </a>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
