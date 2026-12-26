'use client';

import React, { useEffect, useState } from 'react';
import { PhoneCall, Plus, RotateCcw, Save, Sliders, Trash2, Truck, Wallet } from 'lucide-react';
import {
    DEFAULT_LOGISTICS_CONFIG,
    DEFAULT_LOGISTICS_CONSULT_PHONE,
    LogisticsPricingConfig,
    PartnerVehicleItem,
    REGION_LABELS,
    Region,
} from '@/lib/logistics-pricing';
import {
    getLogisticsPricingConfig,
    updateLogisticsPricingConfig,
} from '@/app/actions/logistics';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import CurrencyInput from '@/components/common/CurrencyInput';

interface NumberFieldProps {
    id: string;
    label: string;
    value: number;
    unit: string;
    step?: number;
    onChange: (val: number) => void;
    hint?: string;
}

function NumberField({ id, label, value, unit, step = 1000, onChange, hint }: NumberFieldProps) {
    const isCurrency = unit === '원';
    return (
        <div>
            <label htmlFor={id} className="text-xs font-bold text-gray-700 block mb-1">
                {label}
            </label>
            <div className="relative">
                {isCurrency ? (
                    <CurrencyInput
                        id={id}
                        value={value}
                        onChange={onChange}
                        className="w-full px-3.5 py-2.5 pr-12 rounded-xl border border-gray-200 bg-white text-sm font-mono font-bold text-black focus:outline-none focus:ring-1 focus:ring-black"
                    />
                ) : (
                    <input
                        id={id}
                        type="number"
                        min={0}
                        step={step}
                        value={value}
                        onChange={(e) => onChange(Number(e.target.value) || 0)}
                        className="w-full px-3.5 py-2.5 pr-12 rounded-xl border border-gray-200 bg-white text-sm font-mono font-bold text-black focus:outline-none focus:ring-1 focus:ring-black"
                    />
                )}
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">
                    {unit}
                </span>
            </div>
            {hint && <p className="text-[11px] text-gray-500 mt-1">{hint}</p>}
        </div>
    );
}

interface AdminLogisticsConfigTabProps {
    onSaved?: (config: LogisticsPricingConfig, partnerVehicles: PartnerVehicleItem[], consultPhone?: string) => void;
}

