'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
    Calculator,
    Camera,
    ClipboardCheck,
    Copy,
    ExternalLink,
    FileSignature,
    ImagePlus,
    Plus,
    Ruler,
    Save,
    Trash2,
    Truck,
} from 'lucide-react';
import {
    ArtworkItem,
    B2G_DOC_LABELS,
    CUSTOMER_SEGMENT_LABELS,
    CustomerSegment,
    ELEVATOR_LABELS,
    ElevatorType,
    FRAME_MATERIAL_LABELS,
    FrameMaterial,
    INSTALLATION_LABELS,
    InstallationOption,
    LogisticsB2GDocs,
    LogisticsCustomLineItem,
    LogisticsPricingConfig,
    LogisticsSiteSurvey,
    PACKAGING_LABELS,
    PackagingOption,
    PartnerVehicleItem,
    REGION_LABELS,
    Region,
    SERVICE_PACKAGE_LABELS,
    ServicePackage,
    SurveyWallType,
    TRIP_TYPE_LABELS,
    TripType,
    WALL_TYPE_LABELS,
    calculateLogisticsQuote,
} from '@/lib/logistics-pricing';
import type { LogisticsQuoteStatus } from '@/models/LogisticsQuote';
import { saveFieldSurveyQuote } from '@/app/actions/logistics';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import CurrencyInput from '@/components/common/CurrencyInput';
import type { SerializedLogisticsQuote } from './AdminLogisticsDetailPanel';
import { getKstYmd } from '@/lib/kst';

function getKstTodayStr(): string {
    return getKstYmd();
}

function inferSizeTierFromDims(width?: number, height?: number): ArtworkItem['sizeTier'] {
    const maxDim = Math.max(Number(width) || 0, Number(height) || 0);
    if (maxDim <= 0) return '50';
    if (maxDim <= 55) return '10';
    if (maxDim <= 95) return '30';
    if (maxDim <= 120) return '50';
    if (maxDim <= 165) return '100';
    return '120';
}

interface AdminLogisticsSurveyTabProps {
    quotes: SerializedLogisticsQuote[];
    initialQuoteId?: string | null;
    pricingConfig: LogisticsPricingConfig;
    partnerVehicles: PartnerVehicleItem[];
    onSaved: (saved: SerializedLogisticsQuote) => void;
    onOpenDetail: (id: string) => void;
    onDirtyChange?: (dirty: boolean) => void;
}

