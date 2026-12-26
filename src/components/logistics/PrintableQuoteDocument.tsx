'use client';

import React, { useState, useSyncExternalStore } from 'react';
import { Printer } from 'lucide-react';
import type { ArtworkItem, LogisticsCustomLineItem } from '@/lib/logistics-pricing';
import { IN_APP_PRINT_NOTICE, isInAppBrowser, triggerSafePrint } from '@/lib/clipboard';

const subscribeNoop = () => () => {};
const getIsInAppSnapshot = () => isInAppBrowser();
const getIsInAppServerSnapshot = () => false;

export interface PrintableQuoteData {
    originRegion: string;
    destRegion: string;
    totalPieces: number;
    totalValueKRW: number;
    recommendedTruck: string;
    handlersCount: number;
    baseVehicleCost: number;
    laborCost: number;
    packagingCost: number;
    installCost: number;
    ladderCost: number;
    insuranceCost: number;
    customItems?: LogisticsCustomLineItem[];
    extraAdjustment?: number;
    adjustmentNote?: string;
    subtotal: number;
    vat: number;
    totalWithVat: number;
    artworks: ArtworkItem[];
    packaging: string;
    installation: string;
}

interface PrintableQuoteDocumentProps {
    quoteNo: string;
    todayStr: string;
    quoteData: PrintableQuoteData;
    organization?: string;
    contactName?: string;
    isFinalized?: boolean;
    scheduleInfo?: {
        installDate?: string;
        returnDate?: string;
        originDetail?: string;
        destDetail?: string;
    };
    contractSignature?: {
        signerName?: string;
        signedAt?: string;
        signatureDataUrl?: string;
    };
    settings: {
        companyName?: string;
        businessNumber?: string;
        representative?: string;
        address?: string;
        phone?: string;
        logisticsPhone?: string;
        email?: string;
    } | null;
}