export default function AdminLogisticsConfigTab({ onSaved }: AdminLogisticsConfigTabProps) {
    const toast = useToast();
    const confirm = useConfirm();
    const [config, setConfig] = useState<LogisticsPricingConfig>({ ...DEFAULT_LOGISTICS_CONFIG });
    const [consultPhone, setConsultPhone] = useState<string>('');
    const [effectiveConsultPhone, setEffectiveConsultPhone] = useState<string>(DEFAULT_LOGISTICS_CONSULT_PHONE);
    const [partnerVehicles, setPartnerVehicles] = useState<PartnerVehicleItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        getLogisticsPricingConfig().then((res) => {
            if (!active) return;
            if (res.success && res.config) {
                setConfig(res.config);
                setPartnerVehicles(res.partnerVehicles || []);
                setConsultPhone(res.rawConsultPhone ?? res.consultPhone ?? '');
                setEffectiveConsultPhone(res.consultPhone || DEFAULT_LOGISTICS_CONSULT_PHONE);
            }
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, []);

    const updateField = <K extends keyof LogisticsPricingConfig>(key: K, val: number) => {
        setConfig((prev) => ({ ...prev, [key]: val }));
    };

    const handleAddPartnerVehicle = () => {
        setPartnerVehicles((prev) => [
            ...prev,
            {
                id: `pv-${Date.now()}`,
                region: 'capital',
                companyName: '',
                driverName: '',
                phone: '',
                vehicleSpec: '2.5톤 무진동 탑차',
                isAirRide: true,
                baseRateNote: '',
                memo: '',
            },
        ]);
    };

    const handleUpdatePartnerVehicle = <K extends keyof PartnerVehicleItem>(
        id: string,
        field: K,
        value: PartnerVehicleItem[K]
    ) => {
        setPartnerVehicles((prev) => prev.map((pv) => (pv.id === id ? { ...pv, [field]: value } : pv)));
    };

    const handleResetDefaults = async () => {
        const ok = await confirm({
            title: '기본 단가표 복원',
            message: '모든 물류 단가·고정비 설정을 시스템 기본값으로 되돌리시겠습니까? (협력 용차 목록은 유지되며, 저장 버튼을 눌러야 DB에 반영됩니다)',
            confirmText: '기본값 불러오기',
        });
        if (!ok) return;
        setConfig({ ...DEFAULT_LOGISTICS_CONFIG });
        toast.info('기본 단가표 값을 불러왔습니다. 저장 버튼을 눌러 DB에 반영해 주세요.');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        const incompleteCount = partnerVehicles.filter(
            (pv) => !(pv.companyName.trim() && pv.driverName.trim() && pv.phone.trim() && pv.vehicleSpec.trim())
        ).length;
        if (incompleteCount > 0) {
            toast.error(`협력 용차 항목 중 필수 정보(업체명·기사명·연락처·차량규격)가 비어있는 ${incompleteCount}건을 입력하거나 삭제해 주세요.`);
            return;
        }
        setSaving(true);
        const res = await updateLogisticsPricingConfig({ ...config, consultPhone, partnerVehicles });
        setSaving(false);
        if (res.success) {
            const validPartners = partnerVehicles.filter(
                (pv) => pv.companyName.trim() && pv.driverName.trim() && pv.phone.trim() && pv.vehicleSpec.trim()
            );
            setPartnerVehicles(validPartners);
            const refreshed = await getLogisticsPricingConfig();
            let nextPhone = effectiveConsultPhone;
            if (refreshed.success) {
                setConsultPhone(refreshed.rawConsultPhone ?? '');
                nextPhone = refreshed.consultPhone || DEFAULT_LOGISTICS_CONSULT_PHONE;
                setEffectiveConsultPhone(nextPhone);
            }
            onSaved?.(config, validPartners, nextPhone);
            toast.success('상담 전화번호·단가표·고정비·협력 용차 풀이 DB에 저장되었습니다.');
        } else {
            toast.error(res.error || '단가표 저장에 실패했습니다.');
        }
    };

    const monthlyFixedTotal =
        (config.monthlyInsuranceFee || 0) +
        (config.monthlyMaintenanceReserve || 0) +
        (config.monthlyItMarketingFee || 0) +
        (config.monthlyAdminReserve || 0);

    if (loading) {
        return (
            <div className="bg-white p-12 rounded-3xl border border-gray-100 text-center text-sm text-gray-500">
                단가표 설정을 불러오는 중...
            </div>
        );
    }

    return (
        <form onSubmit={handleSubmit} className="space-y-8">
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h3 className="text-base font-black text-black flex items-center gap-2">
                        <Sliders className="w-5 h-5 text-[#C5A059]" />
                        아트물류 자동 견적 단가표 설정
                    </h3>
                    <p className="text-xs text-gray-600 mt-1">
                        여기서 수정한 단가는 MongoDB(`LogisticsConfig`)에 저장되며 공개 `/logistics` 견적 계산기와 서버 검증 계산에 즉시 반영됩니다.
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={handleResetDefaults}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors"
                    >
                        <RotateCcw className="w-3.5 h-3.5" />
                        기본값 복원
                    </button>
                    <button
                        type="submit"
                        disabled={saving}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors disabled:opacity-50"
                    >
                        <Save className="w-4 h-4" />
                        {saving ? '저장 중...' : '단가표 DB 저장'}
                    </button>
                </div>
            </div>

            {/* 0. 아트물류 전담 상담 전화번호 설정 */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-[#C5A059]/30 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                    <h4 className="text-sm font-black text-black flex items-center gap-2">
                        <PhoneCall className="w-4 h-4 text-[#C5A059]" />
                        아트물류 전담 상담 연결 전화번호
                    </h4>
                    <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#F4F1EE] text-xs font-mono font-bold text-[#121212]">
                        현재 공개 적용 번호: <span className="text-[#9e7c38]">{effectiveConsultPhone}</span>
                    </span>
                </div>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 items-start">
                    <div>
                        <label htmlFor="cfg-consult-phone" className="text-xs font-bold text-gray-700 block mb-1">
                            물류 전담 직통번호 / 담당자 연락처
                        </label>
                        <input
                            id="cfg-consult-phone"
                            type="tel"
                            value={consultPhone}
                            onChange={(e) => setConsultPhone(e.target.value)}
                            placeholder="예: 062-224-0801 또는 010-1234-5678"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-white text-sm font-mono font-bold text-black focus:outline-none focus:ring-1 focus:ring-black"
                        />
                        <p className="text-[11px] text-gray-500 mt-1.5">
                            저장 즉시 공개 `/logistics` 페이지의 <strong>[유선 즉시 상담]</strong>과 하단 <strong>[전담 센터 연결]</strong> 버튼에 반영됩니다.
                        </p>
                    </div>
                    <div className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 text-xs text-gray-700 leading-relaxed">
                        <p className="font-bold text-black mb-1">※ 양방향 동기화 및 자동 폴백 안내</p>
                        이 항목은 <strong>[플랫폼 설정 → 고객센터 설정]</strong>의 아트물류 전담 상담 전화번호와 양방향 자동 동기화됩니다. 입력란을 비워두고 저장하면 회사 전체 고객센터 대표번호로 자동 연결됩니다.
                    </div>
                </div>
            </div>

            {/* 1. 동일 권역 기본 차량 운임 */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <h4 className="text-sm font-black text-black border-b border-gray-100 pb-3">
                    1. 동일 권역 내 기본 차량 운임 (편도 기준)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <NumberField
                        id="cfg-local-1t"
                        label="일반 권역 1톤 하이탑"
                        value={config.local1Ton}
                        unit="원"
                        onChange={(v) => updateField('local1Ton', v)}
                    />
                    <NumberField
                        id="cfg-local-25t"
                        label="일반 권역 2.5톤 무진동"
                        value={config.local2_5Ton}
                        unit="원"
                        onChange={(v) => updateField('local2_5Ton', v)}
                    />
                    <NumberField
                        id="cfg-local-gj-1t"
                        label="강원·도서산간 1톤"
                        value={config.localGangwonJeju1Ton}
                        unit="원"
                        onChange={(v) => updateField('localGangwonJeju1Ton', v)}
                    />
                    <NumberField
                        id="cfg-local-gj-25t"
                        label="강원·도서산간 2.5톤"
                        value={config.localGangwonJeju2_5Ton}
                        unit="원"
                        onChange={(v) => updateField('localGangwonJeju2_5Ton', v)}
                    />
                </div>
            </div>

            {/* 2. 타 권역(장거리) 기본 차량 운임 */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <h4 className="text-sm font-black text-black border-b border-gray-100 pb-3">
                    2. 타 권역 장거리 기본 차량 운임 (편도 기준)
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <NumberField
                        id="cfg-inter-near-1t"
                        label="인접 권역 1톤"
                        value={config.interNear1Ton}
                        unit="원"
                        onChange={(v) => updateField('interNear1Ton', v)}
                        hint="예: 수도권 ↔ 충청"
                    />
                    <NumberField
                        id="cfg-inter-near-25t"
                        label="인접 권역 2.5톤"
                        value={config.interNear2_5Ton}
                        unit="원"
                        onChange={(v) => updateField('interNear2_5Ton', v)}
                        hint="예: 수도권 ↔ 충청"
                    />
                    <NumberField
                        id="cfg-inter-far-1t"
                        label="원거리 권역 1톤"
                        value={config.interFar1Ton}
                        unit="원"
                        onChange={(v) => updateField('interFar1Ton', v)}
                        hint="예: 수도권 ↔ 전라/경상"
                    />
                    <NumberField
                        id="cfg-inter-far-25t"
                        label="원거리 권역 2.5톤"
                        value={config.interFar2_5Ton}
                        unit="원"
                        onChange={(v) => updateField('interFar2_5Ton', v)}
                        hint="예: 수도권 ↔ 전라/경상"
                    />
                    <NumberField
                        id="cfg-inter-island-1t"
                        label="강원·도서산간 타권역 1톤"
                        value={config.interIsland1Ton}
                        unit="원"
                        onChange={(v) => updateField('interIsland1Ton', v)}
                    />
                    <NumberField
                        id="cfg-inter-island-25t"
                        label="강원·도서산간 타권역 2.5톤"
                        value={config.interIsland2_5Ton}
                        unit="원"
                        onChange={(v) => updateField('interIsland2_5Ton', v)}
                    />
                </div>
            </div>

            {/* 3. 할인율 및 인건비 / 계단 할증 */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                    <h4 className="text-sm font-black text-black border-b border-gray-100 pb-3">
                        3. 왕복 · 지방 혼적 할인율
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <NumberField
                            id="cfg-round-dc"
                            label="왕복(반입+철수) 할인율"
                            value={Number((config.roundTripDiscountRate * 100).toFixed(1))}
                            unit="%"
                            step={1}
                            onChange={(v) => updateField('roundTripDiscountRate', Math.min(Math.max(v, 0), 50) / 100)}
                            hint="왕복 운임 = 편도 × 2 × (1 - 할인율)"
                        />
                        <NumberField
                            id="cfg-cons-dc"
                            label="지방 정기 혼적 할인율"
                            value={Number((config.consolidationDiscountRate * 100).toFixed(1))}
                            unit="%"
                            step={1}
                            onChange={(v) => updateField('consolidationDiscountRate', Math.min(Math.max(v, 0), 70) / 100)}
                            hint="타 권역 이동 시 혼적 할인 적용"
                        />
                    </div>
                </div>

                <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                    <h4 className="text-sm font-black text-black border-b border-gray-100 pb-3">
                        4. 전문 아트 핸들러 인건비 및 계단 할증
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                        <NumberField
                            id="cfg-labor-one"
                            label="편도 1인 인건비"
                            value={config.laborOneWayPerPerson}
                            unit="원"
                            onChange={(v) => updateField('laborOneWayPerPerson', v)}
                        />
                        <NumberField
                            id="cfg-labor-round"
                            label="왕복 1인 인건비"
                            value={config.laborRoundTripPerPerson}
                            unit="원"
                            onChange={(v) => updateField('laborRoundTripPerPerson', v)}
                        />
                        <NumberField
                            id="cfg-stairs-person"
                            label="계단 손운반 1인 할증"
                            value={config.stairSurchargePerPerson}
                            unit="원"
                            onChange={(v) => updateField('stairSurchargePerPerson', v)}
                        />
                    </div>
                </div>
            </div>

            {/* 5. 포장 / 설치 / 장비 / 보험 */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <h4 className="text-sm font-black text-black border-b border-gray-100 pb-3">
                    5. 특수 포장 · 설치 · 사다리차 · 적하보험 요율
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <NumberField
                        id="cfg-pkg-museum"
                        label="중성지 3중 특수포장 (점당)"
                        value={config.packagingMuseumPerPiece}
                        unit="원"
                        onChange={(v) => updateField('packagingMuseumPerPiece', v)}
                    />
                    <NumberField
                        id="cfg-pkg-crate"
                        label="맞춤 목재 크레이트 (점당)"
                        value={config.packagingCratePerPiece}
                        unit="원"
                        onChange={(v) => updateField('packagingCratePerPiece', v)}
                    />
                    <NumberField
                        id="cfg-inst-basic"
                        label="기본 와이어 시공 (점당)"
                        value={config.installBasicPerPiece}
                        unit="원"
                        onChange={(v) => updateField('installBasicPerPiece', v)}
                    />
                    <NumberField
                        id="cfg-inst-laser"
                        label="레이저 정밀 시공 (점당)"
                        value={config.installLaserPerPiece}
                        unit="원"
                        onChange={(v) => updateField('installLaserPerPiece', v)}
                    />
                    <NumberField
                        id="cfg-ladder"
                        label="사다리차 / 스카이 장비비"
                        value={config.ladderTruckFee}
                        unit="원"
                        onChange={(v) => updateField('ladderTruckFee', v)}
                    />
                    <NumberField
                        id="cfg-ins-rate"
                        label="적하보험 요율 (평가액 대비)"
                        value={Number((config.insuranceRate * 100).toFixed(2))}
                        unit="%"
                        step={0.05}
                        onChange={(v) => updateField('insuranceRate', Math.min(Math.max(v, 0), 10) / 100)}
                        hint="예: 0.3% 입력 시 평가액의 0.003"
                    />
                    <NumberField
                        id="cfg-ins-min"
                        label="적하보험 최소 보험료"
                        value={config.insuranceMinFee}
                        unit="원"
                        onChange={(v) => updateField('insuranceMinFee', v)}
                    />
                    <NumberField
                        id="cfg-ins-max"
                        label="적하보험 최대 담보 한도"
                        value={config.insuranceMaxCoverage}
                        unit="원"
                        step={10000000}
                        onChange={(v) => updateField('insuranceMaxCoverage', v)}
                        hint="기본 10억 원 (1,000,000,000)"
                    />
                </div>
            </div>

            {/* 6. 액자 재질 · DP 인원 · 셔틀 · 장거리 출장 실비 기준 */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <h4 className="text-sm font-black text-black border-b border-gray-100 pb-3">
                    6. 액자 재질 할증 · DP 최소인원 · 셔틀 · 장거리 출장 실비 기준
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <NumberField
                        id="cfg-frame-glass"
                        label="유리 액자 추가 완충 (점당)"
                        value={config.glassFrameSurchargePerPiece}
                        unit="원"
                        onChange={(v) => updateField('glassFrameSurchargePerPiece', v)}
                    />
                    <NumberField
                        id="cfg-frame-acrylic"
                        label="아크릴 액자 보호 (점당)"
                        value={config.acrylicFrameSurchargePerPiece}
                        unit="원"
                        onChange={(v) => updateField('acrylicFrameSurchargePerPiece', v)}
                    />
                    <NumberField
                        id="cfg-dp-min"
                        label="전시장 설치(DP) 최소 투입 인원"
                        value={config.dpMinHandlers}
                        unit="명"
                        step={1}
                        onChange={(v) => updateField('dpMinHandlers', Math.min(Math.max(Math.floor(v), 1), 10))}
                        hint="기본 3인 1조 필수 투입"
                    />
                    <NumberField
                        id="cfg-shuttle"
                        label="지방 정기 혼적 셔틀 기준가 (1인)"
                        value={config.shuttlePricePerPerson}
                        unit="원"
                        onChange={(v) => updateField('shuttlePricePerPerson', v)}
                    />
                    <NumberField
                        id="cfg-lodging"
                        label="장거리 1박 숙박 기준 (2실)"
                        value={config.lodgingPerNight2Rooms}
                        unit="원"
                        onChange={(v) => updateField('lodgingPerNight2Rooms', v)}
                    />
                    <NumberField
                        id="cfg-meal"
                        label="출장 식대·간식비 (1인/일)"
                        value={config.mealPerPersonPerDay}
                        unit="원"
                        onChange={(v) => updateField('mealPerPersonPerDay', v)}
                    />
                </div>
            </div>

            {/* 7. 월 고정 유지비 & 자본금 1억 원(화물운송면허) 목표 */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                    <h4 className="text-sm font-black text-black flex items-center gap-2">
                        <Wallet className="w-4 h-4 text-[#C5A059]" />
                        7. 월간 고정 유지비 &amp; 화물운송면허 자본금 목표 설정
                    </h4>
                    <span className="text-xs font-mono font-black text-black">
                        월 고정 유지비 합계: ₩{monthlyFixedTotal.toLocaleString()}/월
                    </span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                    <NumberField
                        id="cfg-fix-ins"
                        label="차량 종합(대물5억)·적하보험 월할"
                        value={config.monthlyInsuranceFee}
                        unit="원"
                        onChange={(v) => updateField('monthlyInsuranceFee', v)}
                    />
                    <NumberField
                        id="cfg-fix-maint"
                        label="차량 정기 정비·소모품 충당금"
                        value={config.monthlyMaintenanceReserve}
                        unit="원"
                        onChange={(v) => updateField('monthlyMaintenanceReserve', v)}
                    />
                    <NumberField
                        id="cfg-fix-it"
                        label="IT·통신·마케팅·샘플 자재비"
                        value={config.monthlyItMarketingFee}
                        unit="원"
                        onChange={(v) => updateField('monthlyItMarketingFee', v)}
                    />
                    <NumberField
                        id="cfg-fix-admin"
                        label="돌발 행정·과태료 예비비"
                        value={config.monthlyAdminReserve}
                        unit="원"
                        onChange={(v) => updateField('monthlyAdminReserve', v)}
                    />
                    <NumberField
                        id="cfg-cap-target"
                        label="화물운송면허 자본금 목표액"
                        value={config.licenseCapitalTarget}
                        unit="원"
                        step={1000000}
                        onChange={(v) => updateField('licenseCapitalTarget', v)}
                        hint="기본 1억 원 (100,000,000)"
                    />
                    <div>
                        <label htmlFor="cfg-cap-init" className="text-xs font-bold text-gray-700 block mb-1">
                            기초 자본 잔고 (기존 부채 시 음수 입력 가능)
                        </label>
                        <div className="relative">
                            <CurrencyInput
                                id="cfg-cap-init"
                                allowNegative
                                value={config.initialCapitalBalance}
                                onChange={(v) => updateField('initialCapitalBalance', v)}
                                className="w-full px-3.5 py-2.5 pr-12 rounded-xl border border-gray-200 bg-white text-sm font-mono font-bold text-black focus:outline-none focus:ring-1 focus:ring-black"
                            />
                            <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">
                                원
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* 8. 권역별 무진동 협력 용차 파트너 풀 (Asset-Light 모델) */}
            <div className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div>
                        <h4 className="text-sm font-black text-black flex items-center gap-2">
                            <Truck className="w-4 h-4 text-[#C5A059]" />
                            8. 권역별 무진동 협력 용차 파트너 풀 ({partnerVehicles.length}개 등록)
                        </h4>
                        <p className="text-xs text-gray-600 mt-0.5">
                            2.5톤 이상 대형·장거리 무진동 물량 발생 시 현장 실사 및 배차 화면에서 원클릭 선택할 수 있습니다.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleAddPartnerVehicle}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors"
                    >
                        <Plus className="w-4 h-4" />
                        협력 용차 추가
                    </button>
                </div>

                {partnerVehicles.length === 0 ? (
                    <p className="text-xs text-gray-500 text-center py-6">
                        등록된 협력 용차 파트너가 없습니다. 수도권·충청·영남 등 검증된 무진동 파트너를 등록해 두세요.
                    </p>
                ) : (
                    <div className="space-y-3">
                        {partnerVehicles.map((pv) => (
                            <div
                                key={pv.id}
                                className="p-4 rounded-2xl bg-gray-50 border border-gray-200 grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-center text-xs"
                            >
                                <select
                                    value={pv.region}
                                    onChange={(e) => handleUpdatePartnerVehicle(pv.id, 'region', e.target.value as Region)}
                                    aria-label="협력 권역"
                                    className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-gray-200 bg-white font-bold"
                                >
                                    {Object.entries(REGION_LABELS).map(([k, l]) => (
                                        <option key={k} value={k}>{l}</option>
                                    ))}
                                </select>
                                <input
                                    type="text"
                                    value={pv.companyName}
                                    onChange={(e) => handleUpdatePartnerVehicle(pv.id, 'companyName', e.target.value)}
                                    placeholder="업체/소속명 *"
                                    className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-gray-200 bg-white font-bold"
                                />
                                <input
                                    type="text"
                                    value={pv.driverName}
                                    onChange={(e) => handleUpdatePartnerVehicle(pv.id, 'driverName', e.target.value)}
                                    placeholder="기사님 성함 *"
                                    className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-gray-200 bg-white"
                                />
                                <input
                                    type="tel"
                                    value={pv.phone}
                                    onChange={(e) => handleUpdatePartnerVehicle(pv.id, 'phone', e.target.value)}
                                    placeholder="연락처 *"
                                    className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-gray-200 bg-white"
                                />
                                <input
                                    type="text"
                                    value={pv.vehicleSpec}
                                    onChange={(e) => handleUpdatePartnerVehicle(pv.id, 'vehicleSpec', e.target.value)}
                                    placeholder="차종 (예: 2.5톤 무진동) *"
                                    className="sm:col-span-2 px-2.5 py-2 rounded-lg border border-gray-200 bg-white"
                                />
                                <input
                                    type="text"
                                    value={pv.baseRateNote || ''}
                                    onChange={(e) => handleUpdatePartnerVehicle(pv.id, 'baseRateNote', e.target.value)}
                                    placeholder="단가 메모"
                                    className="sm:col-span-1 px-2 py-2 rounded-lg border border-gray-200 bg-white"
                                />
                                <div className="sm:col-span-1 flex justify-end">
                                    <button
                                        type="button"
                                        aria-label="협력 용차 삭제"
                                        onClick={async () => {
                                            const ok = await confirm({
                                                title: '협력 용차 삭제',
                                                message: `'${pv.companyName || '미입력 협력사'}' 항목을 목록에서 삭제할까요?`,
                                                confirmText: '삭제',
                                                danger: true,
                                            });
                                            if (ok) {
                                                setPartnerVehicles((prev) => prev.filter((x) => x.id !== pv.id));
                                            }
                                        }}
                                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* 하단 저장 액션 바 */}
            <div className="flex justify-end pt-2">
                <button
                    type="submit"
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-7 py-3.5 rounded-2xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs sm:text-sm font-black transition-colors disabled:opacity-50 shadow-sm"
                >
                    <Save className="w-4 h-4" />
                    {saving ? 'DB 저장 중...' : '전체 단가표 · 고정비 · 협력 용차 DB 저장'}
                </button>
            </div>
        </form>
    );
}
