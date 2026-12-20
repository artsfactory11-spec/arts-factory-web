'use client';

import React, { useState, useMemo } from 'react';
import { useSearchParams } from 'next/navigation';
import { Plus, Truck, Users, Printer, FileSpreadsheet, Building, AlertCircle } from 'lucide-react';
import { AnimatePresence } from 'framer-motion';
import LogisticsQuoteModal from './LogisticsQuoteModal';
import ArtworkItemCard from './ArtworkItemCard';
import { deleteStorageFileByUrl } from '@/lib/upload';
import {
    ArtworkItem,
    CustomerSegment,
    CUSTOMER_SEGMENT_LABELS,
    TripType,
    Region,
    ElevatorType,
    PackagingOption,
    InstallationOption,
    ServicePackage,
    ServiceScope,
    LogisticsPricingConfig,
    DEFAULT_LOGISTICS_CONFIG,
    REGION_LABELS,
    ART_TYPE_LABELS,
    SIZE_LABELS,
    formatKoreanCurrency,
    calculateLogisticsQuote,
} from '@/lib/logistics-pricing';

export type { ArtworkItem, TripType, Region, ElevatorType, PackagingOption, InstallationOption };
export { ART_TYPE_LABELS, SIZE_LABELS, formatKoreanCurrency };

interface LogisticsCalculatorProps {
    pricingConfig?: LogisticsPricingConfig;
    consultPhone?: string;
}

