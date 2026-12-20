"use client";

import React from 'react';
import { Building2, User, Scale } from 'lucide-react';

export default function TaxBenefits() {
    return (
        <div className="mt-20 pt-14 border-t border-black/[0.06]">
            {/* 제목 영역 */}
            <div className="text-center mb-10 space-y-2">
                <h3 className="text-xl sm:text-2xl lg:text-3xl font-black text-black tracking-tight leading-snug">
                    비용처리로 줄이는 세금: <span className="text-[#8E4F43]">법인</span> vs <span className="text-[#2F6F52]">개인</span> 사업자 절세 비교
                </h3>
                <p className="text-xs sm:text-sm text-gray-600">
                    미술품 렌탈료는 전액 경비 처리, 구매 시 점당 1,000만 원 이하 손비 처리가 가능합니다.
                </p>
            </div>

            {/* 인포그래픽 컨테이너 */}
            <div className="relative bg-gradient-to-br from-[#f8fafc] via-white to-[#f1f5f9] rounded-[32px] sm:rounded-[40px] p-6 sm:p-10 lg:p-14 border border-gray-100 shadow-[0_20px_50px_-20px_rgba(0,0,0,0.05)] overflow-hidden">
                <div className="relative grid grid-cols-1 lg:grid-cols-11 items-center gap-10 lg:gap-4">

                    {/* 좌측: 법인사업자 구조 */}
                    <div className="lg:col-span-4 flex flex-col items-center">
                        <h4 className="text-base sm:text-lg font-bold text-center mb-6 leading-snug">
                            <span className="text-[#1e3a8a] block">법인사업자의</span>
                            절세 및 실제 부담 비중
                        </h4>

                        <div className="relative w-52 h-52 sm:w-56 sm:h-56 flex items-center justify-center">
                            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="40" fill="transparent" stroke="#1e3a8a" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset="0" />
                                <circle cx="50" cy="50" r="40" fill="transparent" stroke="#C6A68F" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset={`${251.2 * 0.66}`} />
                            </svg>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center">
                                    <Building2 className="w-8 h-8 text-[#1e3a8a] mb-1" />
                                    <span className="text-[11px] font-black bg-gray-100 px-2 py-0.5 rounded">법인</span>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 w-full max-w-xs mt-5">
                            <div className="bg-white border border-[#C6A68F]/40 p-3 rounded-2xl shadow-sm text-center">
                                <span className="block text-[11px] font-bold text-[#8E4F43]">최대 절세 효과</span>
                                <span className="text-xl font-black text-[#8E4F43] tabular-nums">34%</span>
                            </div>
                            <div className="bg-[#1e3a8a] p-3 rounded-2xl shadow-sm text-center text-white">
                                <span className="block text-[11px] font-bold text-white/80">실제 부담</span>
                                <span className="text-xl font-black tabular-nums">66%</span>
                            </div>
                        </div>
                    </div>

                    {/* 중앙: 대조 테이블 */}
                    <div className="lg:col-span-3 flex flex-col items-center">
                        <div className="mb-5 p-3.5 bg-white rounded-full shadow-sm border border-gray-100 flex items-center justify-center">
                            <Scale className="w-8 h-8 text-gray-500" />
                        </div>

                        <div className="w-full bg-white rounded-2xl border border-gray-100 shadow-sm overflow-x-auto">
                            <div className="bg-gray-100 py-2.5 px-2 text-center font-bold text-xs text-gray-700">
                                사업자 유형별 비교
                            </div>
                            <table className="w-full text-xs sm:text-sm border-collapse">
                                <thead>
                                    <tr className="border-b border-gray-100 font-black text-xs text-gray-600">
                                        <th className="py-2 px-1 border-r border-gray-100">구분</th>
                                        <th className="py-2 px-1 border-r border-gray-100 bg-[#1e3a8a]/[0.03] text-[#1e3a8a]">법인</th>
                                        <th className="py-2 px-1 bg-[#B45309]/[0.03] text-[#B45309]">개인</th>
                                    </tr>
                                </thead>
                                <tbody className="font-bold">
                                    <tr className="border-b border-gray-100">
                                        <td className="py-2.5 px-2 text-center text-gray-700 font-medium">절세 효과</td>
                                        <td className="py-2.5 px-1 text-center text-[#1e3a8a] tabular-nums">최대 34%</td>
                                        <td className="py-2.5 px-1 text-center text-[#B45309] tabular-nums">최대 51%</td>
                                    </tr>
                                    <tr className="border-b border-gray-100">
                                        <td className="py-2.5 px-2 text-center text-gray-700 font-medium">실제 부담</td>
                                        <td className="py-2.5 px-1 text-center tabular-nums">66%</td>
                                        <td className="py-2.5 px-1 text-center tabular-nums">49%</td>
                                    </tr>
                                    <tr>
                                        <td className="py-2.5 px-2 text-center text-gray-700 font-medium">관련 세목</td>
                                        <td className="py-2.5 px-1 text-center text-xs font-medium text-gray-600 border-r border-gray-100">
                                            부가세·법인세
                                        </td>
                                        <td className="py-2.5 px-1 text-center text-xs font-medium text-gray-600">
                                            부가세·소득세
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                    </div>

                    {/* 우측: 개인사업자 구조 */}
                    <div className="lg:col-span-4 flex flex-col items-center">
                        <h4 className="text-base sm:text-lg font-bold text-center mb-6 leading-snug">
                            <span className="text-[#B45309] block">개인사업자의</span>
                            절세 및 실제 부담 비중
                        </h4>

                        <div className="relative w-52 h-52 sm:w-56 sm:h-56 flex items-center justify-center">
                            <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                                <circle cx="50" cy="50" r="40" fill="transparent" stroke="#fbbf24" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset="0" />
                                <circle cx="50" cy="50" r="40" fill="transparent" stroke="#d97706" strokeWidth="18" strokeDasharray="251.2" strokeDashoffset={`${251.2 * 0.49}`} />
                            </svg>
                            <div className="absolute inset-0 flex items-center justify-center">
                                <div className="bg-white p-3.5 rounded-2xl shadow-sm border border-gray-100 flex flex-col items-center">
                                    <User className="w-8 h-8 text-[#B45309] mb-1" />
                                    <span className="text-[11px] font-black bg-gray-100 px-2 py-0.5 rounded">개인</span>
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-3 w-full max-w-xs mt-5">
                            <div className="bg-white border border-[#B45309]/40 p-3 rounded-2xl shadow-sm text-center">
                                <span className="block text-[11px] font-bold text-[#B45309]">최대 절세 효과</span>
                                <span className="text-xl font-black text-[#B45309] tabular-nums">51%</span>
                            </div>
                            <div className="bg-[#9a3412] p-3 rounded-2xl shadow-sm text-center text-white">
                                <span className="block text-[11px] font-bold text-white/80">실제 부담</span>
                                <span className="text-xl font-black tabular-nums">49%</span>
                            </div>
                        </div>
                    </div>

                </div>
            </div>

            <div className="mt-6 text-center text-xs text-gray-500 leading-relaxed space-y-1">
                <p>* 위 수치는 최고 세율 구간 기준 예시이며, 실제 절세 폭은 사업자의 과세표준 및 세율 구간에 따라 달라집니다.</p>
                <p>
                    * 법인세법 시행령 제19조에 따라 미술품{' '}
                    <strong className="font-bold text-gray-700">렌탈료는 전액 경비 처리</strong>,{' '}
                    <strong className="font-bold text-gray-700">구매는 점당 1,000만 원 이하</strong> 시 즉시 손비 인정됩니다. 세부 사항은 담당 세무사에게 확인해 주세요.
                </p>
            </div>
        </div>
    );
}
