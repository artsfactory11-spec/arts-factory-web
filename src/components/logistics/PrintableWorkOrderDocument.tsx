'use client';

import React from 'react';
import { Printer } from 'lucide-react';
import {
    ART_PACKING_MATERIAL_ITEMS,
    ART_TYPE_LABELS,
    ArtworkItem,
    ELEVATOR_LABELS,
    ElevatorType,
    INSTALLATION_LABELS,
    InstallationOption,
    PACKAGING_LABELS,
    PackagingOption,
    PHOTO_CATEGORY_LABELS,
    LogisticsPhotoCategory,
    REGION_LABELS,
    Region,
    TRIP_TYPE_LABELS,
    TripType,
} from '@/lib/logistics-pricing';

export interface WorkOrderPhotoItem {
    url: string;
    category: LogisticsPhotoCategory;
    caption?: string;
}

export interface PrintableWorkOrderData {
    quoteNumber: string;
    organization: string;
    contactName: string;
    phone: string;
    tripType: TripType;
    originRegion: Region;
    destRegion: Region;
    originElevator: ElevatorType;
    destElevator: ElevatorType;
    originDetailAddress?: string;
    destDetailAddress?: string;
    installDate?: string;
    returnDate?: string;
    ladderTruck: boolean;
    packaging: PackagingOption;
    installation: InstallationOption;
    insuranceEnabled: boolean;
    requiresSiteSurvey: boolean;
    recommendedTruck: string;
    handlersCount: number;
    vehicleInfo?: string;
    handlerTeam?: string;
    dispatchMemo?: string;
    customerMemo?: string;
    packingMaterials?: Record<string, number>;
    totalPieces: number;
    totalValueKRW: number;
    artworks: ArtworkItem[];
    sitePhotos?: WorkOrderPhotoItem[];
}

interface PrintableWorkOrderDocumentProps {
    data: PrintableWorkOrderData;
    companyName?: string;
    companyPhone?: string;
}

