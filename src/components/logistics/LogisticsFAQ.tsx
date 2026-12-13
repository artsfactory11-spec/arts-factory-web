'use client';

import React, { useState } from 'react';
import { ChevronDown, PhoneCall, Mail } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { DEFAULT_LOGISTICS_CONSULT_PHONE, formatTelHref } from '@/lib/logistics-pricing';

const faqs = [
    {
        q: '단순 운송(베이직)과 전시장 설치(DP) 옵션은 어떻게 다른가요?',
        a: '베이직 아트 운송은 미술품 전용 탑차와 핸들러 2인이 지정 장소까지 안전하게 하차·인계해 드리는 운송 단독 상품(35~45만 원~)입니다. 전시장 벽면 설치(DP)까지 포함하시는 경우, 작품 고정 2인 + 수평·큐레이션 조율 1인으로 구성된 3인 1조가 필수 투입되어 레이저 레벨 시공까지 완료합니다.',
    },
    {
        q: '작품 1점 소량이나 작가협회·미술연합회 단체전도 지방 합적(혼적) 셔틀 이용이 가능한가요?',
        a: '네, 광주·호남 거점을 중심으로 수도권·영남·충청권을 잇는 지방 정기 혼적 셔틀을 운영하고 있습니다. 개인 작가님의 작품 1점 소량 발송부터 협회 단체전·미대 졸업전시회·아트페어 참가(3~5점 기준 1인 20~35만 원대)까지 단독 배차 대비 운임을 크게 절감하며 안전하게 이용하실 수 있습니다.',
    },
    {
        q: '국공립 미술관이나 지자체·경찰서·법원 등 관공서 비교견적서 발급이 가능한가요?',
        a: '네, 가능합니다. 공공기관 예산 집행에 필요한 제출용 비교견적서, 사업자등록증, 법인 통장사본, 적하특약보험 증권, 차량·인원 사전등록 서류와 전자세금계산서를 원스톱으로 신속 발급해 드립니다.',
    },
    {
        q: '차량 보험과 대형(2.5톤 이상) 무진동 차량 배차는 어떻게 운영되나요?',
        a: '1톤 미술품 전용 탑차는 대인 무제한·대물 최대 5억 원 업무용 종합보험 및 적재물 배상책임보험으로 안전하게 운영합니다. 대형 작품·다량 물량 또는 무진동 특수차량이 필요한 프로젝트는 권역별 검증된 무진동 전문 협력 차량을 연계 배차해 드립니다.',
    },
    {
        q: '작품 규격이나 액자 재질(유리·아크릴·무유리 등)을 정확히 몰라도 상담 가능한가요?',
        a: '물론입니다. 상단의 [① 간편 상담 요청]에 연락처, 대략적인 작품 수량, 일정과 휴대폰으로 촬영한 작품·출입구 사진만 첨부해 주시면 담당 실무자가 유선 확인 또는 현장 실사 후 정확한 상세 견적서를 보내드립니다.',
    },
];

interface LogisticsFAQProps {
    consultPhone?: string;
}

export default function LogisticsFAQ({
    consultPhone = DEFAULT_LOGISTICS_CONSULT_PHONE,
}: LogisticsFAQProps) {
    const [openIndex, setOpenIndex] = useState<number | null>(0);
    const displayPhone = consultPhone.trim() || DEFAULT_LOGISTICS_CONSULT_PHONE;
    const telHref = formatTelHref(displayPhone);

    return (
        <section className="py-20 lg:py-32 bg-[#F4F1EE] border-t border-[#121212]/10">
            <div className="max-w-4xl mx-auto px-6 lg:px-12">
                <div className="text-center mb-16">
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.25em] block mb-3">
                        Frequently Asked Questions
                    </span>
                    <h2 className="text-3xl sm:text-4xl font-serif font-bold text-[#121212] tracking-tight">
                        자주 묻는 질문
                    </h2>
                    <p className="text-sm sm:text-base text-gray-700 mt-4 leading-relaxed font-medium">
                        미술품 물류, 행정 서류, 전시장 설치와 관련하여 큐레이터분들께서 가장 자주 문의하시는 내용입니다.
                    </p>
                </div>

                <div className="space-y-4">
                    {faqs.map((faq, idx) => {
                        const isOpen = openIndex === idx;
                        return (
                            <div
                                key={faq.q}
                                className="bg-white rounded-2xl border border-[#121212]/10 overflow-hidden shadow-sm transition-all"
                            >
                                <button
                                    type="button"
                                    aria-expanded={isOpen}
                                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                                    className="w-full p-6 text-left flex items-center justify-between gap-4"
                                >
                                    <span className="text-base font-bold text-[#121212] tracking-tight flex items-center gap-3">
                                        <span className="w-6 h-6 rounded-full bg-[#121212]/5 text-[#C5A059] text-xs font-bold flex items-center justify-center shrink-0">
                                            Q
                                        </span>
                                        {faq.q}
                                    </span>
                                    <ChevronDown
                                        className={`w-5 h-5 text-gray-400 shrink-0 transition-transform duration-300 ${
                                            isOpen ? 'rotate-180 text-[#C5A059]' : ''
                                        }`}
                                    />
                                </button>

                                <AnimatePresence initial={false}>
                                    {isOpen && (
                                        <motion.div
                                            initial={{ height: 0, opacity: 0 }}
                                            animate={{ height: 'auto', opacity: 1 }}
                                            exit={{ height: 0, opacity: 0 }}
                                            transition={{ duration: 0.25 }}
                                        >
                                            <div className="px-6 pb-6 pt-2 text-sm text-gray-700 leading-relaxed font-medium border-t border-gray-100">
                                                {faq.a}
                                            </div>
                                        </motion.div>
                                    )}
                                </AnimatePresence>
                            </div>
                        );
                    })}
                </div>

                {/* Direct Contact Banner */}
                <div className="mt-16 p-8 rounded-3xl bg-white border border-[#121212]/10 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div>
                        <h3 className="text-lg font-bold text-[#121212]">
                            추가적인 특수 전시 및 장기 프로젝트 문의
                        </h3>
                        <p className="text-xs sm:text-sm text-gray-600 mt-1">
                            전국 순회전, 국제 비엔날레, 대규모 소장품 수장고 이전 상담을 전문 큐레이터가 직접 응대합니다.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3 shrink-0">
                        <a
                            href={`tel:${telHref}`}
                            className="px-5 py-3 rounded-full bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-white text-xs font-bold transition-colors flex items-center gap-2"
                        >
                            <PhoneCall className="w-3.5 h-3.5" />
                            전담 센터 연결 ({displayPhone})
                        </a>
                        <a
                            href="#quick-consult"
                            className="px-5 py-3 rounded-full bg-[#F4F1EE] hover:bg-[#eae5df] text-[#121212] text-xs font-bold transition-colors flex items-center gap-2"
                        >
                            <Mail className="w-3.5 h-3.5" />
                            간편 상담 요청
                        </a>
                    </div>
                </div>
            </div>
        </section>
    );
}