export default function PrintableQuoteDocument({
    quoteNo,
    todayStr,
    quoteData,
    organization,
    contactName,
    isFinalized = false,
    scheduleInfo,
    contractSignature,
    settings,
}: PrintableQuoteDocumentProps) {
    const packagingDesc =
        quoteData.packaging === 'crate'
            ? '맞춤 목재 크레이트(Wooden Crate) 특수 포장'
            : quoteData.packaging === 'museum'
            ? '박물관급 중성지 3중 특수 포장 (타이벡 + 대전방지)'
            : quoteData.packagingCost > 0
            ? '기본 완충 포장 + 유리·아크릴 액자 보강'
            : '기본 완충 포장';

    const installDesc =
        quoteData.installation === 'laser'
            ? '레이저 레벨 수평 시공 및 와이어 결착'
            : quoteData.installation === 'basic'
            ? '기본 벽면 걸이 및 위치 배치'
            : '설치 옵션';

    const isInAppClient = useSyncExternalStore(
        subscribeNoop,
        getIsInAppSnapshot,
        getIsInAppServerSnapshot
    );
    const [manualInAppNotice, setManualInAppNotice] = useState(false);
    const inAppNotice = isInAppClient || manualInAppNotice;

    return (
        <div className="space-y-6">
            <div id="printable-quote" className="p-3 sm:p-8 border border-gray-300 rounded-2xl bg-white text-black space-y-6 font-sans">
                <div className="flex flex-col sm:flex-row print:flex-row justify-between items-start gap-3 border-b-2 border-black pb-4">
                    <div>
                        <h2 className="text-2xl font-serif font-black tracking-tight">
                            {isFinalized ? '미 술 품  물 류  확 정  견 적 서' : '미 술 품  물 류  예 상  견 적 서'}
                        </h2>
                        <p className="text-xs text-gray-600 mt-1">
                            {isFinalized
                                ? 'Final Confirmed Fine Art Logistics & Installation Quotation'
                                : 'Estimated Fine Art Logistics & Installation Quotation'}
                        </p>
                    </div>
                    <div className="text-right text-xs space-y-0.5">
                        <p><strong>견적번호:</strong> {quoteNo}</p>
                        <p><strong>견적일자:</strong> {todayStr}</p>
                        <p><strong>유효기간:</strong> 발행일로부터 30일간</p>
                    </div>
                </div>

                {/* Supplier & Client Info */}
                <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-4 text-xs border border-gray-200 p-4 rounded-xl bg-gray-50/50">
                    <div className="space-y-1">
                        <p className="font-bold text-gray-600 uppercase tracking-wider mb-1">공급자 (운송·설치사)</p>
                        <p><strong>상호:</strong> {settings?.companyName || '(주)아츠팩토리'}</p>
                        <p><strong>사업자등록번호:</strong> {settings?.businessNumber || '227-13-96095'}</p>
                        <p><strong>대표자:</strong> {settings?.representative || '이효주'}</p>
                        <p><strong>소재지:</strong> {settings?.address || '광주광역시 동구 문화전당로23번길 7, 2층 202호(남동)'}</p>
                        <p><strong>대표연락처:</strong> {settings?.logisticsPhone || settings?.phone || '062-224-0801'}{settings?.email ? ` (${settings.email})` : ''}</p>
                    </div>
                    <div className="space-y-1 border-t pt-3 sm:border-t-0 sm:pt-0 sm:border-l sm:pl-4 print:border-t-0 print:pt-0 print:border-l print:pl-4 border-gray-200">
                        <p className="font-bold text-gray-600 uppercase tracking-wider mb-1">공급받는 자 (신청 기관)</p>
                        <p><strong>기관/기업명:</strong> {organization || '귀하 / 미술관 / 갤러리'}</p>
                        <p><strong>담당자:</strong> {contactName || '담당 큐레이터'}</p>
                        <p><strong>운송 구간:</strong> {quoteData.originRegion} ➔ {quoteData.destRegion}</p>
                        {scheduleInfo?.originDetail && (
                            <p><strong>출발 상세:</strong> {scheduleInfo.originDetail}</p>
                        )}
                        {scheduleInfo?.destDetail && (
                            <p><strong>도착 상세:</strong> {scheduleInfo.destDetail}</p>
                        )}
                        {(scheduleInfo?.installDate || scheduleInfo?.returnDate) && (
                            <p>
                                <strong>작업 일정:</strong>{' '}
                                {scheduleInfo.installDate ? `반입 ${scheduleInfo.installDate}` : ''}
                                {scheduleInfo.installDate && scheduleInfo.returnDate ? ' / ' : ''}
                                {scheduleInfo.returnDate ? `철수 ${scheduleInfo.returnDate}` : ''}
                            </p>
                        )}
                        <p><strong>차량/인력:</strong> {quoteData.recommendedTruck} ({quoteData.handlersCount}인)</p>
                    </div>
                </div>

                {/* 1. Artwork Manifest Table */}
                <div className="space-y-2">
                    <div className="flex justify-between items-center text-xs">
                        <h3 className="font-bold text-gray-800 text-sm">1. 운송 대상 작품 명세</h3>
                        <span className="text-gray-600">
                            총 <strong>{quoteData.totalPieces}점</strong> &nbsp;|&nbsp; 평가액 합계: <strong>₩ {quoteData.totalValueKRW.toLocaleString()}</strong> ({(quoteData.totalValueKRW / 10000).toLocaleString()}만 원)
                        </span>
                    </div>
                    <div className="overflow-x-auto border border-gray-200 rounded-lg">
                        <table className="w-full text-xs border-collapse">
                            <thead>
                                <tr className="bg-gray-100 text-gray-700 font-semibold border-b border-gray-200">
                                    <th className="border-r border-gray-200 p-2 text-center w-10">No.</th>
                                    <th className="border-r border-gray-200 p-2 text-left">작품명</th>
                                    <th className="border-r border-gray-200 p-2 text-center w-28">작품 구분</th>
                                    <th className="border-r border-gray-200 p-2 text-left">규격 및 실측 치수</th>
                                    <th className="border-r border-gray-200 p-2 text-center w-14">수량</th>
                                    <th className="border-r border-gray-200 p-2 text-right w-28">작품 평가액</th>
                                    <th className="p-2 text-center w-28">비고</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-200">
                                {quoteData.artworks.map((a, idx) => {
                                    let typeLabel = '평면 회화';
                                    let dimensionText = '';
                                    let notes = '-';

                                    if (a.type === 'painting') {
                                        typeLabel = '평면 회화';
                                        const dimParts = [];
                                        if (a.width && a.height) dimParts.push(`${a.width}×${a.height}`);
                                        if (a.depth) dimParts.push(`${a.depth}`);
                                        const dimStr = dimParts.length > 0 ? ` (${dimParts.join('×')}cm)` : '';
                                        dimensionText = `${a.sizeTier}호${dimStr}`;
                                    } else if (a.type === 'glass_frame') {
                                        typeLabel = '유리/액자';
                                        dimensionText = a.width && a.height
                                            ? `외곽 ${a.width}×${a.height}${a.depth ? `×${a.depth}` : ''}cm`
                                            : '외곽 실측 규격';
                                        notes = '파손주의 완충';
                                    } else if (a.type === 'sculpture') {
                                        typeLabel = '도자/조각';
                                        dimensionText = a.width && a.height
                                            ? `입체 ${a.width}×${a.height}${a.depth ? `×${a.depth}` : ''}cm`
                                            : '입체 실측 규격';
                                        if (a.weight) notes = `중량 ${a.weight}kg`;
                                    } else {
                                        typeLabel = '대형/설치';
                                        dimensionText = '현장 실측 요망';
                                        notes = a.details || '설치 환경 협의';
                                    }

                                    const itemTotalValue = (a.declaredValue || 0) * 10000;

                                    return (
                                        <tr key={a.id || idx} className="hover:bg-gray-50/50">
                                            <td className="border-r border-gray-200 p-2 text-center text-gray-600">{idx + 1}</td>
                                            <td className="border-r border-gray-200 p-2 font-medium text-gray-900">{a.title || `작품 ${idx + 1}`}</td>
                                            <td className="border-r border-gray-200 p-2 text-center text-gray-700">{typeLabel}</td>
                                            <td className="border-r border-gray-200 p-2 text-gray-700 font-mono text-[11px]">{dimensionText}</td>
                                            <td className="border-r border-gray-200 p-2 text-center font-semibold text-gray-800">{a.quantity}점</td>
                                            <td className="border-r border-gray-200 p-2 text-right font-mono text-gray-800">
                                                ₩ {itemTotalValue.toLocaleString()}
                                            </td>
                                            <td className="p-2 text-center text-gray-600 text-[11px] truncate max-w-[120px]">{notes}</td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                            <tfoot className="bg-gray-50 font-bold border-t border-gray-200 text-gray-800">
                                <tr>
                                    <td colSpan={4} className="border-r border-gray-200 p-2 text-center">
                                        작품 내역 소계 (총 {quoteData.artworks.length}개 품목)
                                    </td>
                                    <td className="border-r border-gray-200 p-2 text-center text-black">{quoteData.totalPieces}점</td>
                                    <td className="border-r border-gray-200 p-2 text-right font-mono text-black">
                                        ₩ {quoteData.totalValueKRW.toLocaleString()}
                                    </td>
                                    <td className="p-2 text-center text-gray-500 text-[11px]">-</td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>
                </div>

                {/* 2. Service & Cost Breakdown Table */}
                <div className="space-y-2">
                    <div className="flex justify-between items-center text-xs">
                        <h3 className="font-bold text-gray-800 text-sm">2. 운송 및 작업 견적 내역</h3>
                        <span className="text-gray-600">특수차량, 인건비, 포장·설치 및 보험료</span>
                    </div>
                    <div className="overflow-x-auto">
                    <table className="w-full min-w-[520px] text-xs border-collapse border border-gray-200">
                        <thead>
                            <tr className="bg-gray-100 text-gray-700">
                                <th className="border border-gray-200 p-2 text-center">항목</th>
                                <th className="border border-gray-200 p-2 text-left">세부 내역</th>
                                <th className="border border-gray-200 p-2 text-center">수량/규격</th>
                                <th className="border border-gray-200 p-2 text-right">금액(원)</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td className="border border-gray-200 p-2 text-center font-bold">미술품 전용 운임</td>
                                <td className="border border-gray-200 p-2">{quoteData.recommendedTruck} 안전 결박·완충 운송</td>
                                <td className="border border-gray-200 p-2 text-center">1식</td>
                                <td className="border border-gray-200 p-2 text-right">{quoteData.baseVehicleCost.toLocaleString()}</td>
                            </tr>
                            <tr>
                                <td className="border border-gray-200 p-2 text-center font-bold">전문 인건비</td>
                                <td className="border border-gray-200 p-2">전문 아트 핸들러 상·하차 및 반입</td>
                                <td className="border border-gray-200 p-2 text-center">{quoteData.handlersCount}인</td>
                                <td className="border border-gray-200 p-2 text-right">{quoteData.laborCost.toLocaleString()}</td>
                            </tr>
                            {quoteData.packagingCost > 0 && (
                                <tr>
                                    <td className="border border-gray-200 p-2 text-center font-bold">특수 포장비</td>
                                    <td className="border border-gray-200 p-2">{packagingDesc}</td>
                                    <td className="border border-gray-200 p-2 text-center">{quoteData.totalPieces}점</td>
                                    <td className="border border-gray-200 p-2 text-right">{quoteData.packagingCost.toLocaleString()}</td>
                                </tr>
                            )}
                            {quoteData.installCost > 0 && (
                                <tr>
                                    <td className="border border-gray-200 p-2 text-center font-bold">전시장 설치비</td>
                                    <td className="border border-gray-200 p-2">{installDesc}</td>
                                    <td className="border border-gray-200 p-2 text-center">{quoteData.totalPieces}점</td>
                                    <td className="border border-gray-200 p-2 text-right">{quoteData.installCost.toLocaleString()}</td>
                                </tr>
                            )}
                            {quoteData.ladderCost > 0 && (
                                <tr>
                                    <td className="border border-gray-200 p-2 text-center font-bold">특수장비비</td>
                                    <td className="border border-gray-200 p-2">고층·계단 반입용 사다리차 지원</td>
                                    <td className="border border-gray-200 p-2 text-center">1식</td>
                                    <td className="border border-gray-200 p-2 text-right">{quoteData.ladderCost.toLocaleString()}</td>
                                </tr>
                            )}
                            {quoteData.insuranceCost > 0 && (
                                <tr>
                                    <td className="border border-gray-200 p-2 text-center font-bold">동산물류보험</td>
                                    <td className="border border-gray-200 p-2">미술품 적하 특약 보험 (10억 한도 담보)</td>
                                    <td className="border border-gray-200 p-2 text-center">1식</td>
                                    <td className="border border-gray-200 p-2 text-right">{quoteData.insuranceCost.toLocaleString()}</td>
                                </tr>
                            )}
                            {quoteData.customItems &&
                                quoteData.customItems.map((ci, idx) => (
                                    <tr key={ci.id || idx}>
                                        <td className="border border-gray-200 p-2 text-center font-bold">추가 항목</td>
                                        <td className="border border-gray-200 p-2">
                                            {ci.label}
                                            {ci.note ? ` (${ci.note})` : ''}
                                        </td>
                                        <td className="border border-gray-200 p-2 text-center">{ci.quantity}</td>
                                        <td className="border border-gray-200 p-2 text-right">
                                            {ci.amount.toLocaleString()}
                                        </td>
                                    </tr>
                                ))}
                            {typeof quoteData.extraAdjustment === 'number' && quoteData.extraAdjustment !== 0 && (
                                <tr>
                                    <td className="border border-gray-200 p-2 text-center font-bold">
                                        {quoteData.extraAdjustment < 0 ? '특별 할인' : '현장 추가 조정'}
                                    </td>
                                    <td className="border border-gray-200 p-2">
                                        {quoteData.adjustmentNote || (quoteData.extraAdjustment < 0 ? '협의 할인 적용' : '현장 실측 및 특수 작업 추가')}
                                    </td>
                                    <td className="border border-gray-200 p-2 text-center">1식</td>
                                    <td className="border border-gray-200 p-2 text-right">
                                        {quoteData.extraAdjustment > 0 ? '+' : ''}
                                        {quoteData.extraAdjustment.toLocaleString()}
                                    </td>
                                </tr>
                            )}
                        </tbody>
                        <tfoot>
                            <tr className="bg-gray-50 font-bold">
                                <td colSpan={3} className="border border-gray-200 p-2.5 text-right">공급가액</td>
                                <td className="border border-gray-200 p-2.5 text-right font-mono">₩ {quoteData.subtotal.toLocaleString()}</td>
                            </tr>
                            <tr className="bg-gray-50 font-bold">
                                <td colSpan={3} className="border border-gray-200 p-2.5 text-right">부가가치세 (10%)</td>
                                <td className="border border-gray-200 p-2.5 text-right font-mono">₩ {quoteData.vat.toLocaleString()}</td>
                            </tr>
                            <tr className="bg-black text-white font-bold text-sm">
                                <td colSpan={3} className="border border-black p-3 text-right">총 견적 금액 (VAT 포함)</td>
                                <td className="border border-black p-3 text-right font-mono">₩ {quoteData.totalWithVat.toLocaleString()}</td>
                            </tr>
                        </tfoot>
                    </table>
                    </div>
                </div>

                <div className="pt-4 border-t border-gray-200 space-y-4">
                    <p className="text-center text-xs text-gray-600">
                        위와 같이 정히 견적{contractSignature?.signatureDataUrl ? ' 및 운송·설치 계약을 체결' : ''}합니다. &nbsp;&nbsp;{' '}
                        <strong>{settings?.companyName || '(주)아츠팩토리'} (직인생략)</strong>
                    </p>
                    {contractSignature?.signatureDataUrl && (
                        <div className="flex flex-col sm:flex-row print:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4 p-4 rounded-xl border border-gray-300 bg-gray-50/70">
                            <div className="text-xs space-y-1">
                                <p className="font-bold text-black">전자계약 체결 확인 (고객 자필 서명)</p>
                                <p className="text-gray-700">
                                    <strong>서명자:</strong> {contractSignature.signerName || contactName || '-'}
                                </p>
                                {contractSignature.signedAt && (
                                    <p className="text-gray-600">
                                        <strong>서명일시:</strong>{' '}
                                        {new Date(contractSignature.signedAt).toLocaleString('ko-KR')}
                                    </p>
                                )}
                            </div>
                            <div className="bg-white border border-gray-200 rounded-lg px-3 py-1.5">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={contractSignature.signatureDataUrl}
                                    alt="고객 전자 서명"
                                    className="h-14 w-auto object-contain"
                                />
                            </div>
                        </div>
                    )}
                </div>
            </div>

            <div className="space-y-3 print:hidden">
                {inAppNotice && (
                    <div
                        role="status"
                        className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-950 leading-relaxed"
                    >
                        {IN_APP_PRINT_NOTICE}
                    </div>
                )}
                <div className="flex gap-4">
                    <button
                        type="button"
                        onClick={() => triggerSafePrint(() => setManualInAppNotice(true))}
                        className="flex-1 py-4 bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-white font-bold text-sm rounded-full transition-all flex items-center justify-center gap-2"
                    >
                        <Printer className="w-4 h-4" />
                        지금 인쇄 / PDF 다운로드
                    </button>
                </div>
            </div>
        </div>
    );
}
