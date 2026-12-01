'use client';

import React, { useEffect, useState } from 'react';
import { RotateCcw, Save, Sliders } from 'lucide-react';
import {
    DEFAULT_LOGISTICS_CONFIG,
    LogisticsPricingConfig,
} from '@/lib/logistics-pricing';
import {
    getLogisticsPricingConfig,
    updateLogisticsPricingConfig,
} from '@/app/actions/logistics';
import { useConfirm, useToast } from '@/components/common/UIProvider';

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
    return (
        <div>
            <label htmlFor={id} className="text-xs font-bold text-gray-700 block mb-1">
                {label}
            </label>
            <div className="relative">
                <input
                    id={id}
                    type="number"
                    min={0}
                    step={step}
                    value={value}
                    onChange={(e) => onChange(Number(e.target.value) || 0)}
                    className="w-full px-3.5 py-2.5 pr-12 rounded-xl border border-gray-200 bg-white text-sm font-mono font-bold text-black focus:outline-none focus:ring-1 focus:ring-black"
                />
                <span className="absolute right-3.5 top-1/2 -translate-y-1/2 text-xs font-bold text-gray-500">
                    {unit}
                </span>
            </div>
            {hint && <p className="text-[11px] text-gray-500 mt-1">{hint}</p>}
        </div>
    );
}

export default function AdminLogisticsConfigTab() {
    const toast = useToast();
    const confirm = useConfirm();
    const [config, setConfig] = useState<LogisticsPricingConfig>({ ...DEFAULT_LOGISTICS_CONFIG });
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    useEffect(() => {
        let active = true;
        getLogisticsPricingConfig().then((res) => {
            if (!active) return;
            if (res.success && res.config) {
                setConfig(res.config);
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

    const handleResetDefaults = async () => {
        const ok = await confirm({
            title: '기본 단가표 복원',
            message: '모든 물류 단가 설정을 시스템 기본값으로 되돌리시겠습니까? (복원 후 저장 버튼을 눌러야 DB에 반영됩니다)',
            confirmText: '기본값 불러오기',
        });
        if (!ok) return;
        setConfig({ ...DEFAULT_LOGISTICS_CONFIG });
        toast.info('기본 단가표 값을 불러왔습니다. 저장 버튼을 눌러 DB에 반영해 주세요.');
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        const res = await updateLogisticsPricingConfig(config);
        setSaving(false);
        if (res.success) {
            toast.success('물류 단가표가 DB에 저장되었습니다. 공개 계산기에 즉시 반영됩니다.');
        } else {
            toast.error(res.error || '단가표 저장에 실패했습니다.');
        }
    };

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
        </form>
    );
}
