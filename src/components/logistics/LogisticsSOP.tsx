'use client';

import React from 'react';
import { motion } from 'framer-motion';
import { Search, Camera, Package, Truck, Compass } from 'lucide-react';

const steps = [
    {
        num: '01',
        title: '사전 실사 및 반입 동선 검측',
        enTitle: 'Site Survey & Route Inspection',
        desc: '출발지 및 전시장 반입 경로(화물 E/V 하중·내경, 출입문 유효폭, 회전각)와 설치 벽면의 하중을 사전 실측하여 현장 돌발 변수를 100% 차단합니다.',
        icon: Search,
        tags: ['E/V 치수 검측', '반입 동선 도면화', '특수장비 사전계획'],
    },
    {
        num: '02',
        title: '작품 상태 확인 (선택형 컨디션 리포트)',
        enTitle: 'Condition Check & Documentation',
        desc: '상차 전 담당자 입회 하에 액자·캔버스·프레임 상태를 점검합니다. 공공기관·대형 프로젝트 및 요청 시 상·하차 사진과 모바일 전자 컨디션 리포트를 발급합니다.',
        icon: Camera,
        tags: ['액자·프레임 사전 점검', '기관·요청 시 사진 기록', '비대면 전자계약 서명'],
    },
    {
        num: '03',
        title: '재질별 맞춤 특수 포장',
        enTitle: 'Tailored Art Packing',
        desc: '무액자 캔버스·유리·아크릴 액자·도자 조각 등 재질에 맞춰 중성 타이벡, 에어캡, 코너가드로 보호하며, 고위험·대여전 작품은 맞춤 목재 크레이트를 제작합니다.',
        icon: Package,
        tags: ['중성지·에어캡 보호', '유리·아크릴 코너가드', '주문형 목재 크레이트'],
    },
    {
        num: '04',
        title: '미술품 전용 탑차 안전 운송',
        enTitle: 'Dedicated Art Fleet Transit',
        desc: '안전 결박과 완충 설비를 갖춘 미술품 전용 탑차로 정시 이동합니다. 2.5톤 이상 대형 물량이나 초고가 작품은 검증된 권역별 무진동 협력 차량을 연계 배차합니다.',
        icon: Truck,
        tags: ['전용 탑차 안전 결박', '대형·무진동 협력 연계', '광주·호남↔수도권 정기셔틀'],
    },
    {
        num: '05',
        title: '지정 하차 또는 3인 1조 레이저 설치(DP)',
        enTitle: 'Delivery or 3-Person Laser DP',
        desc: '운송 단독 건은 지정 위치에 안전 하차·인계하며, 전시 설치(DP) 옵션 선택 시 전문 핸들러 3인 1조가 투입되어 레이저 레벨 수평 큐레이션 시공을 완료합니다.',
        icon: Compass,
        tags: ['운송 단독 2인 하차', 'DP 옵션 3인 1조 시공', '레이저 수평·와이어 결착'],
    },
];

export default function LogisticsSOP() {
    return (
        <section className="py-20 lg:py-32 bg-white border-t border-[#121212]/10">
            <div className="max-w-7xl mx-auto px-6 lg:px-12">
                {/* Header */}
                <div className="text-center max-w-3xl mx-auto mb-20">
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.25em] block mb-3">
                        Standard Operating Procedure
                    </span>
                    <h2 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-bold text-[#121212] tracking-tight">
                        미술품 운송 표준 프로세스 (SOP)
                    </h2>
                    <p className="text-sm sm:text-base text-gray-700 mt-4 leading-relaxed font-medium">
                        단 한 점의 훼손도 허용하지 않는 엄격한 5단계 프로토콜에 따라 국공립 박물관 및 국제 비엔날레 기준 그대로 수행합니다.
                    </p>
                </div>

                {/* 5-Step Editorial Grid */}
                <div className="grid grid-cols-1 md:grid-cols-3 lg:grid-cols-5 gap-6">
                    {steps.map((step, idx) => {
                        const Icon = step.icon;
                        return (
                            <motion.div
                                key={step.num}
                                initial={{ opacity: 0, y: 20 }}
                                whileInView={{ opacity: 1, y: 0 }}
                                viewport={{ once: true }}
                                transition={{ duration: 0.5, delay: idx * 0.1 }}
                                className="bg-[#F4F1EE]/60 hover:bg-[#F4F1EE] p-6 sm:p-8 rounded-3xl border border-[#121212]/5 flex flex-col justify-between transition-all duration-300 group hover:shadow-xl hover:shadow-[#121212]/5"
                            >
                                <div>
                                    <div className="flex items-center justify-between mb-8">
                                        <span className="text-3xl font-serif font-bold text-[#C5A059]">
                                            {step.num}
                                        </span>
                                        <div className="w-10 h-10 rounded-xl bg-white border border-[#121212]/10 flex items-center justify-center text-[#121212] group-hover:bg-[#121212] group-hover:text-[#C5A059] transition-colors">
                                            <Icon className="w-5 h-5" />
                                        </div>
                                    </div>

                                    <span className="text-xs text-gray-500 font-bold uppercase tracking-wider block mb-1">
                                        {step.enTitle}
                                    </span>
                                    <h3 className="text-lg font-bold text-[#121212] tracking-tight mb-3">
                                        {step.title}
                                    </h3>
                                    <p className="text-xs sm:text-sm text-gray-700 leading-relaxed font-medium mb-6">
                                        {step.desc}
                                    </p>
                                </div>

                                <div className="pt-4 border-t border-[#121212]/5 space-y-1.5">
                                    {step.tags.map((tag) => (
                                        <div key={tag} className="text-xs text-gray-600 font-medium flex items-center gap-1.5">
                                            <span className="w-1.5 h-1.5 rounded-full bg-[#C5A059]" />
                                            {tag}
                                        </div>
                                    ))}
                                </div>
                            </motion.div>
                        );
                    })}
                </div>
            </div>
        </section>
    );
}