const DEFAULT_ARTWORK = (): ArtworkItem => ({
    id: `art-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    title: '작품 1',
    type: 'painting',
    frameMaterial: 'none',
    sizeTier: '50',
    width: 116,
    height: 91,
    depth: 3,
    quantity: 1,
    declaredValue: 1000,
});

export default function AdminLogisticsSurveyTab({
    quotes,
    initialQuoteId,
    pricingConfig,
    partnerVehicles,
    onSaved,
    onOpenDetail,
    onDirtyChange,
}: AdminLogisticsSurveyTabProps) {
    const toast = useToast();
    const confirm = useConfirm();

    const initialQuote = useMemo(
        () => (initialQuoteId ? quotes.find((q) => q._id === initialQuoteId) ?? null : null),
        [quotes, initialQuoteId]
    );

    const [selectedQuoteId, setSelectedQuoteId] = useState<string>(initialQuote?._id || '');

    // Basic info
    const [organization, setOrganization] = useState(initialQuote?.organization || '');
    const [name, setName] = useState(initialQuote?.name || '');
    const [phone, setPhone] = useState(initialQuote?.phone || '');
    const [email, setEmail] = useState(initialQuote?.email || '');
    const [customerSegment, setCustomerSegment] = useState<CustomerSegment>(
        initialQuote?.customer_segment || 'association'
    );
    const [servicePackage, setServicePackage] = useState<ServicePackage>(
        initialQuote?.service_package || 'transport_dp'
    );
    const [needsConditionReport, setNeedsConditionReport] = useState(
        Boolean(initialQuote?.needs_condition_report)
    );
    const [isRentalCostOnly, setIsRentalCostOnly] = useState(Boolean(initialQuote?.is_rental_cost_only));
    const [tripType, setTripType] = useState<TripType>(initialQuote?.trip_type || 'round_trip');
    const [originRegion, setOriginRegion] = useState<Region>(initialQuote?.origin_region || 'jeolla');
    const [destRegion, setDestRegion] = useState<Region>(initialQuote?.dest_region || 'capital');
    const [originElevator, setOriginElevator] = useState<ElevatorType>(initialQuote?.origin_elevator || 'cargo');
    const [destElevator, setDestElevator] = useState<ElevatorType>(initialQuote?.dest_elevator || 'passenger');
    const [ladderTruck, setLadderTruck] = useState(Boolean(initialQuote?.ladder_truck));
    const [packaging, setPackaging] = useState<PackagingOption>(initialQuote?.packaging || 'museum');
    const [installation, setInstallation] = useState<InstallationOption>(initialQuote?.installation || 'laser');
    const [insuranceEnabled, setInsuranceEnabled] = useState(initialQuote?.insurance_enabled ?? true);
    const [desiredScheduleDate, setDesiredScheduleDate] = useState(
        initialQuote?.desired_schedule_date || ''
    );
    const [desiredReturnDate, setDesiredReturnDate] = useState(
        initialQuote?.desired_return_date || ''
    );
    const [scheduleDate, setScheduleDate] = useState(
        initialQuote?.dispatch?.confirmed_date || ''
    );
    const [returnDate, setReturnDate] = useState(
        initialQuote?.dispatch?.return_date || ''
    );
    const [originDetailAddr, setOriginDetailAddr] = useState(initialQuote?.dispatch?.origin_detail_address || '');
    const [destDetailAddr, setDestDetailAddr] = useState(initialQuote?.dispatch?.dest_detail_address || '');
    const [memo, setMemo] = useState(initialQuote?.memo || '');

    // Field survey measurements
    const [survey, setSurvey] = useState<LogisticsSiteSurvey>(
        initialQuote?.site_survey || {
            surveyed_at: getKstTodayStr(),
            dest_wall_type: 'gypsum',
            ladder_accessible: false,
            night_or_weekend: false,
            overnight_trip: false,
            partner_vehicle_needed: false,
        }
    );

    const [b2gDocs, setB2gDocs] = useState<LogisticsB2GDocs>(initialQuote?.b2g_docs || {});

    // Artworks measured on site
    const [artworks, setArtworks] = useState<ArtworkItem[]>(
        initialQuote?.artworks && initialQuote.artworks.length > 0
            ? initialQuote.artworks
            : [DEFAULT_ARTWORK()]
    );

    // Photos captured on site
    const [newPhotos, setNewPhotos] = useState<
        {
            url: string;
            category: 'site_survey' | 'artwork' | 'before_load' | 'after_install';
            caption?: string;
            sizeKB?: number;
        }[]
    >([]);
    const [uploadingPhotos, setUploadingPhotos] = useState(false);
    const [uploadProgressText, setUploadProgressText] = useState('');

    // Flexible Quote breakdown + Custom line items
    const baseQuote = initialQuote?.final_quote ?? initialQuote?.estimated_quote;
    const [recommendedTruck, setRecommendedTruck] = useState(
        baseQuote?.recommendedTruck || '1톤 미술품 전용 탑차'
    );
    const [handlersCount, setHandlersCount] = useState(baseQuote?.handlersCount || 3);
    const [baseVehicleCost, setBaseVehicleCost] = useState(baseQuote?.baseVehicleCost || 0);
    const [laborCost, setLaborCost] = useState(baseQuote?.laborCost || 0);
    const [packagingCost, setPackagingCost] = useState(baseQuote?.packagingCost || 0);
    const [installCost, setInstallCost] = useState(baseQuote?.installCost || 0);
    const [ladderCost, setLadderCost] = useState(baseQuote?.ladderCost || 0);
    const [insuranceCost, setInsuranceCost] = useState(baseQuote?.insuranceCost || 0);
    const [customItems, setCustomItems] = useState<LogisticsCustomLineItem[]>(baseQuote?.customItems || []);
    const [extraAdjustment, setExtraAdjustment] = useState(baseQuote?.extraAdjustment || 0);
    const [adjustmentNote, setAdjustmentNote] = useState(baseQuote?.adjustmentNote || '');

    // Partner vehicle dispatch info
    const [isPartnerVehicle, setIsPartnerVehicle] = useState(Boolean(initialQuote?.dispatch?.is_partner_vehicle));
    const [partnerCompany, setPartnerCompany] = useState(initialQuote?.dispatch?.partner_company || '');
    const [partnerDriverPhone, setPartnerDriverPhone] = useState(initialQuote?.dispatch?.partner_driver_phone || '');
    const [vehicleInfo, setVehicleInfo] = useState(initialQuote?.dispatch?.vehicle_info || '');
    const [handlerTeam, setHandlerTeam] = useState(initialQuote?.dispatch?.handler_team || '');
    const [dispatchMemo, setDispatchMemo] = useState(initialQuote?.dispatch?.dispatch_memo || '');

    const [nextStatus, setNextStatus] = useState<LogisticsQuoteStatus>(
        initialQuote && !['pending', 'reviewing'].includes(initialQuote.status)
            ? initialQuote.status
            : 'quoted'
    );
    const [saving, setSaving] = useState(false);
    const [isDirty, setIsDirty] = useState(false);
    const [savedResult, setSavedResult] = useState<{ quoteId: string; quoteNumber: string; signToken: string } | null>(
        null
    );

    const hasUnsavedChanges = isDirty || newPhotos.length > 0;
    useEffect(() => {
        onDirtyChange?.(hasUnsavedChanges);
    }, [hasUnsavedChanges, onDirtyChange]);
    useEffect(() => {
        return () => {
            onDirtyChange?.(false);
        };
    }, [onDirtyChange]);
    useEffect(() => {
        if (!hasUnsavedChanges) return;
        const onBeforeUnload = (e: BeforeUnloadEvent) => {
            e.preventDefault();
            e.returnValue = '';
        };
        window.addEventListener('beforeunload', onBeforeUnload);
        return () => window.removeEventListener('beforeunload', onBeforeUnload);
    }, [hasUnsavedChanges]);

    const [selectedPartnerVehicleId, setSelectedPartnerVehicleId] = useState('');
    const newPhotosRef = useRef(newPhotos);
    useEffect(() => {
        newPhotosRef.current = newPhotos;
    }, [newPhotos]);
    useEffect(() => {
        return () => {
            if (newPhotosRef.current.length > 0) {
                Promise.allSettled(newPhotosRef.current.map((p) => deleteStorageFileByUrl(p.url)));
            }
        };
    }, []);

    const selectedQuote = useMemo(
        () => (selectedQuoteId ? quotes.find((q) => q._id === selectedQuoteId) ?? null : null),
        [quotes, selectedQuoteId]
    );

    const loadQuoteIntoForm = async (quoteId: string) => {
        if (quoteId === selectedQuoteId) return;
        const hasDraft = newPhotos.length > 0 || organization.trim().length > 0;
        if (hasDraft) {
            const ok = await confirm({
                title: '다른 현장 실사 건으로 전환할까요?',
                message: '현재 작성 중인 실측 입력 내용과 미저장 현장 사진은 초기화됩니다.',
                confirmText: '전환',
                cancelText: '취소',
                danger: true,
            });
            if (!ok) return;
        }
        if (newPhotos.length > 0) {
            Promise.allSettled(newPhotos.map((p) => deleteStorageFileByUrl(p.url)));
        }
        newPhotosRef.current = [];
        setSelectedQuoteId(quoteId);
        setSelectedPartnerVehicleId('');
        setSavedResult(null);
        setNewPhotos([]);
        setIsDirty(false);
        const q = quotes.find((item) => item._id === quoteId);
        if (!q) {
            setOrganization('');
            setName('');
            setPhone('');
            setEmail('');
            setCustomerSegment('association');
            setServicePackage('transport_dp');
            setNeedsConditionReport(false);
            setIsRentalCostOnly(false);
            setTripType('round_trip');
            setOriginRegion('jeolla');
            setDestRegion('jeolla');
            setOriginElevator('cargo');
            setDestElevator('cargo');
            setLadderTruck(false);
            setPackaging('standard');
            setInstallation('basic');
            setInsuranceEnabled(true);
            setDesiredScheduleDate('');
            setDesiredReturnDate('');
            setScheduleDate('');
            setReturnDate('');
            setOriginDetailAddr('');
            setDestDetailAddr('');
            setMemo('');
            setB2gDocs({});
            setArtworks([DEFAULT_ARTWORK()]);
            setSurvey({ surveyed_at: getKstTodayStr(), dest_wall_type: 'gypsum' });
            setRecommendedTruck('1톤 미술품 전용 탑차');
            setHandlersCount(3);
            setCustomItems([]);
            setBaseVehicleCost(0);
            setLaborCost(0);
            setPackagingCost(0);
            setInstallCost(0);
            setLadderCost(0);
            setInsuranceCost(0);
            setExtraAdjustment(0);
            setAdjustmentNote('');
            setIsPartnerVehicle(false);
            setPartnerCompany('');
            setPartnerDriverPhone('');
            setVehicleInfo('');
            setHandlerTeam('');
            setDispatchMemo('');
            setNextStatus('quoted');
            return;
        }
        setOrganization(q.organization);
        setName(q.name);
        setPhone(q.phone);
        setEmail(q.email || '');
        setCustomerSegment(q.customer_segment || 'association');
        setServicePackage(q.service_package || 'transport_dp');
        setNeedsConditionReport(Boolean(q.needs_condition_report));
        setIsRentalCostOnly(Boolean(q.is_rental_cost_only));
        setTripType(q.trip_type);
        setOriginRegion(q.origin_region);
        setDestRegion(q.dest_region);
        setOriginElevator(q.origin_elevator);
        setDestElevator(q.dest_elevator);
        setLadderTruck(Boolean(q.ladder_truck));
        setPackaging(q.packaging);
        setInstallation(q.installation);
        setInsuranceEnabled(q.insurance_enabled);
        setDesiredScheduleDate(q.desired_schedule_date || '');
        setDesiredReturnDate(q.desired_return_date || '');
        setScheduleDate(q.dispatch?.confirmed_date || '');
        setReturnDate(q.dispatch?.return_date || '');
        setOriginDetailAddr(q.dispatch?.origin_detail_address || '');
        setDestDetailAddr(q.dispatch?.dest_detail_address || '');
        setMemo(q.memo || '');
        setSurvey(q.site_survey || { surveyed_at: getKstTodayStr(), dest_wall_type: 'gypsum' });
        setB2gDocs(q.b2g_docs || {});
        setArtworks(q.artworks && q.artworks.length > 0 ? q.artworks : [DEFAULT_ARTWORK()]);

        const b = q.final_quote ?? q.estimated_quote;
        setRecommendedTruck(b.recommendedTruck);
        setHandlersCount(b.handlersCount);
        setBaseVehicleCost(b.baseVehicleCost);
        setLaborCost(b.laborCost);
        setPackagingCost(b.packagingCost);
        setInstallCost(b.installCost);
        setLadderCost(b.ladderCost);
        setInsuranceCost(b.insuranceCost);
        setCustomItems(b.customItems || []);
        setExtraAdjustment(b.extraAdjustment || 0);
        setAdjustmentNote(b.adjustmentNote || '');
        setIsPartnerVehicle(Boolean(q.dispatch?.is_partner_vehicle));
        setPartnerCompany(q.dispatch?.partner_company || '');
        setPartnerDriverPhone(q.dispatch?.partner_driver_phone || '');
        setVehicleInfo(q.dispatch?.vehicle_info || '');
        setHandlerTeam(q.dispatch?.handler_team || '');
        setDispatchMemo(q.dispatch?.dispatch_memo || '');
        setNextStatus(['pending', 'reviewing'].includes(q.status) ? 'quoted' : q.status);
        setNewPhotos([]);
    };

    const handleAutoFillFromConfig = () => {
        const calc = calculateLogisticsQuote(
            {
                tripType,
                serviceScope: servicePackage === 'transport_dp' || installation !== 'none' ? 'transport_and_dp' : 'transport_only',
                artworks,
                originRegion,
                destRegion,
                originElevator,
                destElevator,
                ladderTruck,
                packaging,
                installation,
                insuranceEnabled,
            },
            pricingConfig
        );

        setRecommendedTruck(calc.recommendedTruck);
        setHandlersCount(calc.handlersCount);
        setBaseVehicleCost(calc.baseVehicleCost);
        setLaborCost(calc.laborCost);
        setPackagingCost(calc.packagingCost);
        setInstallCost(calc.installCost);
        setLadderCost(calc.ladderCost);
        setInsuranceCost(calc.insuranceCost);

        // 1박 2일 출장 체크 시 숙박+식대 항목 자동 제안
        if (survey.overnight_trip && !customItems.some((c) => c.label.includes('1박 2일'))) {
            const lodging = pricingConfig.lodgingPerNight2Rooms || 100000;
            const meals = (pricingConfig.mealPerPersonPerDay || 30000) * calc.handlersCount * 2;
            const totalTrip = lodging + meals;
            setCustomItems((prev) => [
                ...prev,
                {
                    id: `custom-trip-${Date.now()}`,
                    label: `장거리 1박 2일 출장 실비 (숙박 2실 + ${calc.handlersCount}인 식대)`,
                    quantity: 1,
                    unitPrice: totalTrip,
                    amount: totalTrip,
                    note: '관리자 단가표 출장 기준 자동 반영',
                },
            ]);
        }

        if (calc.is2_5Ton) {
            setIsPartnerVehicle(true);
            setSurvey((prev) => ({ ...prev, partner_vehicle_needed: true }));
        }
        toast.info('관리자 단가표 기준으로 실사 견적 항목을 자동 계산했습니다. 자유롭게 수정하세요.');
    };

    const handleAddCustomItem = () => {
        setIsDirty(true);
        setCustomItems((prev) => [
            ...prev,
            {
                id: `custom-${Date.now()}`,
                label: '',
                quantity: 1,
                unitPrice: 0,
                amount: 0,
                note: '',
            },
        ]);
    };

    const handleUpdateCustomItem = <K extends keyof LogisticsCustomLineItem>(
        id: string,
        field: K,
        value: LogisticsCustomLineItem[K]
    ) => {
        setCustomItems((prev) =>
            prev.map((item) => {
                if (item.id !== id) return item;
                const next = { ...item, [field]: value };
                next.amount = (Number(next.quantity) || 1) * (Number(next.unitPrice) || 0);
                return next;
            })
        );
    };

    const handleCapturePhotos = async (
        e: React.ChangeEvent<HTMLInputElement>,
        source: 'camera' | 'file'
    ) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const targets = files.slice(0, 8);
        setUploadingPhotos(true);
        try {
            const uploaded: {
                url: string;
                category: 'site_survey' | 'artwork' | 'before_load' | 'after_install';
                caption?: string;
                sizeKB?: number;
            }[] = [];
            for (let i = 0; i < targets.length; i += 1) {
                const file = targets[i];
                setUploadProgressText(
                    targets.length > 1
                        ? `WebP 압축 중 (${i + 1}/${targets.length})...`
                        : 'WebP 압축 중...'
                );
                const { downloadURL, compressedSize } = await uploadImageAsWebP(file, 'logistics', {
                    maxSizeMB: 0.8,
                    maxWidthOrHeight: 1600,
                    initialQuality: 0.82,
                });
                const todayStr = new Date().toLocaleDateString('ko-KR');
                uploaded.push({
                    url: downloadURL,
                    category: 'site_survey',
                    caption:
                        source === 'camera'
                            ? `현장 촬영 (${todayStr})`
                            : file.name.slice(0, 80) || `현장 실사 (${todayStr})`,
                    sizeKB: Math.max(1, Math.round(compressedSize / 1024)),
                });
            }
            setNewPhotos((prev) => [...prev, ...uploaded]);
            toast.success(`${uploaded.length}장의 현장 사진을 WebP로 최적화 첨부했습니다.`);
        } catch (err) {
            toast.error(err instanceof Error ? err.message : '현장 사진 업로드 실패');
        } finally {
            setUploadingPhotos(false);
            setUploadProgressText('');
            e.target.value = '';
        }
    };

    const handleSelectPartnerVehicle = (pvId: string) => {
        if (!pvId) {
            setIsPartnerVehicle(false);
            setPartnerCompany('');
            setPartnerDriverPhone('');
            setVehicleInfo('');
            setRecommendedTruck('1톤 미술품 전용 탑차');
            setSurvey((prev) => ({ ...prev, partner_vehicle_needed: false }));
            toast.info('자체 1톤 미술품 전용 탑차 배정으로 초기화했습니다.');
            return;
        }
        const pv = partnerVehicles.find((p) => p.id === pvId);
        if (!pv) return;
        setIsPartnerVehicle(true);
        setPartnerCompany(pv.companyName);
        setPartnerDriverPhone(pv.phone);
        setRecommendedTruck(`${pv.vehicleSpec} (협력: ${pv.companyName})`);
        setVehicleInfo(`${pv.vehicleSpec} / ${pv.driverName} (${pv.phone})`);
        setSurvey((prev) => ({ ...prev, partner_vehicle_needed: true }));
        toast.info(`협력 용차(${pv.companyName} · ${pv.driverName}) 정보를 적용했습니다.`);
    };

    const totals = useMemo(() => {
        const customSum = customItems.reduce((acc, ci) => acc + (Number(ci.amount) || 0), 0);
        const subtotal = Math.max(
            0,
            (Number(baseVehicleCost) || 0) +
                (Number(laborCost) || 0) +
                (Number(packagingCost) || 0) +
                (Number(installCost) || 0) +
                (Number(ladderCost) || 0) +
                (Number(insuranceCost) || 0) +
                customSum +
                (Number(extraAdjustment) || 0)
        );
        const vat = Math.round(subtotal * 0.1);
        return { customSum, subtotal, vat, totalWithVat: subtotal + vat };
    }, [
        baseVehicleCost,
        laborCost,
        packagingCost,
        installCost,
        ladderCost,
        insuranceCost,
        customItems,
        extraAdjustment,
    ]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setSaving(true);
        const res = await saveFieldSurveyQuote({
            quoteId: selectedQuoteId || undefined,
            organization,
            name,
            phone,
            email,
            customer_segment: customerSegment,
            service_package: servicePackage,
            needs_condition_report: needsConditionReport,
            is_rental_cost_only: isRentalCostOnly,
            trip_type: tripType,
            origin_region: originRegion,
            dest_region: destRegion,
            origin_elevator: originElevator,
            dest_elevator: destElevator,
            ladder_truck: ladderTruck,
            packaging,
            installation,
            insurance_enabled: insuranceEnabled,
            desired_schedule_date: desiredScheduleDate || undefined,
            desired_return_date: desiredReturnDate || undefined,
            memo: memo || undefined,
            artworks,
            site_survey: survey,
            b2g_docs: b2gDocs,
            finalQuote: {
                recommendedTruck,
                handlersCount,
                baseVehicleCost,
                laborCost,
                packagingCost,
                installCost,
                ladderCost,
                insuranceCost,
                customItems: customItems.filter((c) => c.label.trim().length > 0),
                extraAdjustment,
                adjustmentNote,
            },
            dispatch: {
                confirmed_date: scheduleDate,
                return_date: returnDate,
                origin_detail_address: originDetailAddr,
                dest_detail_address: destDetailAddr,
                vehicle_info: vehicleInfo,
                handler_team: handlerTeam,
                is_partner_vehicle: isPartnerVehicle,
                partner_company: partnerCompany,
                partner_driver_phone: partnerDriverPhone,
                dispatch_memo: dispatchMemo,
            },
            newPhotos: newPhotos.map(({ url, category, caption }) => ({ url, category, caption })),
            nextStatus,
        });
        setSaving(false);

        if (res.success && res.quote) {
            newPhotosRef.current = [];
            onSaved(res.quote);
            setSelectedQuoteId(res.quote._id);
            setNewPhotos([]);
            setIsDirty(false);
            setSavedResult({
                quoteId: res.quote._id,
                quoteNumber: res.quote.quote_number,
                signToken: res.signToken || res.quote.sign_token || '',
            });
            toast.success(`현장 실사 견적표(${res.quote.quote_number})가 DB에 영구 저장되었습니다.`);
        } else {
            toast.error(res.error || '현장 실사 견적 저장에 실패했습니다.');
        }
    };

    const handleCopySignLink = async () => {
        if (!savedResult?.signToken) return;
        try {
            await navigator.clipboard.writeText(`${window.location.origin}/logistics/sign/${savedResult.signToken}`);
            toast.success('현장 전자계약 서명 링크가 복사되었습니다.');
        } catch {
            toast.error('클립보드 복사에 실패했습니다.');
        }
    };

    return (
        <form onSubmit={handleSubmit} onChangeCapture={() => setIsDirty(true)} className="space-y-6">
            {/* Header & Existing Quote Selector */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex flex-wrap items-center justify-between gap-4">
                <div>
                    <h3 className="text-base font-black text-black flex items-center gap-2">
                        <Ruler className="w-5 h-5 text-[#C5A059]" />
                        실무자 전용 현장 실사 견적표 작성기
                    </h3>
                    <p className="text-xs text-gray-600 mt-1">
                        현장 방문 시 E/V·출입문·벽면 실측과 작품 치수를 입력하고, 단가표 자동계산 + 자유 항목으로 즉시 확정 견적 및 현장 전자서명을 진행합니다.
                    </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                    <select
                        value={selectedQuoteId}
                        onChange={(e) => void loadQuoteIntoForm(e.target.value)}
                        aria-label="기존 접수 건 불러오기"
                        className="px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-800 max-w-xs"
                    >
                        <option value="">+ 신규 현장 실사 바로 작성</option>
                        {quotes.map((q) => (
                            <option key={q._id} value={q._id}>
                                [{q.quote_number}] {q.organization} ({q.name})
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Instant On-Site Post-Save Banner */}
            {savedResult && (
                <div className="p-5 rounded-3xl bg-emerald-50 border-2 border-emerald-400/50 flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <p className="text-sm font-black text-emerald-900">
                            현장 실사 견적표({savedResult.quoteNumber}) 저장 완료!
                        </p>
                        <p className="text-xs text-emerald-800 mt-0.5">
                            지금 바로 현장 태블릿으로 고객 전자서명을 받거나 서명 링크를 전달할 수 있습니다.
                        </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        {savedResult.signToken && (
                            <>
                                <a
                                    href={`/logistics/sign/${savedResult.signToken}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold"
                                >
                                    <FileSignature className="w-4 h-4" />
                                    현장 전자서명 열기
                                    <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                                <button
                                    type="button"
                                    onClick={handleCopySignLink}
                                    className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-white border border-emerald-300 text-emerald-900 text-xs font-bold hover:bg-emerald-100"
                                >
                                    <Copy className="w-3.5 h-3.5" />
                                    서명 링크 복사
                                </button>
                            </>
                        )}
                        <button
                            type="button"
                            onClick={() => onOpenDetail(savedResult.quoteId)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-black text-white text-xs font-bold hover:bg-[#C5A059] hover:text-black"
                        >
                            상세 · 원가 정산 열기
                        </button>
                    </div>
                </div>
            )}

            {/* 1. 고객 · 파이프라인 · 서비스 · B2G 서류 */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <h4 className="text-sm font-black text-black border-b border-gray-100 pb-2.5">
                    1. 의뢰인 · 수익 파이프라인 · 서비스 상품
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div>
                        <label htmlFor="sv-org" className="text-xs font-bold text-gray-700 block mb-1">기관/협회/작가명 *</label>
                        <input
                            id="sv-org"
                            type="text"
                            required
                            value={organization}
                            onChange={(e) => setOrganization(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm"
                        />
                    </div>
                    <div>
                        <label htmlFor="sv-name" className="text-xs font-bold text-gray-700 block mb-1">담당자 *</label>
                        <input
                            id="sv-name"
                            type="text"
                            required
                            value={name}
                            onChange={(e) => setName(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm"
                        />
                    </div>
                    <div>
                        <label htmlFor="sv-phone" className="text-xs font-bold text-gray-700 block mb-1">연락처 *</label>
                        <input
                            id="sv-phone"
                            type="tel"
                            required
                            value={phone}
                            onChange={(e) => setPhone(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm"
                        />
                    </div>
                    <div>
                        <label htmlFor="sv-email" className="text-xs font-bold text-gray-700 block mb-1">이메일</label>
                        <input
                            id="sv-email"
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm"
                        />
                    </div>

                    <div>
                        <label htmlFor="sv-seg" className="text-xs font-bold text-gray-700 block mb-1">수익 파이프라인</label>
                        <select
                            id="sv-seg"
                            value={customerSegment}
                            onChange={(e) => setCustomerSegment(e.target.value as CustomerSegment)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm bg-white font-bold"
                        >
                            {Object.entries(CUSTOMER_SEGMENT_LABELS).map(([k, l]) => (
                                <option key={k} value={k}>{l}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="sv-pkg" className="text-xs font-bold text-gray-700 block mb-1">서비스 상품</label>
                        <select
                            id="sv-pkg"
                            value={servicePackage}
                            onChange={(e) => {
                                const v = e.target.value as ServicePackage;
                                setServicePackage(v);
                                if (v === 'basic_transport') setInstallation('none');
                                if (v === 'transport_dp' && installation === 'none') setInstallation('laser');
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm bg-white font-bold"
                        >
                            {Object.entries(SERVICE_PACKAGE_LABELS).map(([k, l]) => (
                                <option key={k} value={k}>{l}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="sv-trip" className="text-xs font-bold text-gray-700 block mb-1">운송 유형</label>
                        <select
                            id="sv-trip"
                            value={tripType}
                            onChange={(e) => setTripType(e.target.value as TripType)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm bg-white"
                        >
                            {Object.entries(TRIP_TYPE_LABELS).map(([k, l]) => (
                                <option key={k} value={k}>{l}</option>
                            ))}
                        </select>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                        <div>
                            <label htmlFor="sv-in" className="text-xs font-bold text-gray-700 block mb-1">확정 반입일</label>
                            <input
                                id="sv-in"
                                type="date"
                                value={scheduleDate}
                                onChange={(e) => setScheduleDate(e.target.value)}
                                className="w-full px-2 py-2 rounded-xl border border-gray-200 text-xs"
                            />
                            {desiredScheduleDate && scheduleDate !== desiredScheduleDate && (
                                <button
                                    type="button"
                                    onClick={() => setScheduleDate(desiredScheduleDate)}
                                    className="mt-1 text-[10px] font-bold text-[#9e7c38] hover:underline"
                                >
                                    희망일({desiredScheduleDate}) 적용
                                </button>
                            )}
                        </div>
                        <div>
                            <label htmlFor="sv-out" className="text-xs font-bold text-gray-700 block mb-1">확정 철수일</label>
                            <input
                                id="sv-out"
                                type="date"
                                value={returnDate}
                                onChange={(e) => setReturnDate(e.target.value)}
                                className="w-full px-2 py-2 rounded-xl border border-gray-200 text-xs"
                            />
                            {desiredReturnDate && returnDate !== desiredReturnDate && (
                                <button
                                    type="button"
                                    onClick={() => setReturnDate(desiredReturnDate)}
                                    className="mt-1 text-[10px] font-bold text-[#9e7c38] hover:underline"
                                >
                                    희망일({desiredReturnDate}) 적용
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-2 border-t border-gray-100 text-xs">
                    <label className="inline-flex items-center gap-1.5 font-bold text-gray-800 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={needsConditionReport}
                            onChange={(e) => setNeedsConditionReport(e.target.checked)}
                            className="w-4 h-4 rounded"
                        />
                        모바일 컨디션 리포트 발급
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold text-gray-800 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={isRentalCostOnly}
                            onChange={(e) => setIsRentalCostOnly(e.target.checked)}
                            className="w-4 h-4 rounded"
                        />
                        기존 렌탈 실비 정산 원칙 적용
                    </label>
                    {customerSegment === 'public_b2g' && (
                        <div className="w-full p-3.5 rounded-2xl bg-sky-50 border border-sky-200 flex flex-wrap items-center gap-3">
                            <span className="font-black text-sky-900">관공서(B2G) 행정서류 5종 체크:</span>
                            {(Object.entries(B2G_DOC_LABELS) as [keyof LogisticsB2GDocs, string][]).map(([k, label]) => (
                                <label key={k} className="inline-flex items-center gap-1 font-bold text-sky-900 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={Boolean(b2gDocs[k])}
                                        onChange={(e) => setB2gDocs((prev) => ({ ...prev, [k]: e.target.checked }))}
                                        className="w-3.5 h-3.5 rounded"
                                    />
                                    {label}
                                </label>
                            ))}
                        </div>
                    )}
                </div>
            </div>

            {/* 2. 현장 반입 동선 실측 체크리스트 */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <h4 className="text-sm font-black text-black border-b border-gray-100 pb-2.5 flex items-center gap-2">
                    <ClipboardCheck className="w-4 h-4 text-[#C5A059]" />
                    2. 출발지 · 도착지 현장 동선 및 E/V · 벽면 실측
                </h4>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    {/* Origin Survey */}
                    <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
                        <p className="text-xs font-black text-black">출발지 실측 (반출 현장)</p>
                        <div className="grid grid-cols-2 gap-2.5">
                            <select
                                value={originRegion}
                                onChange={(e) => setOriginRegion(e.target.value as Region)}
                                aria-label="출발 권역"
                                className="px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold"
                            >
                                {Object.entries(REGION_LABELS).map(([k, l]) => (
                                    <option key={k} value={k}>{l}</option>
                                ))}
                            </select>
                            <select
                                value={originElevator}
                                onChange={(e) => setOriginElevator(e.target.value as ElevatorType)}
                                aria-label="출발지 E/V"
                                className="px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold"
                            >
                                {Object.entries(ELEVATOR_LABELS).map(([k, l]) => (
                                    <option key={k} value={k}>{l}</option>
                                ))}
                            </select>
                        </div>
                        <input
                            type="text"
                            value={originDetailAddr}
                            onChange={(e) => setOriginDetailAddr(e.target.value)}
                            placeholder="출발지 상세 주소 · 하역장 위치"
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs"
                        />
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px]">
                            <div>
                                <label htmlFor="sv-o-floor" className="block text-[10px] font-bold text-gray-600 mb-0.5">층수</label>
                                <input
                                    id="sv-o-floor"
                                    type="text"
                                    placeholder="예: 3층"
                                    value={survey.origin_floor || ''}
                                    onChange={(e) => setSurvey({ ...survey, origin_floor: e.target.value })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-o-evw" className="block text-[10px] font-bold text-gray-600 mb-0.5">EV폭(cm)</label>
                                <input
                                    id="sv-o-evw"
                                    type="number"
                                    placeholder="cm"
                                    value={survey.origin_ev_width_cm || ''}
                                    onChange={(e) => setSurvey({ ...survey, origin_ev_width_cm: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-o-evd" className="block text-[10px] font-bold text-gray-600 mb-0.5">EV깊이(cm)</label>
                                <input
                                    id="sv-o-evd"
                                    type="number"
                                    placeholder="cm"
                                    value={survey.origin_ev_depth_cm || ''}
                                    onChange={(e) => setSurvey({ ...survey, origin_ev_depth_cm: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-o-evh" className="block text-[10px] font-bold text-gray-600 mb-0.5">EV높이(cm)</label>
                                <input
                                    id="sv-o-evh"
                                    type="number"
                                    placeholder="cm"
                                    value={survey.origin_ev_height_cm || ''}
                                    onChange={(e) => setSurvey({ ...survey, origin_ev_height_cm: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-o-door" className="block text-[10px] font-bold text-gray-600 mb-0.5">출입문(cm)</label>
                                <input
                                    id="sv-o-door"
                                    type="number"
                                    placeholder="cm"
                                    value={survey.origin_door_width_cm || ''}
                                    onChange={(e) => setSurvey({ ...survey, origin_door_width_cm: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-o-dock" className="block text-[10px] font-bold text-gray-600 mb-0.5">하역고(m)</label>
                                <input
                                    id="sv-o-dock"
                                    type="number"
                                    step="0.1"
                                    placeholder="m"
                                    value={survey.origin_dock_height_m || ''}
                                    onChange={(e) => setSurvey({ ...survey, origin_dock_height_m: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-[11px]">
                            <div>
                                <label htmlFor="sv-o-load" className="block text-[10px] font-bold text-gray-600 mb-0.5">EV 적재중량(kg)</label>
                                <input
                                    id="sv-o-load"
                                    type="number"
                                    placeholder="kg"
                                    value={survey.origin_ev_load_kg || ''}
                                    onChange={(e) => setSurvey({ ...survey, origin_ev_load_kg: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div className="sm:col-span-2">
                                <label htmlFor="sv-o-stair" className="block text-[10px] font-bold text-gray-600 mb-0.5">출발지 계단·회전각·동선 메모</label>
                                <input
                                    id="sv-o-stair"
                                    type="text"
                                    placeholder="계단 폭, 코너 회전각 등"
                                    value={survey.origin_stair_note || ''}
                                    onChange={(e) => setSurvey({ ...survey, origin_stair_note: e.target.value })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Destination Survey */}
                    <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
                        <p className="text-xs font-black text-black">도착지 실측 (전시장 · 반입 현장)</p>
                        <div className="grid grid-cols-2 gap-2.5">
                            <select
                                value={destRegion}
                                onChange={(e) => setDestRegion(e.target.value as Region)}
                                aria-label="도착 권역"
                                className="px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold"
                            >
                                {Object.entries(REGION_LABELS).map(([k, l]) => (
                                    <option key={k} value={k}>{l}</option>
                                ))}
                            </select>
                            <select
                                value={destElevator}
                                onChange={(e) => setDestElevator(e.target.value as ElevatorType)}
                                aria-label="도착지 E/V"
                                className="px-2.5 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold"
                            >
                                {Object.entries(ELEVATOR_LABELS).map(([k, l]) => (
                                    <option key={k} value={k}>{l}</option>
                                ))}
                            </select>
                        </div>
                        <input
                            type="text"
                            value={destDetailAddr}
                            onChange={(e) => setDestDetailAddr(e.target.value)}
                            placeholder="도착지 상세 주소 · 전시장 위치"
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs"
                        />
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2 text-[11px]">
                            <div>
                                <label htmlFor="sv-d-floor" className="block text-[10px] font-bold text-gray-600 mb-0.5">층수</label>
                                <input
                                    id="sv-d-floor"
                                    type="text"
                                    placeholder="예: 2층"
                                    value={survey.dest_floor || ''}
                                    onChange={(e) => setSurvey({ ...survey, dest_floor: e.target.value })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-d-evw" className="block text-[10px] font-bold text-gray-600 mb-0.5">EV폭(cm)</label>
                                <input
                                    id="sv-d-evw"
                                    type="number"
                                    placeholder="cm"
                                    value={survey.dest_ev_width_cm || ''}
                                    onChange={(e) => setSurvey({ ...survey, dest_ev_width_cm: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-d-evd" className="block text-[10px] font-bold text-gray-600 mb-0.5">EV깊이(cm)</label>
                                <input
                                    id="sv-d-evd"
                                    type="number"
                                    placeholder="cm"
                                    value={survey.dest_ev_depth_cm || ''}
                                    onChange={(e) => setSurvey({ ...survey, dest_ev_depth_cm: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-d-evh" className="block text-[10px] font-bold text-gray-600 mb-0.5">EV높이(cm)</label>
                                <input
                                    id="sv-d-evh"
                                    type="number"
                                    placeholder="cm"
                                    value={survey.dest_ev_height_cm || ''}
                                    onChange={(e) => setSurvey({ ...survey, dest_ev_height_cm: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-d-door" className="block text-[10px] font-bold text-gray-600 mb-0.5">출입문(cm)</label>
                                <input
                                    id="sv-d-door"
                                    type="number"
                                    placeholder="cm"
                                    value={survey.dest_door_width_cm || ''}
                                    onChange={(e) => setSurvey({ ...survey, dest_door_width_cm: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-d-wall" className="block text-[10px] font-bold text-gray-600 mb-0.5">설치 벽면</label>
                                <select
                                    id="sv-d-wall"
                                    value={survey.dest_wall_type || 'gypsum'}
                                    onChange={(e) => setSurvey({ ...survey, dest_wall_type: e.target.value as SurveyWallType })}
                                    className="w-full px-1.5 py-1.5 rounded-lg border border-gray-200 bg-white font-bold"
                                >
                                    {Object.entries(WALL_TYPE_LABELS).map(([k, l]) => (
                                        <option key={k} value={k}>{l}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-[11px]">
                            <div>
                                <label htmlFor="sv-d-load" className="block text-[10px] font-bold text-gray-600 mb-0.5">EV 적재중량(kg)</label>
                                <input
                                    id="sv-d-load"
                                    type="number"
                                    placeholder="kg"
                                    value={survey.dest_ev_load_kg || ''}
                                    onChange={(e) => setSurvey({ ...survey, dest_ev_load_kg: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <label htmlFor="sv-d-dock" className="block text-[10px] font-bold text-gray-600 mb-0.5">도착 하역고(m)</label>
                                <input
                                    id="sv-d-dock"
                                    type="number"
                                    step="0.1"
                                    placeholder="m"
                                    value={survey.dest_dock_height_m || ''}
                                    onChange={(e) => setSurvey({ ...survey, dest_dock_height_m: Number(e.target.value) || undefined })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div className="col-span-2">
                                <label htmlFor="sv-d-stair" className="block text-[10px] font-bold text-gray-600 mb-0.5">도착지 계단·반입 동선 메모</label>
                                <input
                                    id="sv-d-stair"
                                    type="text"
                                    placeholder="전시장 반입구, 레일 유무 등"
                                    value={survey.dest_stair_note || ''}
                                    onChange={(e) => setSurvey({ ...survey, dest_stair_note: e.target.value })}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* 현장 환경 체크 토글 */}
                <div className="flex flex-wrap items-center gap-4 text-xs pt-1">
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                        <input
                            type="checkbox"
                            checked={ladderTruck}
                            onChange={(e) => setLadderTruck(e.target.checked)}
                            className="w-4 h-4 rounded"
                        />
                        사다리차/스카이 투입
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold cursor-pointer">
                        <input
                            type="checkbox"
                            checked={Boolean(survey.night_or_weekend)}
                            onChange={(e) => setSurvey({ ...survey, night_or_weekend: e.target.checked })}
                            className="w-4 h-4 rounded"
                        />
                        야간 · 주말 작업
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold text-amber-800 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={Boolean(survey.overnight_trip)}
                            onChange={(e) => setSurvey({ ...survey, overnight_trip: e.target.checked })}
                            className="w-4 h-4 rounded"
                        />
                        장거리 1박 2일 출장 (숙박·식대 발생)
                    </label>
                    <label className="inline-flex items-center gap-1.5 font-bold text-indigo-800 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={Boolean(survey.partner_vehicle_needed)}
                            onChange={(e) => {
                                setSurvey({ ...survey, partner_vehicle_needed: e.target.checked });
                                setIsPartnerVehicle(e.target.checked);
                            }}
                            className="w-4 h-4 rounded"
                        />
                        2.5톤+ 무진동 협력 용차 필요
                    </label>
                </div>

                <textarea
                    rows={2}
                    value={survey.survey_memo || ''}
                    onChange={(e) => setSurvey({ ...survey, survey_memo: e.target.value })}
                    placeholder="현장 실사 특이사항 (계단 회전각, 주차 단속 구간, 벽면 앙카 허용 여부 등)"
                    className="w-full p-3 rounded-2xl border border-gray-200 text-xs"
                />
            </div>

            {/* 3. 현장 작품 실측 명세 & 모바일 현장 사진 촬영 */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <h4 className="text-sm font-black text-black">
                        3. 현장 작품 실측 명세 ({artworks.length}개 품목) &amp; 현장 촬영 (WebP)
                    </h4>
                    <div className="flex flex-wrap items-center gap-2">
                        <label
                            className={`group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-xs font-bold text-white cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                                uploadingPhotos ? 'opacity-60 pointer-events-none' : ''
                            }`}
                            title="모바일에서 후면 카메라를 즉시 실행해 촬영하며 WebP로 자동 압축됩니다"
                        >
                            <Camera className="w-4 h-4 text-[#C5A059] group-hover:text-black transition-colors" />
                            {uploadingPhotos ? uploadProgressText || 'WebP 압축 중...' : '사진 촬영'}
                            <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                disabled={uploadingPhotos}
                                onChange={(e) => handleCapturePhotos(e, 'camera')}
                                className="sr-only"
                            />
                        </label>
                        <label
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F4F1EE] hover:bg-[#e5dfd8] text-xs font-bold text-black cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                                uploadingPhotos ? 'opacity-60 pointer-events-none' : ''
                            }`}
                            title="앨범 또는 폴더에서 여러 장을 선택해 WebP로 자동 압축 첨부합니다"
                        >
                            <ImagePlus className="w-4 h-4 text-[#C5A059]" />
                            파일 선택 ({newPhotos.length})
                            <input
                                type="file"
                                accept="image/*"
                                multiple
                                disabled={uploadingPhotos}
                                onChange={(e) => handleCapturePhotos(e, 'file')}
                                className="sr-only"
                            />
                        </label>
                        <button
                            type="button"
                            onClick={() =>
                                setArtworks((prev) => [
                                    ...prev,
                                    { ...DEFAULT_ARTWORK(), title: `작품 ${prev.length + 1}` },
                                ])
                            }
                            className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-black text-white text-xs font-bold hover:bg-[#C5A059] hover:text-black"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            작품 추가
                        </button>
                    </div>
                </div>

                <div className="space-y-3">
                    {artworks.map((a, idx) => (
                        <div
                            key={a.id}
                            className="p-3.5 rounded-2xl bg-gray-50 border border-gray-200 grid grid-cols-2 sm:grid-cols-12 gap-2 items-end text-xs"
                        >
                            <div className="col-span-2 sm:col-span-2">
                                <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">작품명</span>
                                <input
                                    type="text"
                                    value={a.title}
                                    onChange={(e) =>
                                        setArtworks((prev) =>
                                            prev.map((x, i) => (i === idx ? { ...x, title: e.target.value } : x))
                                        )
                                    }
                                    placeholder="작품명"
                                    className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-bold"
                                />
                            </div>
                            <div className="col-span-1 sm:col-span-2">
                                <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">유형</span>
                                <select
                                    value={a.type}
                                    onChange={(e) => {
                                        const nextType = e.target.value as ArtworkItem['type'];
                                        setArtworks((prev) =>
                                            prev.map((x, i) => {
                                                if (i !== idx) return x;
                                                let nextFrame = x.frameMaterial;
                                                if (nextType === 'glass_frame' && (!nextFrame || nextFrame === 'none')) {
                                                    nextFrame = 'glass';
                                                } else if (nextType === 'sculpture' || nextType === 'installation') {
                                                    nextFrame = 'none';
                                                }
                                                return { ...x, type: nextType, frameMaterial: nextFrame };
                                            })
                                        );
                                    }}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                >
                                    <option value="painting">평면 회화</option>
                                    <option value="glass_frame">유리/아크릴</option>
                                    <option value="sculpture">도자/조각</option>
                                    <option value="installation">대형/설치</option>
                                </select>
                            </div>
                            <div className="col-span-1 sm:col-span-2">
                                <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">액자</span>
                                <select
                                    value={a.frameMaterial || 'none'}
                                    onChange={(e) =>
                                        setArtworks((prev) =>
                                            prev.map((x, i) =>
                                                i === idx ? { ...x, frameMaterial: e.target.value as FrameMaterial } : x
                                            )
                                        )
                                    }
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                >
                                    {Object.entries(FRAME_MATERIAL_LABELS).map(([k, l]) => (
                                        <option key={k} value={k}>{l}</option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">가로(cm)</span>
                                <input
                                    type="number"
                                    placeholder="가로cm"
                                    value={a.width || ''}
                                    onChange={(e) => {
                                        const nextW = Number(e.target.value) || undefined;
                                        setArtworks((prev) =>
                                            prev.map((x, i) =>
                                                i === idx
                                                    ? {
                                                          ...x,
                                                          width: nextW,
                                                          sizeTier:
                                                              nextW || x.height
                                                                  ? inferSizeTierFromDims(nextW, x.height)
                                                                  : x.sizeTier,
                                                      }
                                                    : x
                                            )
                                        );
                                    }}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">세로(cm)</span>
                                <input
                                    type="number"
                                    placeholder="세로cm"
                                    value={a.height || ''}
                                    onChange={(e) => {
                                        const nextH = Number(e.target.value) || undefined;
                                        setArtworks((prev) =>
                                            prev.map((x, i) =>
                                                i === idx
                                                    ? {
                                                          ...x,
                                                          height: nextH,
                                                          sizeTier:
                                                              x.width || nextH
                                                                  ? inferSizeTierFromDims(x.width, nextH)
                                                                  : x.sizeTier,
                                                      }
                                                    : x
                                            )
                                        );
                                    }}
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white"
                                />
                            </div>
                            <div>
                                <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">수량</span>
                                <input
                                    type="number"
                                    min={1}
                                    placeholder="수량"
                                    value={a.quantity}
                                    onChange={(e) =>
                                        setArtworks((prev) =>
                                            prev.map((x, i) => (i === idx ? { ...x, quantity: Math.max(1, Number(e.target.value) || 1) } : x))
                                        )
                                    }
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white font-bold"
                                />
                            </div>
                            <div className="col-span-1 sm:col-span-2">
                                <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">평가액(만원)</span>
                                <CurrencyInput
                                    placeholder="평가(만)"
                                    aria-label="작품 평가액(만원)"
                                    value={a.declaredValue}
                                    onChange={(val) =>
                                        setArtworks((prev) =>
                                            prev.map((x, i) => (i === idx ? { ...x, declaredValue: Math.max(0, val) } : x))
                                        )
                                    }
                                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white font-mono"
                                />
                            </div>
                            <div className="flex justify-end">
                                {artworks.length > 1 && (
                                    <button
                                        type="button"
                                        aria-label="작품 삭제"
                                        onClick={() => {
                                            setIsDirty(true);
                                            setArtworks((prev) => prev.filter((_, i) => i !== idx));
                                        }}
                                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50"
                                    >
                                        <Trash2 className="w-4 h-4" />
                                    </button>
                                )}
                            </div>
                        </div>
                    ))}
                </div>

                {selectedQuote?.site_photos && selectedQuote.site_photos.length > 0 && (
                    <div className="space-y-2 pt-2 border-t border-gray-100">
                        <p className="text-[11px] font-bold text-gray-600">
                            기존 첨부된 고객·현장 사진 ({selectedQuote.site_photos.length}장)
                        </p>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5">
                            {selectedQuote.site_photos.map((p, idx) => (
                                <a
                                    key={`existing-${p.url}-${idx}`}
                                    href={p.url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="relative rounded-xl overflow-hidden border border-gray-200 block group"
                                    title={p.caption || '원본 보기'}
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={p.url}
                                        alt={p.caption || '기존 첨부 사진'}
                                        className="w-full h-16 object-cover group-hover:scale-105 transition-transform"
                                    />
                                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] text-white truncate max-w-[90%]">
                                        {p.caption || '기존 첨부'}
                                    </span>
                                </a>
                            ))}
                        </div>
                    </div>
                )}

                {newPhotos.length > 0 && (
                    <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 pt-2">
                        {newPhotos.map((p, idx) => (
                            <div key={`${p.url}-${idx}`} className="relative rounded-xl overflow-hidden border border-gray-200">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img src={p.url} alt={p.caption || '현장 실사'} className="w-full h-16 object-cover" />
                                {p.sizeKB && (
                                    <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-white">
                                        WebP · {p.sizeKB}KB
                                    </span>
                                )}
                                <button
                                    type="button"
                                    aria-label="사진 제거"
                                    onClick={() => {
                                        void deleteStorageFileByUrl(p.url);
                                        setNewPhotos((prev) => prev.filter((_, i) => i !== idx));
                                    }}
                                    className="absolute top-1 right-1 p-1 rounded-full bg-black/70 text-white hover:bg-red-600"
                                >
                                    <Trash2 className="w-3 h-3" />
                                </button>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* 4. 유연한 현장 견적 산출기 (단가표 자동계산 + 자유 항목 + 협력 용차) */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div>
                        <h4 className="text-sm font-black text-black flex items-center gap-2">
                            <Truck className="w-4 h-4 text-[#C5A059]" />
                            4. 현장 실사 확정 견적 산출 (자유 항목 무제한 추가 가능)
                        </h4>
                        <p className="text-xs text-gray-600 mt-0.5">
                            단가표 자동계산 값을 불러온 뒤, 현장 상황에 맞춰 금액을 수정하거나 자유 항목을 추가해 확정 견적을 완성합니다.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleAutoFillFromConfig}
                        className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#C5A059] hover:bg-[#b58e44] text-black text-xs font-black transition-colors"
                    >
                        <Calculator className="w-4 h-4" />
                        DB 단가표 기준 자동 계산 적용
                    </button>
                </div>

                {/* Packaging / Install / Partner Vehicle selector */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                        <label htmlFor="sv-pack" className="text-xs font-bold text-gray-700 block mb-1">포장 옵션</label>
                        <select
                            id="sv-pack"
                            value={packaging}
                            onChange={(e) => setPackaging(e.target.value as PackagingOption)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold"
                        >
                            {Object.entries(PACKAGING_LABELS).map(([k, l]) => (
                                <option key={k} value={k}>{l}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="sv-inst" className="text-xs font-bold text-gray-700 block mb-1">전시장 설치(DP)</label>
                        <select
                            id="sv-inst"
                            value={installation}
                            onChange={(e) => setInstallation(e.target.value as InstallationOption)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold"
                        >
                            {Object.entries(INSTALLATION_LABELS).map(([k, l]) => (
                                <option key={k} value={k}>{l}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="sv-pv" className="text-xs font-bold text-gray-700 block mb-1">
                            권역별 무진동 협력 용차 풀 선택 (선택)
                        </label>
                        <select
                            id="sv-pv"
                            value={selectedPartnerVehicleId}
                            onChange={(e) => {
                                setSelectedPartnerVehicleId(e.target.value);
                                handleSelectPartnerVehicle(e.target.value);
                            }}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold"
                        >
                            <option value="">자체 1톤 미술품 전용 탑차 (또는 협력사 선택)</option>
                            {partnerVehicles.map((pv) => (
                                <option key={pv.id} value={pv.id}>
                                    [{REGION_LABELS[pv.region]}] {pv.companyName} · {pv.vehicleSpec} ({pv.driverName})
                                </option>
                            ))}
                        </select>
                    </div>
                </div>

                {/* Base numeric cost inputs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                    <div className="col-span-2">
                        <label htmlFor="sv-truck" className="text-xs font-bold text-gray-700 block mb-1">배정 차량</label>
                        <input
                            id="sv-truck"
                            type="text"
                            value={recommendedTruck}
                            onChange={(e) => setRecommendedTruck(e.target.value)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-medium"
                        />
                    </div>
                    <div>
                        <label htmlFor="sv-hc" className="text-xs font-bold text-gray-700 block mb-1">핸들러 인원(명)</label>
                        <input
                            id="sv-hc"
                            type="number"
                            min={1}
                            max={20}
                            value={handlersCount}
                            onChange={(e) => setHandlersCount(Math.max(1, Number(e.target.value) || 1))}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="sv-vc" className="text-xs font-bold text-gray-700 block mb-1">차량 운임(원)</label>
                        <CurrencyInput
                            id="sv-vc"
                            value={baseVehicleCost}
                            onChange={setBaseVehicleCost}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="sv-lc" className="text-xs font-bold text-gray-700 block mb-1">인건비(원)</label>
                        <CurrencyInput
                            id="sv-lc"
                            value={laborCost}
                            onChange={setLaborCost}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="sv-pc" className="text-xs font-bold text-gray-700 block mb-1">포장비(원)</label>
                        <CurrencyInput
                            id="sv-pc"
                            value={packagingCost}
                            onChange={setPackagingCost}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="sv-ic" className="text-xs font-bold text-gray-700 block mb-1">설치 DP비(원)</label>
                        <CurrencyInput
                            id="sv-ic"
                            value={installCost}
                            onChange={setInstallCost}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="sv-lad" className="text-xs font-bold text-gray-700 block mb-1">사다리차/보험(원)</label>
                        <div className="grid grid-cols-2 gap-1.5">
                            <CurrencyInput
                                id="sv-lad"
                                value={ladderCost}
                                onChange={setLadderCost}
                                placeholder="사다리"
                                className="w-full px-2 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold"
                            />
                            <CurrencyInput
                                value={insuranceCost}
                                onChange={setInsuranceCost}
                                placeholder="보험"
                                aria-label="보험료"
                                className="w-full px-2 py-2 rounded-xl border border-gray-200 text-xs font-mono font-bold"
                            />
                        </div>
                    </div>
                </div>

                {/* Custom Flexible Line Items */}
                <div className="p-4 rounded-2xl bg-[#F4F1EE]/60 border border-gray-200 space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-black">
                            실무자 자유 견적 항목 (출장 숙박·식대 / 협력 용차 실비 / 크레인 / 협회 할인 등)
                        </span>
                        <button
                            type="button"
                            onClick={handleAddCustomItem}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black text-white text-xs font-bold hover:bg-[#C5A059] hover:text-black"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            자유 항목 추가
                        </button>
                    </div>
                    {customItems.length === 0 ? (
                        <p className="text-xs text-gray-500">추가된 자유 항목이 없습니다.</p>
                    ) : (
                        <div className="space-y-2">
                            {customItems.map((ci) => (
                                <div key={ci.id} className="grid grid-cols-2 sm:grid-cols-12 gap-2 items-end text-xs">
                                    <div className="col-span-2 sm:col-span-4">
                                        <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">항목명</span>
                                        <input
                                            type="text"
                                            value={ci.label}
                                            onChange={(e) => handleUpdateCustomItem(ci.id, 'label', e.target.value)}
                                            placeholder="항목명 (예: 1박2일 3인 출장 숙박·식대)"
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-bold"
                                        />
                                    </div>
                                    <div className="col-span-1 sm:col-span-1">
                                        <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">수량</span>
                                        <input
                                            type="number"
                                            min={1}
                                            value={ci.quantity}
                                            onChange={(e) =>
                                                handleUpdateCustomItem(ci.id, 'quantity', Math.max(1, Number(e.target.value) || 1))
                                            }
                                            className="w-full px-2 py-1.5 rounded-lg border border-gray-200 bg-white font-mono"
                                        />
                                    </div>
                                    <div className="col-span-1 sm:col-span-2">
                                        <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">단가(음수=할인)</span>
                                        <CurrencyInput
                                            allowNegative
                                            value={ci.unitPrice}
                                            onChange={(val) => handleUpdateCustomItem(ci.id, 'unitPrice', val)}
                                            placeholder="단가(음수=할인)"
                                            aria-label="자유 항목 단가"
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-mono font-bold"
                                        />
                                    </div>
                                    <div className="col-span-2 sm:col-span-3">
                                        <span className="block sm:hidden text-[10px] font-bold text-gray-500 mb-0.5">비고</span>
                                        <input
                                            type="text"
                                            value={ci.note || ''}
                                            onChange={(e) => handleUpdateCustomItem(ci.id, 'note', e.target.value)}
                                            placeholder="비고"
                                            className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                                        />
                                    </div>
                                    <div className="col-span-1 sm:col-span-1 text-left sm:text-right font-mono font-bold text-black tabular-nums py-1.5">
                                        ₩{ci.amount.toLocaleString()}
                                    </div>
                                    <div className="col-span-1 sm:col-span-1 flex justify-end">
                                        <button
                                            type="button"
                                            aria-label="자유 항목 삭제"
                                            onClick={() => {
                                                setIsDirty(true);
                                                setCustomItems((prev) => prev.filter((x) => x.id !== ci.id));
                                            }}
                                            className="p-1.5 rounded-lg text-gray-400 hover:text-red-600"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Extra adjustment & Totals */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                        <label htmlFor="sv-adj" className="text-xs font-bold text-gray-700 block mb-1">
                            총액 할인/할증 (원, 음수=할인)
                        </label>
                        <CurrencyInput
                            id="sv-adj"
                            allowNegative
                            value={extraAdjustment}
                            onChange={setExtraAdjustment}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div className="sm:col-span-2">
                        <label htmlFor="sv-adj-note" className="text-xs font-bold text-gray-700 block mb-1">조정 사유</label>
                        <input
                            id="sv-adj-note"
                            type="text"
                            value={adjustmentNote}
                            onChange={(e) => setAdjustmentNote(e.target.value)}
                            placeholder="예: 현대미술연합회 제휴 할인 / 현장 추가 작업"
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm"
                        />
                    </div>
                </div>

                <div className="sticky bottom-0 z-20 p-4 sm:p-5 pb-[max(1rem,env(safe-area-inset-bottom))] rounded-2xl bg-[#121212]/95 backdrop-blur text-white shadow-xl flex flex-wrap items-center justify-between gap-3 sm:gap-4">
                    <div className="flex flex-wrap items-center gap-6 text-xs">
                        <div>
                            <span className="text-gray-400 block">공급가액 (VAT 별도)</span>
                            <span className="text-base font-mono font-bold">₩{totals.subtotal.toLocaleString()}</span>
                        </div>
                        <div>
                            <span className="text-gray-400 block">부가가치세 (10%)</span>
                            <span className="text-base font-mono font-bold">₩{totals.vat.toLocaleString()}</span>
                        </div>
                        <div>
                            <span className="text-[#C5A059] font-bold block">확정 총 합계 (VAT 포함)</span>
                            <span className="text-2xl font-mono font-black text-[#C5A059]">
                                ₩{totals.totalWithVat.toLocaleString()}
                            </span>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <select
                            value={nextStatus}
                            onChange={(e) => setNextStatus(e.target.value as LogisticsQuoteStatus)}
                            aria-label="저장 후 상태"
                            className="px-3 py-3 rounded-xl bg-white/10 border border-white/20 text-xs font-bold text-white"
                        >
                            <option value="reviewing" className="text-black">검토·실사 중으로 저장</option>
                            <option value="quoted" className="text-black">확정 견적 발송 상태로 저장</option>
                            <option value="confirmed" className="text-black">배차 확정 상태로 저장</option>
                            <option value="in_transit" className="text-black">운송·설치 중으로 저장</option>
                            <option value="completed" className="text-black">작업 완료 상태로 저장</option>
                            {nextStatus === 'cancelled' && (
                                <option value="cancelled" className="text-black">취소 상태 유지</option>
                            )}
                        </select>
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C5A059] hover:bg-[#b58e44] text-[#121212] text-xs sm:text-sm font-black transition-colors disabled:opacity-50"
                        >
                            <Save className="w-4 h-4" />
                            {saving ? 'DB 저장 중...' : '현장 실사 견적표 DB 저장'}
                        </button>
                    </div>
                </div>
            </div>
        </form>
    );
}