export default function LogisticsCalculator({ pricingConfig, consultPhone }: LogisticsCalculatorProps) {
    const activeConfig = pricingConfig ?? DEFAULT_LOGISTICS_CONFIG;
    const roundTripPct = Math.round(activeConfig.roundTripDiscountRate * 100);
    const consolidationPct = Math.round(activeConfig.consolidationDiscountRate * 100);
    const insurancePct = Number((activeConfig.insuranceRate * 100).toFixed(2));
    const dpMinHandlers = activeConfig.dpMinHandlers || 3;

    const searchParams = useSearchParams();
    const initialService = searchParams.get('service') as ServicePackage | null;

    const [customerSegment, setCustomerSegment] = useState<CustomerSegment>('association');
    const [serviceScope, setServiceScope] = useState<ServiceScope>(() =>
        initialService === 'basic_transport' ||
        initialService === 'regional_shuttle' ||
        initialService === 'crate_storage'
            ? 'transport_only'
            : 'transport_and_dp'
    );
    const [tripType, setTripType] = useState<TripType>(() =>
        initialService === 'regional_shuttle'
            ? 'consolidation'
            : initialService === 'basic_transport'
            ? 'one_way'
            : 'round_trip'
    );
    const [artworks, setArtworks] = useState<ArtworkItem[]>([
        {
            id: 'art-1',
            title: '작품 1',
            type: 'painting',
            frameMaterial: 'none',
            sizeTier: '50',
            width: 116,
            height: 91,
            depth: 3,
            quantity: 2,
            declaredValue: 2000,
        },
    ]);
    const [originRegion, setOriginRegion] = useState<Region>('jeolla');
    const [destRegion, setDestRegion] = useState<Region>('capital');
    const [originElevator, setOriginElevator] = useState<ElevatorType>('cargo');
    const [destElevator, setDestElevator] = useState<ElevatorType>('passenger');
    const [ladderTruck, setLadderTruck] = useState<boolean>(false);
    const [packaging, setPackaging] = useState<PackagingOption>(() =>
        initialService === 'crate_storage'
            ? 'crate'
            : initialService === 'basic_transport' || initialService === 'regional_shuttle'
            ? 'standard'
            : 'museum'
    );
    const [installation, setInstallation] = useState<InstallationOption>(() =>
        initialService === 'basic_transport' ||
        initialService === 'regional_shuttle' ||
        initialService === 'crate_storage'
            ? 'none'
            : 'laser'
    );
    const [insuranceEnabled, setInsuranceEnabled] = useState<boolean>(true);
    const [isQuoteModalOpen, setIsQuoteModalOpen] = useState(false);
    const [quoteModalInitialTab, setQuoteModalInitialTab] = useState<'form' | 'print'>('form');

    const handleScopeChange = (nextScope: ServiceScope) => {
        setServiceScope(nextScope);
        if (nextScope === 'transport_only') {
            setInstallation('none');
        } else if (installation === 'none') {
            setInstallation('laser');
        }
    };

    const derivedPackage: ServicePackage =
        tripType === 'consolidation'
            ? 'regional_shuttle'
            : packaging === 'crate'
            ? 'crate_storage'
            : serviceScope === 'transport_and_dp'
            ? 'transport_dp'
            : 'basic_transport';

    const handleAddArtwork = () => {
        setArtworks((prev) => [
            ...prev,
            {
                id: `art-${Date.now()}`,
                title: `작품 ${prev.length + 1}`,
                type: 'painting',
                sizeTier: '30',
                width: 90,
                height: 72,
                depth: 3,
                quantity: 1,
                declaredValue: 1000,
            },
        ]);
    };

    const handleRemoveArtwork = (id: string) => {
        if (artworks.length <= 1) return;
        const target = artworks.find((a) => a.id === id);
        if (target?.photos && target.photos.length > 0) {
            Promise.allSettled(target.photos.map((url) => deleteStorageFileByUrl(url)));
        }
        setArtworks((prev) => prev.filter((a) => a.id !== id));
    };

    const handleUpdateArtwork = <K extends keyof ArtworkItem>(id: string, field: K, value: ArtworkItem[K]) => {
        setArtworks((prev) => prev.map((a) => (a.id === id ? { ...a, [field]: value } : a)));
    };

    const handleAddDeclaredValue = (id: string, deltaManwon: number) => {
        setArtworks((prev) =>
            prev.map((a) => {
                if (a.id !== id) return a;
                const current = Number(a.declaredValue) || 0;
                const next = deltaManwon === 0 ? 0 : Math.max(0, current + deltaManwon);
                return { ...a, declaredValue: next };
            })
        );
    };

    const quote = useMemo(
        () =>
            calculateLogisticsQuote(
                {
                    tripType,
                    serviceScope,
                    artworks,
                    originRegion,
                    destRegion,
                    originElevator,
                    destElevator,
                    ladderTruck,
                    packaging,
                    installation: serviceScope === 'transport_only' ? 'none' : installation,
                    insuranceEnabled,
                },
                activeConfig
            ),
        [
            tripType,
            serviceScope,
            artworks,
            originRegion,
            destRegion,
            originElevator,
            destElevator,
            ladderTruck,
            packaging,
            installation,
            insuranceEnabled,
            activeConfig,
        ]
    );

    return (
        <section id="calculator" className="pt-20 pb-32 lg:py-32 bg-[#F4F1EE] border-t border-[#121212]/10">
            <div className="max-w-7xl mx-auto px-6 lg:px-12">
                <div className="text-center max-w-3xl mx-auto mb-16">
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.25em] block mb-3">
                        Real-time Estimation
                    </span>
                    <h1 className="text-3xl sm:text-4xl lg:text-5xl font-serif font-bold text-[#121212] tracking-tight">
                        실시간 아트 물류 자동 견적 계산기
                    </h1>
                    <p className="text-sm sm:text-base text-gray-700 mt-4 leading-relaxed font-medium">
                        작품 유형별 세부 실측 치수와 이동 환경을 선택하시면 즉시 투입 차량, 전문 인력 및 항목별 예상 견적을 확인할 수 있습니다.
                    </p>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
                    {/* Left: Input Form */}
                    <div className="lg:col-span-7 space-y-12">
                        {/* 1. 의뢰 구분 · 서비스 범위(운송단독 vs DP) · 운송 유형 */}
                        <div className="bg-white p-8 rounded-3xl border border-[#121212]/10 shadow-sm space-y-6">
                            <div className="flex items-center justify-between">
                                <h3 className="text-lg font-bold text-[#121212] flex items-center gap-2">
                                    <span className="w-6 h-6 rounded-full bg-[#121212] text-white text-xs font-bold flex items-center justify-center">1</span>
                                    서비스 범위 (운송 단독 vs 설치 DP) 및 운송 유형
                                </h3>
                                <span className="text-xs text-gray-600 font-medium">단가표는 관리자 실시간 연동</span>
                            </div>

                            {/* 의뢰 구분 */}
                            <div className="space-y-2">
                                <span className="text-xs font-bold text-gray-700 block">의뢰 고객 구분</span>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                    {(Object.entries(CUSTOMER_SEGMENT_LABELS) as [CustomerSegment, string][]).map(([k, label]) => (
                                        <button
                                            key={k}
                                            type="button"
                                            onClick={() => setCustomerSegment(k)}
                                            className={`px-3 py-2 rounded-xl border text-xs font-bold transition-all ${
                                                customerSegment === k
                                                    ? 'bg-[#121212] text-white border-[#121212]'
                                                    : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-gray-400'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* 운송 단독 vs 전시장 설치(DP) 명확 분리 */}
                            <div className="space-y-2">
                                <span className="text-xs font-bold text-gray-700 block">
                                    작업 범위 선택 (현장 인력 기준 분리)
                                </span>
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => handleScopeChange('transport_only')}
                                        className={`p-4 rounded-2xl border text-left transition-all ${
                                            serviceScope === 'transport_only'
                                                ? 'border-[#121212] bg-[#121212] text-white shadow-md'
                                                : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                                        }`}
                                    >
                                        <span className="text-xs font-bold uppercase tracking-wider block opacity-70">
                                            Transport Only · 2인 기준
                                        </span>
                                        <p className="text-base font-bold mt-1">운송 단독 (지정 장소 하차)</p>
                                        <p className={`text-xs mt-1 ${serviceScope === 'transport_only' ? 'text-gray-300' : 'text-gray-600'}`}>
                                            전시장 벽면 설치(DP) 미포함 · 합리적 운송 전용
                                        </p>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => handleScopeChange('transport_and_dp')}
                                        className={`p-4 rounded-2xl border text-left transition-all ${
                                            serviceScope === 'transport_and_dp'
                                                ? 'border-[#C5A059] bg-[#121212] text-white shadow-md ring-2 ring-[#C5A059]/30'
                                                : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                                        }`}
                                    >
                                        <div className="flex items-start justify-between gap-2">
                                            <span className="text-xs font-bold uppercase tracking-wider opacity-70 min-w-0">
                                                Transport + Display (DP)
                                            </span>
                                            <span className="px-2 py-0.5 bg-[#C5A059] text-[#121212] text-[11px] font-black rounded-full shrink-0 whitespace-nowrap">
                                                {dpMinHandlers}인 1조 필수
                                            </span>
                                        </div>
                                        <p className="text-base font-bold mt-1">전시 운송 + 벽면 설치 (DP)</p>
                                        <p className={`text-xs mt-1 ${serviceScope === 'transport_and_dp' ? 'text-[#C5A059]' : 'text-gray-600'}`}>
                                            2인 고정 + 1인 수평·큐레이션 레이저 시공
                                        </p>
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
                                <button
                                    type="button"
                                    onClick={() => setTripType('one_way')}
                                    className={`p-4 rounded-2xl border text-left transition-all ${
                                        tripType === 'one_way'
                                            ? 'border-[#121212] bg-[#121212] text-white shadow-md'
                                            : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                                    }`}
                                >
                                    <span className="text-xs font-bold uppercase tracking-wider block opacity-70">One-way</span>
                                    <p className="text-base font-bold mt-1">편도 (반입)</p>
                                    <p className={`text-xs mt-1 ${tripType === 'one_way' ? 'text-gray-300' : 'text-gray-600'}`}>전시장 또는 보관소 입고</p>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setTripType('round_trip')}
                                    className={`p-4 rounded-2xl border text-left transition-all relative ${
                                        tripType === 'round_trip'
                                            ? 'border-[#C5A059] bg-[#121212] text-white shadow-md ring-2 ring-[#C5A059]/30'
                                            : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                                    }`}
                                >
                                    <span className="absolute top-2 right-2 px-2 py-0.5 bg-[#C5A059] text-[#121212] text-xs font-bold rounded-full">
                                        {roundTripPct}% 할인
                                    </span>
                                    <span className="text-xs font-bold uppercase tracking-wider block opacity-70">Round-trip</span>
                                    <p className="text-base font-bold mt-1">왕복 (반입 + 철수)</p>
                                    <p className={`text-xs mt-1 ${tripType === 'round_trip' ? 'text-[#C5A059]' : 'text-gray-600'}`}>전시 종료 후 원상복구 일괄</p>
                                </button>

                                <button
                                    type="button"
                                    onClick={() => setTripType('consolidation')}
                                    className={`p-4 rounded-2xl border text-left transition-all relative ${
                                        tripType === 'consolidation'
                                            ? 'border-[#121212] bg-[#121212] text-white shadow-md'
                                            : 'border-gray-200 bg-white text-gray-800 hover:border-gray-300'
                                    }`}
                                >
                                    <span className="absolute top-2 right-2 px-2 py-0.5 bg-gray-200 text-gray-800 text-xs font-bold rounded-full">
                                        경제적
                                    </span>
                                    <span className="text-xs font-bold uppercase tracking-wider block opacity-70">Consolidation</span>
                                    <p className="text-base font-bold mt-1">지방 정기 혼적</p>
                                    <p className={`text-xs mt-1 ${tripType === 'consolidation' ? 'text-gray-300' : 'text-gray-600'}`}>작품 1점 소량부터 · 타 권역 월 2회</p>
                                </button>
                            </div>
                        </div>

                        {/* 2. 작품 규격 및 수량 입력 */}
                        <div className="bg-white p-8 rounded-3xl border border-[#121212]/10 shadow-sm space-y-6">
                            <div className="flex items-center justify-between">
                                <h3 className="text-lg font-bold text-[#121212] flex items-center gap-2">
                                    <span className="w-6 h-6 rounded-full bg-[#121212] text-white text-xs font-bold flex items-center justify-center">2</span>
                                    작품 규격 및 수량 입력
                                </h3>
                                <button
                                    type="button"
                                    onClick={handleAddArtwork}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-[#F4F1EE] hover:bg-[#eae5df] text-[#121212] text-xs font-bold rounded-full transition-colors"
                                >
                                    <Plus className="w-3.5 h-3.5 text-[#C5A059]" />
                                    작품 추가하기
                                </button>
                            </div>

                            <div className="space-y-6">
                                <AnimatePresence initial={false}>
                                    {artworks.map((art, index) => (
                                        <ArtworkItemCard
                                            key={art.id}
                                            art={art}
                                            index={index}
                                            canRemove={artworks.length > 1}
                                            onRemove={handleRemoveArtwork}
                                            onUpdate={handleUpdateArtwork}
                                            onAddDeclaredValue={handleAddDeclaredValue}
                                        />
                                    ))}
                                </AnimatePresence>
                            </div>

                            <button
                                type="button"
                                onClick={handleAddArtwork}
                                className="w-full py-4 border-2 border-dashed border-[#C5A059]/40 hover:border-[#C5A059] bg-[#F4F1EE]/50 hover:bg-[#F4F1EE] text-[#121212] font-bold text-sm rounded-2xl transition-all duration-300 flex items-center justify-center gap-2.5 group shadow-sm hover:shadow-md"
                            >
                                <div className="w-6 h-6 rounded-full bg-[#121212] text-white flex items-center justify-center group-hover:bg-[#C5A059] group-hover:text-[#121212] transition-colors">
                                    <Plus className="w-4 h-4" />
                                </div>
                                <span>새 작품 추가하기</span>
                            </button>

                            <div className="flex items-center justify-between text-xs text-gray-700 bg-gray-50 px-4 py-3 rounded-xl border border-gray-100">
                                <span>총 등록 수량: <strong className="text-black font-bold">{quote.totalPieces}점</strong></span>
                                <span>총 작품 평가액: <strong className="text-black font-bold">₩ {(quote.totalValueKRW / 10000).toLocaleString()}만 원 ({formatKoreanCurrency(quote.totalValueKRW / 10000)})</strong></span>
                            </div>
                        </div>

                        {/* 3. 반출입 환경 선택 */}
                        <div className="bg-white p-8 rounded-3xl border border-[#121212]/10 shadow-sm space-y-6">
                            <h3 className="text-lg font-bold text-[#121212] flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-[#121212] text-white text-xs font-bold flex items-center justify-center">3</span>
                                반출입 환경 (출발지 / 도착지)
                            </h3>

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div className="space-y-3 p-5 rounded-2xl bg-[#F4F1EE]/40 border border-gray-200">
                                    <h4 className="text-sm font-bold text-[#121212] flex items-center gap-2">
                                        <Building className="w-4 h-4 text-[#C5A059]" />
                                        출발지 (작품 보관/출고처)
                                    </h4>
                                    <div>
                                        <label htmlFor="logistics-origin-region" className="text-xs text-gray-700 font-bold block mb-1">권역</label>
                                        <select
                                            id="logistics-origin-region"
                                            value={originRegion}
                                            onChange={(e) => setOriginRegion(e.target.value as Region)}
                                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                        >
                                            {Object.entries(REGION_LABELS).map(([key, label]) => (
                                                <option key={key} value={key}>{label}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="logistics-origin-ev" className="text-xs text-gray-700 font-bold block mb-1">엘리베이터 상태</label>
                                        <select
                                            id="logistics-origin-ev"
                                            value={originElevator}
                                            onChange={(e) => setOriginElevator(e.target.value as ElevatorType)}
                                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                        >
                                            <option value="cargo">화물 전용 EV (1층 지상 포함)</option>
                                            <option value="passenger">승객용 EV (작품 반입 가능)</option>
                                            <option value="stairs">계단 이동 (2층 이상 손운반)</option>
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-3 p-5 rounded-2xl bg-[#F4F1EE]/40 border border-gray-200">
                                    <h4 className="text-sm font-bold text-[#121212] flex items-center gap-2">
                                        <Building className="w-4 h-4 text-[#C5A059]" />
                                        도착지 (전시장/반입처)
                                    </h4>
                                    <div>
                                        <label htmlFor="logistics-dest-region" className="text-xs text-gray-700 font-bold block mb-1">권역</label>
                                        <select
                                            id="logistics-dest-region"
                                            value={destRegion}
                                            onChange={(e) => setDestRegion(e.target.value as Region)}
                                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                        >
                                            {Object.entries(REGION_LABELS).map(([key, label]) => (
                                                <option key={key} value={key}>{label}</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="logistics-dest-ev" className="text-xs text-gray-700 font-bold block mb-1">엘리베이터 상태</label>
                                        <select
                                            id="logistics-dest-ev"
                                            value={destElevator}
                                            onChange={(e) => setDestElevator(e.target.value as ElevatorType)}
                                            className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                        >
                                            <option value="cargo">화물 전용 EV (1층 지상 포함)</option>
                                            <option value="passenger">승객용 EV (작품 반입 가능)</option>
                                            <option value="stairs">계단 이동 (2층 이상 손운반)</option>
                                        </select>
                                    </div>
                                </div>
                            </div>

                            <label className="flex items-center gap-3 p-4 rounded-2xl border border-gray-200 bg-gray-50/70 hover:bg-gray-100/70 cursor-pointer transition-colors">
                                <input
                                    type="checkbox"
                                    checked={ladderTruck}
                                    onChange={(e) => setLadderTruck(e.target.checked)}
                                    className="w-4 h-4 text-[#C5A059] rounded border-gray-300 focus:ring-[#C5A059]"
                                />
                                <div className="text-xs sm:text-sm">
                                    <span className="font-bold text-[#121212]">사다리차/스카이 장비 지원 필요 (+{activeConfig.ladderTruckFee.toLocaleString()}원)</span>
                                    <p className="text-xs text-gray-600">엘리베이터가 협소하여 3층 이상 창문 반입이 필요한 경우 선택해 주세요.</p>
                                </div>
                            </label>
                        </div>

                        {/* 4. 부가 옵션 선택 */}
                        <div className="bg-white p-8 rounded-3xl border border-[#121212]/10 shadow-sm space-y-6">
                            <h3 className="text-lg font-bold text-[#121212] flex items-center gap-2">
                                <span className="w-6 h-6 rounded-full bg-[#121212] text-white text-xs font-bold flex items-center justify-center">4</span>
                                전문 보존 및 설치 부가 옵션
                            </h3>

                            <div className="space-y-2">
                                <p className="text-xs font-bold text-gray-700">박물관급 특수 포장</p>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {[
                                        { id: 'standard' as const, title: '기본 완충 포장', sub: '에어캡 및 코너보호 (기본 제공)' },
                                        { id: 'museum' as const, title: '중성지 3중 특수 포장', sub: `타이벡 중성지 + 대전방지 (점당 +${(activeConfig.packagingMuseumPerPiece / 10000).toLocaleString()}만)`, accent: true },
                                        { id: 'crate' as const, title: '맞춤 목재 크레이트', sub: `목재 Crate 수제작 (점당 +${(activeConfig.packagingCratePerPiece / 10000).toLocaleString()}만)` },
                                    ].map((opt) => (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => setPackaging(opt.id)}
                                            className={`p-3.5 rounded-2xl border text-left text-xs sm:text-sm transition-all ${
                                                packaging === opt.id
                                                    ? opt.accent
                                                        ? 'border-[#C5A059] bg-[#121212] text-white ring-1 ring-[#C5A059]'
                                                        : 'border-[#121212] bg-[#121212] text-white'
                                                    : 'border-gray-200 bg-white text-gray-800'
                                            }`}
                                        >
                                            <p className="font-bold">{opt.title}</p>
                                            <p className={`text-xs mt-1 ${packaging === opt.id ? (opt.accent ? 'text-[#C5A059]' : 'text-gray-300') : 'text-gray-600'}`}>
                                                {opt.sub}
                                            </p>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="space-y-2">
                                <p className="text-xs font-bold text-gray-700">
                                    전시장 벽면 설치 (DP){' '}
                                    {serviceScope === 'transport_only' && (
                                        <span className="text-gray-500 font-normal">
                                            — 상단에서 &apos;전시 운송 + 설치(DP)&apos; 선택 시 활성화
                                        </span>
                                    )}
                                </p>
                                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                                    {[
                                        { id: 'none' as const, title: '단순 하차 및 인계', sub: '전시장 내부 안전 안착' },
                                        { id: 'basic' as const, title: '기본 와이어 시공', sub: `레일/와이어 수평 설치 (점당 +${(activeConfig.installBasicPerPiece / 10000).toLocaleString()}만)` },
                                        { id: 'laser' as const, title: '레이저 정밀 시공', sub: `레이저 레벨 큐레이션 (점당 +${(activeConfig.installLaserPerPiece / 10000).toLocaleString()}만)`, accent: true },
                                    ].map((opt) => (
                                        <button
                                            key={opt.id}
                                            type="button"
                                            onClick={() => {
                                                setInstallation(opt.id);
                                                setServiceScope(opt.id === 'none' ? 'transport_only' : 'transport_and_dp');
                                            }}
                                            className={`p-3.5 rounded-2xl border text-left text-xs sm:text-sm transition-all ${
                                                installation === opt.id
                                                    ? opt.accent
                                                        ? 'border-[#C5A059] bg-[#121212] text-white ring-1 ring-[#C5A059]'
                                                        : 'border-[#121212] bg-[#121212] text-white'
                                                    : 'border-gray-200 bg-white text-gray-800'
                                            }`}
                                        >
                                            <p className="font-bold">{opt.title}</p>
                                            <p className={`text-xs mt-1 ${installation === opt.id ? (opt.accent ? 'text-[#C5A059]' : 'text-gray-300') : 'text-gray-600'}`}>
                                                {opt.sub}
                                            </p>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <label className="flex items-center justify-between p-4 rounded-2xl border border-gray-200 bg-gray-50/70 hover:bg-gray-100/70 cursor-pointer transition-colors">
                                <div className="flex items-center gap-3">
                                    <input
                                        type="checkbox"
                                        checked={insuranceEnabled}
                                        onChange={(e) => setInsuranceEnabled(e.target.checked)}
                                        className="w-4 h-4 text-[#C5A059] rounded border-gray-300 focus:ring-[#C5A059]"
                                    />
                                    <div className="text-xs sm:text-sm">
                                        <span className="font-bold text-[#121212]">미술품 특약 동산물류 종합보험 가입 (평가액의 {insurancePct}%)</span>
                                        <p className="text-xs text-gray-600">상차부터 전시장 설치 완료 시까지 전 구간 최대 10억 보장 특약</p>
                                    </div>
                                </div>
                                <span className="text-xs font-bold text-[#C5A059] whitespace-nowrap pl-2">
                                    +₩ {quote.insuranceCost.toLocaleString()}
                                </span>
                            </label>
                        </div>
                    </div>

                    {/* Right: Sticky Summary Quote Card */}
                    <div className="lg:col-span-5 lg:sticky lg:top-28 space-y-6">
                        <div className="bg-[#121212] text-white rounded-3xl p-8 border border-white/10 shadow-2xl space-y-6">
                            <div className="flex items-center justify-between border-b border-white/10 pb-6">
                                <div>
                                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.2em] block mb-1">
                                        Estimated Quotation
                                    </span>
                                    <h3 className="text-2xl font-serif font-bold text-white">실시간 예상 견적서</h3>
                                </div>
                                <div className="px-3 py-1 bg-white/10 rounded-full text-xs font-bold text-gray-300">
                                    실시간 산출
                                </div>
                            </div>

                            {quote.hasInstallation && (
                                <div className="flex items-start gap-2.5 p-3.5 bg-amber-500/15 border border-amber-500/30 rounded-2xl text-amber-300 text-xs font-bold">
                                    <AlertCircle className="w-4 h-4 shrink-0 text-[#C5A059] mt-0.5" />
                                    <div>
                                        <span className="text-white font-bold block">현장 실측 상담 필요 품목 포함</span>
                                        <p className="text-xs text-gray-300 font-normal mt-0.5">
                                            대형·설치 작품이 포함되어 전문 테크니션 팀의 공간 실측 후 최종 견적이 안내됩니다.
                                        </p>
                                    </div>
                                </div>
                            )}

                            <div className="grid grid-cols-2 gap-4 bg-white/5 p-4 rounded-2xl border border-white/10">
                                <div>
                                    <span className="text-xs text-gray-300 block mb-1 flex items-center gap-1.5">
                                        <Truck className="w-3.5 h-3.5 text-[#C5A059]" />
                                        배정 권장 차량
                                    </span>
                                    <p className="text-sm font-bold text-white">{quote.recommendedTruck}</p>
                                    {quote.maxCustomDimension >= 160 && (
                                        <span className="text-xs text-[#C5A059] font-medium block mt-0.5">
                                            (최장변 {quote.maxCustomDimension}cm 감안 배정)
                                        </span>
                                    )}
                                </div>
                                <div>
                                    <span className="text-xs text-gray-300 block mb-1 flex items-center gap-1.5">
                                        <Users className="w-3.5 h-3.5 text-[#C5A059]" />
                                        투입 핸들러 인원
                                    </span>
                                    <p className="text-sm font-bold text-white">전문 핸들러 {quote.handlersCount}인 1조</p>
                                    <span className="text-xs text-gray-300 font-medium block mt-0.5">
                                        {quote.handlersCount >= 3 ? '(안전 양중 집중팀)' : '(표준 투입)'}
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-3 text-xs sm:text-sm">
                                <div className="flex justify-between items-center text-gray-300">
                                    <span>미술품 전용 탑차 운임 ({tripType === 'round_trip' ? `왕복 ${roundTripPct}% DC` : quote.consolidationApplied ? `지방 혼적 ${consolidationPct}% DC` : tripType === 'consolidation' ? '동일권역 단독 편도' : '편도'})</span>
                                    <span className="font-bold text-white">₩ {quote.baseVehicleCost.toLocaleString()}</span>
                                </div>
                                <div className="flex justify-between items-center text-gray-300">
                                    <span>전문 아트 핸들러 인건비 ({quote.handlersCount}인{quote.hasStairs ? ' / 계단할증 포함' : ''})</span>
                                    <span className="font-bold text-white">₩ {quote.laborCost.toLocaleString()}</span>
                                </div>
                                {quote.packagingCost > 0 && (
                                    <div className="flex justify-between items-center text-gray-300">
                                        <span>
                                            {packaging === 'museum'
                                                ? '특수 포장비 (중성지 3중)'
                                                : packaging === 'crate'
                                                ? '특수 포장비 (목재 크레이트)'
                                                : '포장 보강비 (유리·아크릴 완충)'}
                                        </span>
                                        <span className="font-bold text-white">₩ {quote.packagingCost.toLocaleString()}</span>
                                    </div>
                                )}
                                {quote.installCost > 0 && (
                                    <div className="flex justify-between items-center text-gray-300">
                                        <span>벽면 설치비 ({installation === 'laser' ? '레이저 수평' : '기본 와이어'})</span>
                                        <span className="font-bold text-white">₩ {quote.installCost.toLocaleString()}</span>
                                    </div>
                                )}
                                {quote.ladderCost > 0 && (
                                    <div className="flex justify-between items-center text-gray-300">
                                        <span>특수 장비비 (사다리차)</span>
                                        <span className="font-bold text-white">₩ {quote.ladderCost.toLocaleString()}</span>
                                    </div>
                                )}
                                {quote.insuranceCost > 0 && (
                                    <div className="flex justify-between items-center text-gray-300">
                                        <span>미술품 적하보험료 (평가액 대비 {insurancePct}%)</span>
                                        <span className="font-bold text-white">₩ {quote.insuranceCost.toLocaleString()}</span>
                                    </div>
                                )}

                                <div className="pt-4 border-t border-white/10 space-y-2">
                                    <div className="flex justify-between items-center text-xs text-gray-300">
                                        <span>공급가액 (VAT 별도)</span>
                                        <span className="font-mono">₩ {quote.subtotal.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-center text-xs text-gray-300">
                                        <span>부가가치세 (10%)</span>
                                        <span className="font-mono">₩ {quote.vat.toLocaleString()}</span>
                                    </div>
                                    <div className="flex justify-between items-end pt-2">
                                        <div>
                                            <span className="text-xs font-bold text-[#C5A059] uppercase tracking-wider block">총 예상 견적 금액</span>
                                            <span className="text-xs text-gray-300 font-medium">VAT 포함</span>
                                        </div>
                                        <div className="text-right">
                                            <span className="text-2xl sm:text-3xl font-black text-[#C5A059] font-mono tracking-tight">
                                                ₩ {quote.totalWithVat.toLocaleString()}
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-3 pt-2">
                                <button
                                    type="button"
                                    onClick={() => {
                                        setQuoteModalInitialTab('form');
                                        setIsQuoteModalOpen(true);
                                    }}
                                    className="w-full py-4 bg-[#C5A059] hover:bg-[#b08e4c] text-[#121212] font-bold text-sm rounded-full transition-all flex items-center justify-center gap-2 shadow-lg shadow-[#C5A059]/20"
                                >
                                    <FileSpreadsheet className="w-4 h-4" />
                                    예상 견적 접수 / 상담 신청
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setQuoteModalInitialTab('print');
                                        setIsQuoteModalOpen(true);
                                    }}
                                    className="w-full py-3.5 bg-white/10 hover:bg-white/15 text-white font-bold text-xs sm:text-sm rounded-full transition-all flex items-center justify-center gap-2"
                                >
                                    <Printer className="w-4 h-4" />
                                    예상 견적서 인쇄 / PDF 저장
                                </button>
                            </div>

                            <p className="text-xs text-gray-300 leading-relaxed text-center">
                                * 국공립 미술관, 지자체, 갤러리 감사용 비교견적서 및 전자세금계산서 일괄 지원됩니다. 현장 사정에 따라 미세 변동될 수 있습니다.
                            </p>
                        </div>
                    </div>
                </div>
            </div>

            {/* 모바일 하단 고정 실시간 예상 견적 요약 바 */}
            <div className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#121212]/95 backdrop-blur-md text-white border-t border-white/10 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] shadow-2xl">
                <div className="flex items-center justify-between gap-3">
                    <div>
                        <span className="text-[11px] font-bold text-gray-300 block">예상 견적 (VAT 포함)</span>
                        <span className="text-lg font-black font-mono text-[#C5A059]">
                            ₩ {quote.totalWithVat.toLocaleString()}
                        </span>
                    </div>
                    <button
                        type="button"
                        onClick={() => {
                            setQuoteModalInitialTab('form');
                            setIsQuoteModalOpen(true);
                        }}
                        className="px-5 py-2.5 rounded-full bg-[#C5A059] text-[#121212] text-xs font-black shrink-0 shadow-lg"
                    >
                        예상 견적 접수
                    </button>
                </div>
            </div>

            <LogisticsQuoteModal
                isOpen={isQuoteModalOpen}
                initialTab={quoteModalInitialTab}
                onClose={() => setIsQuoteModalOpen(false)}
                consultPhone={consultPhone}
                quoteData={{
                    customerSegment,
                    serviceScope,
                    servicePackage: derivedPackage,
                    tripType,
                    originRegionCode: originRegion,
                    destRegionCode: destRegion,
                    originRegion: REGION_LABELS[originRegion],
                    destRegion: REGION_LABELS[destRegion],
                    originElevator,
                    destElevator,
                    ladderTruck,
                    artworks,
                    packaging,
                    installation: serviceScope === 'transport_only' ? 'none' : installation,
                    insuranceEnabled,
                    ...quote,
                }}
            />
        </section>
    );
}