export default function PrintableWorkOrderDocument({
    data,
    companyName = '(주)아츠팩토리',
    companyPhone = '062-224-0801',
}: PrintableWorkOrderDocumentProps) {
    const todayStr = new Date().toISOString().split('T')[0];

    const materialEntries: [string, number][] = ART_PACKING_MATERIAL_ITEMS.map((item) => [
        item,
        Number(data.packingMaterials?.[item] || 0),
    ]);

    const extraMaterials = Object.entries(data.packingMaterials || {}).filter(
        ([k, v]) => !(ART_PACKING_MATERIAL_ITEMS as readonly string[]).includes(k) && Number(v) > 0
    );
    const allMaterials: [string, number][] = [
        ...materialEntries,
        ...extraMaterials.map(([k, v]) => [k, Number(v)] as [string, number]),
    ];

    const materialRows: Array<[[string, number], [string, number] | null]> = [];
    for (let i = 0; i < allMaterials.length; i += 2) {
        materialRows.push([allMaterials[i], allMaterials[i + 1] ?? null]);
    }

    return (
        <div className="space-y-6">
            <div
                id="printable-workorder"
                className="p-7 border border-gray-300 rounded-2xl bg-white text-black space-y-5 font-sans text-xs"
            >
                {/* Header */}
                <div className="flex justify-between items-start border-b-2 border-black pb-3">
                    <div>
                        <span className="text-[11px] font-bold uppercase tracking-widest text-gray-600 block">
                            {companyName} Fine Art Logistics Field Operations
                        </span>
                        <h2 className="text-2xl font-serif font-black tracking-tight mt-0.5">
                            아트물류 현장 작업지시서 · 상태점검표
                        </h2>
                        <p className="text-[11px] text-gray-600 mt-0.5">
                            Art Handler Work Order &amp; Artwork Condition Report (현장 팀 전용)
                        </p>
                    </div>
                    <div className="text-right space-y-0.5 text-[11px]">
                        <p>
                            <strong>작업번호:</strong> <span className="font-mono">{data.quoteNumber}</span>
                        </p>
                        <p>
                            <strong>발행일자:</strong> {todayStr}
                        </p>
                        <p>
                            <strong>상황실 연락처:</strong> {companyPhone}
                        </p>
                        {data.requiresSiteSurvey && (
                            <p className="font-black text-amber-800">★ 대형·설치 작품 포함 (현장 실사 확인 필수)</p>
                        )}
                    </div>
                </div>

                {/* 1. 작업 개요 및 배차 정보 */}
                <div className="space-y-1.5">
                    <h3 className="font-bold text-sm text-black">1. 작업 개요 및 배차 정보</h3>
                    <table className="w-full border-collapse border border-gray-300 text-[11px]">
                        <tbody>
                            <tr>
                                <th className="border border-gray-300 bg-gray-100 p-2 w-24 text-left">신청 기관</th>
                                <td className="border border-gray-300 p-2 font-bold">{data.organization}</td>
                                <th className="border border-gray-300 bg-gray-100 p-2 w-24 text-left">현장 담당자</th>
                                <td className="border border-gray-300 p-2 font-bold">
                                    {data.contactName} ({data.phone})
                                </td>
                            </tr>
                            <tr>
                                <th className="border border-gray-300 bg-gray-100 p-2 text-left">반입(운송)일</th>
                                <td className="border border-gray-300 p-2 font-bold">
                                    {data.installDate || '협의 중'} ({TRIP_TYPE_LABELS[data.tripType]})
                                </td>
                                <th className="border border-gray-300 bg-gray-100 p-2 text-left">철수(반출)일</th>
                                <td className="border border-gray-300 p-2 font-bold">
                                    {data.returnDate || (data.tripType === 'round_trip' ? '추후 확정' : '해당 없음')}
                                </td>
                            </tr>
                            <tr>
                                <th className="border border-gray-300 bg-gray-100 p-2 text-left">출발지</th>
                                <td className="border border-gray-300 p-2">
                                    <strong>{REGION_LABELS[data.originRegion]}</strong> ({ELEVATOR_LABELS[data.originElevator]})
                                    {data.originDetailAddress && (
                                        <span className="block text-gray-700 mt-0.5">{data.originDetailAddress}</span>
                                    )}
                                </td>
                                <th className="border border-gray-300 bg-gray-100 p-2 text-left">도착지</th>
                                <td className="border border-gray-300 p-2">
                                    <strong>{REGION_LABELS[data.destRegion]}</strong> ({ELEVATOR_LABELS[data.destElevator]})
                                    {data.destDetailAddress && (
                                        <span className="block text-gray-700 mt-0.5">{data.destDetailAddress}</span>
                                    )}
                                </td>
                            </tr>
                            <tr>
                                <th className="border border-gray-300 bg-gray-100 p-2 text-left">투입 차량</th>
                                <td className="border border-gray-300 p-2">
                                    {data.recommendedTruck}
                                    {data.vehicleInfo ? ` / ${data.vehicleInfo}` : ''}
                                </td>
                                <th className="border border-gray-300 bg-gray-100 p-2 text-left">투입 인력</th>
                                <td className="border border-gray-300 p-2">
                                    전문 핸들러 {data.handlersCount}인{data.handlerTeam ? ` (${data.handlerTeam})` : ''}
                                </td>
                            </tr>
                            <tr>
                                <th className="border border-gray-300 bg-gray-100 p-2 text-left">작업 옵션</th>
                                <td colSpan={3} className="border border-gray-300 p-2">
                                    포장: <strong>{PACKAGING_LABELS[data.packaging]}</strong> &nbsp;|&nbsp; 설치:{' '}
                                    <strong>{INSTALLATION_LABELS[data.installation]}</strong> &nbsp;|&nbsp; 사다리차:{' '}
                                    <strong>{data.ladderTruck ? '투입' : '미사용'}</strong> &nbsp;|&nbsp; 적하보험:{' '}
                                    <strong>{data.insuranceEnabled ? '가입 (상태점검 필수)' : '미가입'}</strong>
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                {/* 2. 현장 자재 준비 체크리스트 */}
                <div className="space-y-1.5">
                    <h3 className="font-bold text-sm text-black">2. 포장 · 설치 자재 준비 체크리스트</h3>
                    <table className="w-full border-collapse border border-gray-300 text-[11px]">
                        <thead>
                            <tr className="bg-gray-100">
                                <th className="border border-gray-300 p-1.5 text-left w-[34%]">자재 품목</th>
                                <th className="border border-gray-300 p-1.5 text-center w-[8%]">수량</th>
                                <th className="border border-gray-300 p-1.5 text-center w-[8%]">확인</th>
                                <th className="border border-gray-300 p-1.5 text-left w-[34%]">자재 품목</th>
                                <th className="border border-gray-300 p-1.5 text-center w-[8%]">수량</th>
                                <th className="border border-gray-300 p-1.5 text-center w-[8%]">확인</th>
                            </tr>
                        </thead>
                        <tbody>
                            {materialRows.map(([left, right], idx) => (
                                <tr key={idx}>
                                    <td className="border border-gray-300 p-1.5 font-medium">{left[0]}</td>
                                    <td className="border border-gray-300 p-1.5 text-center font-mono font-bold">
                                        {left[1] > 0 ? left[1] : '-'}
                                    </td>
                                    <td className="border border-gray-300 p-1.5 text-center">☐</td>
                                    <td className="border border-gray-300 p-1.5 font-medium">{right ? right[0] : ''}</td>
                                    <td className="border border-gray-300 p-1.5 text-center font-mono font-bold">
                                        {right ? (right[1] > 0 ? right[1] : '-') : ''}
                                    </td>
                                    <td className="border border-gray-300 p-1.5 text-center">{right ? '☐' : ''}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* 3. 작품 명세 & 상·하차 상태 점검표 */}
                <div className="space-y-1.5">
                    <div className="flex justify-between items-center">
                        <h3 className="font-bold text-sm text-black">3. 운송 작품 명세 및 상태점검표 (Condition Report)</h3>
                        <span className="text-[11px] text-gray-700">
                            총 <strong>{data.totalPieces}점</strong> (평가액 ₩{data.totalValueKRW.toLocaleString()})
                        </span>
                    </div>
                    <table className="w-full border-collapse border border-gray-300 text-[11px]">
                        <thead>
                            <tr className="bg-gray-100">
                                <th className="border border-gray-300 p-1.5 text-center w-8">No</th>
                                <th className="border border-gray-300 p-1.5 text-left">작품명 / 구분</th>
                                <th className="border border-gray-300 p-1.5 text-left">규격 · 중량</th>
                                <th className="border border-gray-300 p-1.5 text-center w-10">수량</th>
                                <th className="border border-gray-300 p-1.5 text-center w-28">상차 전 점검</th>
                                <th className="border border-gray-300 p-1.5 text-center w-28">하차·설치 점검</th>
                                <th className="border border-gray-300 p-1.5 text-left w-28">특이사항 메모</th>
                            </tr>
                        </thead>
                        <tbody>
                            {data.artworks.map((a, idx) => (
                                <tr key={a.id || idx}>
                                    <td className="border border-gray-300 p-1.5 text-center font-mono">{idx + 1}</td>
                                    <td className="border border-gray-300 p-1.5">
                                        <div className="flex items-center gap-2">
                                            {a.photos && a.photos.length > 0 && (
                                                /* eslint-disable-next-line @next/next/no-img-element */
                                                <img
                                                    src={a.photos[0]}
                                                    alt={a.title}
                                                    className="w-9 h-9 rounded object-cover border border-gray-200 shrink-0"
                                                />
                                            )}
                                            <div>
                                                <span className="font-bold block">{a.title}</span>
                                                <span className="text-[10px] text-gray-600">
                                                    {ART_TYPE_LABELS[a.type] || a.type}
                                                </span>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="border border-gray-300 p-1.5 font-mono text-[10px]">
                                        {a.type === 'painting'
                                            ? `${a.sizeTier}호 (${a.width || '-'}×${a.height || '-'}cm)`
                                            : a.type === 'installation'
                                            ? '현장 실측 품목'
                                            : `${a.width || '-'}×${a.height || '-'}${a.depth ? `×${a.depth}` : ''}cm`}
                                        {a.weight ? ` / ${a.weight}kg` : ''}
                                    </td>
                                    <td className="border border-gray-300 p-1.5 text-center font-bold">{a.quantity}</td>
                                    <td className="border border-gray-300 p-1.5 text-center">☐ 정상 &nbsp; ☐ 특이</td>
                                    <td className="border border-gray-300 p-1.5 text-center">☐ 정상 &nbsp; ☐ 특이</td>
                                    <td className="border border-gray-300 p-1.5 text-[10px] text-gray-600">
                                        {a.details || ''}
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>

                {/* 4. 현장 유의사항 및 참고 사진 */}
                <div className="space-y-2">
                    <h3 className="font-bold text-sm text-black">4. 현장 반입 유의사항 및 요청사항</h3>
                    <div className="border border-gray-300 rounded-lg p-3 bg-amber-50/40 space-y-1.5 text-[11px]">
                        <p>
                            <strong>■ 배차·현장 유의사항:</strong>{' '}
                            {data.dispatchMemo || '별도 기재 사항 없음 (현장 도착 30분 전 담당자 연락 필수)'}
                        </p>
                        {data.customerMemo && (
                            <p>
                                <strong>■ 고객 요청사항:</strong> {data.customerMemo}
                            </p>
                        )}
                    </div>

                    {data.sitePhotos && data.sitePhotos.length > 0 && (
                        <div className="grid grid-cols-3 gap-2 pt-1">
                            {data.sitePhotos.slice(0, 6).map((p, i) => (
                                <div key={`${p.url}-${i}`} className="border border-gray-200 rounded-lg overflow-hidden">
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={p.url}
                                        alt={p.caption || PHOTO_CATEGORY_LABELS[p.category]}
                                        className="w-full h-24 object-cover"
                                    />
                                    <div className="px-2 py-1 bg-gray-50 text-[10px] truncate">
                                        <strong>[{PHOTO_CATEGORY_LABELS[p.category]}]</strong> {p.caption || ''}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* 5. 인수·인계 확인 서명란 */}
                <div className="grid grid-cols-2 gap-4 pt-2 border-t border-gray-300 text-[11px]">
                    <div className="border border-gray-300 rounded-lg p-3 space-y-2">
                        <p className="font-bold">상차 및 운송·설치 책임자 (핸들러 팀장)</p>
                        <div className="flex justify-between text-gray-600 pt-3">
                            <span>성명: ___________________</span>
                            <span>(서명)</span>
                        </div>
                    </div>
                    <div className="border border-gray-300 rounded-lg p-3 space-y-2">
                        <p className="font-bold">작품 이상 유무 최종 인수 확인 (고객 담당자)</p>
                        <div className="flex justify-between text-gray-600 pt-3">
                            <span>성명: ___________________</span>
                            <span>(서명)</span>
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex gap-4 print:hidden">
                <button
                    type="button"
                    onClick={() => window.print()}
                    className="flex-1 py-4 bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-white font-bold text-sm rounded-full transition-all flex items-center justify-center gap-2"
                >
                    <Printer className="w-4 h-4" />
                    현장 작업지시서 인쇄 / PDF 저장
                </button>
            </div>
        </div>
    );
}
