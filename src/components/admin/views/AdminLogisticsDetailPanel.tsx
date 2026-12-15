'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import {
    ArrowLeft,
    AlertTriangle,
    Calendar,
    Camera,
    CheckCircle2,
    ClipboardList,
    Clock,
    Copy,
    ExternalLink,
    FileSignature,
    ImagePlus,
    Link2,
    Mail,
    Package,
    Phone,
    Plus,
    Printer,
    Ruler,
    Save,
    Send,
    Sparkles,
    Trash2,
    Truck,
    Users,
    Wallet,
    X,
} from 'lucide-react';
import type {
    ArtworkItem,
    CustomerSegment,
    ElevatorType,
    InstallationOption,
    LogisticsB2GDocs,
    LogisticsCostSettlement,
    LogisticsCustomLineItem,
    LogisticsIntakeType,
    LogisticsPhotoCategory,
    LogisticsSiteSurvey,
    PackagingOption,
    PartnerVehicleItem,
    Region,
    ServicePackage,
    TripType,
} from '@/lib/logistics-pricing';
import {
    ART_PACKING_MATERIAL_ITEMS,
    ART_TYPE_LABELS,
    B2G_DOC_LABELS,
    CUSTOMER_SEGMENT_LABELS,
    ELEVATOR_LABELS,
    FRAME_MATERIAL_LABELS,
    INSTALLATION_LABELS,
    INTAKE_TYPE_LABELS,
    PACKAGING_LABELS,
    PHOTO_CATEGORY_LABELS,
    REGION_LABELS,
    SERVICE_PACKAGE_LABELS,
    TRIP_TYPE_LABELS,
    WALL_TYPE_LABELS,
} from '@/lib/logistics-pricing';
import type { LogisticsQuoteStatus } from '@/models/LogisticsQuote';
import {
    addLogisticsSitePhoto,
    deleteLogisticsQuote,
    ensureLogisticsSignToken,
    removeLogisticsSitePhoto,
    saveLogisticsAdminReply,
    updateLogisticsB2GAndMeta,
    updateLogisticsCostSettlement,
    updateLogisticsFinalQuote,
    updateLogisticsQuoteStatus,
} from '@/app/actions/logistics';
import { getSettings } from '@/app/actions/settings';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import CurrencyInput from '@/components/common/CurrencyInput';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import PrintableQuoteDocument from '@/components/logistics/PrintableQuoteDocument';
import PrintableWorkOrderDocument from '@/components/logistics/PrintableWorkOrderDocument';

export interface SerializedLogisticsBreakdown {
    recommendedTruck: string;
    handlersCount: number;
    baseVehicleCost: number;
    laborCost: number;
    packagingCost: number;
    installCost: number;
    ladderCost: number;
    insuranceCost: number;
    customItems?: LogisticsCustomLineItem[];
    extraAdjustment: number;
    adjustmentNote?: string;
    subtotal: number;
    vat: number;
    totalWithVat: number;
    updatedBy?: string;
    updatedAt?: string;
}

export interface SerializedLogisticsDispatch {
    confirmed_date?: string;
    return_date?: string;
    origin_detail_address?: string;
    dest_detail_address?: string;
    vehicle_info?: string;
    handler_team?: string;
    is_partner_vehicle?: boolean;
    partner_company?: string;
    partner_driver_phone?: string;
    dispatch_memo?: string;
    packing_materials?: Record<string, number>;
}

export interface SerializedLogisticsSitePhoto {
    url: string;
    category: LogisticsPhotoCategory;
    caption?: string;
    uploadedBy?: string;
    uploadedAt: string;
}

export interface SerializedLogisticsContract {
    signed_at?: string;
    signer_name?: string;
    signature_data_url?: string;
    signature_storage_url?: string;
    agreed_terms?: boolean;
}

export interface SerializedStatusHistory {
    status: LogisticsQuoteStatus;
    actor: string;
    note?: string;
    createdAt: string;
}

export interface SerializedLogisticsQuote {
    _id: string;
    quote_number: string;
    sign_token?: string;
    intake_type?: LogisticsIntakeType;
    customer_segment?: CustomerSegment;
    service_package?: ServicePackage;
    needs_condition_report?: boolean;
    is_rental_cost_only?: boolean;
    user_id?: string;
    organization: string;
    name: string;
    phone: string;
    email: string;
    desired_schedule_date?: string;
    desired_return_date?: string;
    memo?: string;
    trip_type: TripType;
    origin_region: Region;
    dest_region: Region;
    origin_elevator: ElevatorType;
    dest_elevator: ElevatorType;
    ladder_truck: boolean;
    packaging: PackagingOption;
    installation: InstallationOption;
    insurance_enabled: boolean;
    requires_site_survey: boolean;
    total_pieces: number;
    total_value_krw: number;
    artworks: ArtworkItem[];
    estimated_quote: SerializedLogisticsBreakdown;
    final_quote?: SerializedLogisticsBreakdown;
    dispatch?: SerializedLogisticsDispatch;
    b2g_docs?: LogisticsB2GDocs;
    site_survey?: LogisticsSiteSurvey;
    cost_settlement?: LogisticsCostSettlement;
    site_photos?: SerializedLogisticsSitePhoto[];
    contract?: SerializedLogisticsContract;
    admin_reply?: string;
    internal_note?: string;
    replied_at?: string;
    replied_by?: string;
    status: LogisticsQuoteStatus;
    status_history: SerializedStatusHistory[];
    createdAt: string;
    updatedAt: string;
}

export const LOGISTICS_STATUS_META: Record<
    LogisticsQuoteStatus,
    { label: string; badgeClass: string; activeClass: string }
> = {
    pending: {
        label: '접수 대기',
        badgeClass: 'bg-amber-50 text-amber-700 border-amber-200',
        activeClass: 'bg-amber-600 text-white border-amber-600',
    },
    reviewing: {
        label: '검토·실사 중',
        badgeClass: 'bg-sky-50 text-sky-700 border-sky-200',
        activeClass: 'bg-sky-600 text-white border-sky-600',
    },
    quoted: {
        label: '확정 견적 발송',
        badgeClass: 'bg-indigo-50 text-indigo-700 border-indigo-200',
        activeClass: 'bg-indigo-600 text-white border-indigo-600',
    },
    confirmed: {
        label: '배차 확정',
        badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
        activeClass: 'bg-emerald-600 text-white border-emerald-600',
    },
    in_transit: {
        label: '운송·설치 중',
        badgeClass: 'bg-purple-50 text-purple-700 border-purple-200',
        activeClass: 'bg-purple-600 text-white border-purple-600',
    },
    completed: {
        label: '작업 완료',
        badgeClass: 'bg-gray-100 text-gray-800 border-gray-300',
        activeClass: 'bg-black text-white border-black',
    },
    cancelled: {
        label: '취소',
        badgeClass: 'bg-red-50 text-red-700 border-red-200',
        activeClass: 'bg-red-600 text-white border-red-600',
    },
};

const ORDERED_STATUSES: LogisticsQuoteStatus[] = [
    'pending',
    'reviewing',
    'quoted',
    'confirmed',
    'in_transit',
    'completed',
    'cancelled',
];

interface AdminLogisticsDetailPanelProps {
    quote: SerializedLogisticsQuote;
    partnerVehicles?: PartnerVehicleItem[];
    consultPhone?: string;
    onBack: () => void;
    onOpenSurvey?: (id: string) => void;
    onQuoteUpdated: (updated: SerializedLogisticsQuote) => void;
    onQuoteDeleted: (id: string) => void;
}

export default function AdminLogisticsDetailPanel({
    quote,
    partnerVehicles = [],
    consultPhone,
    onBack,
    onOpenSurvey,
    onQuoteUpdated,
    onQuoteDeleted,
}: AdminLogisticsDetailPanelProps) {
    const toast = useToast();
    const confirm = useConfirm();

    const baseSource = quote.final_quote ?? quote.estimated_quote;

    const [recommendedTruck, setRecommendedTruck] = useState(baseSource.recommendedTruck);
    const [handlersCount, setHandlersCount] = useState(baseSource.handlersCount);
    const [baseVehicleCost, setBaseVehicleCost] = useState(baseSource.baseVehicleCost);
    const [laborCost, setLaborCost] = useState(baseSource.laborCost);
    const [packagingCost, setPackagingCost] = useState(baseSource.packagingCost);
    const [installCost, setInstallCost] = useState(baseSource.installCost);
    const [ladderCost, setLadderCost] = useState(baseSource.ladderCost);
    const [insuranceCost, setInsuranceCost] = useState(baseSource.insuranceCost);
    const [customItems, setCustomItems] = useState<LogisticsCustomLineItem[]>(baseSource.customItems || []);
    const [extraAdjustment, setExtraAdjustment] = useState(baseSource.extraAdjustment ?? 0);
    const [adjustmentNote, setAdjustmentNote] = useState(baseSource.adjustmentNote ?? '');

    // Meta & B2G 5-doc checklist
    const [customerSegment, setCustomerSegment] = useState<CustomerSegment>(
        quote.customer_segment || 'association'
    );
    const [servicePackage, setServicePackage] = useState<ServicePackage>(
        quote.service_package || 'basic_transport'
    );
    const [needsConditionReport, setNeedsConditionReport] = useState(Boolean(quote.needs_condition_report));
    const [isRentalCostOnly, setIsRentalCostOnly] = useState(Boolean(quote.is_rental_cost_only));
    const [b2gDocs, setB2gDocs] = useState<LogisticsB2GDocs>(quote.b2g_docs || {});
    const [savingMeta, setSavingMeta] = useState(false);

    // Direct cost settlement (실비 정산)
    const [costLabor, setCostLabor] = useState(quote.cost_settlement?.labor_cost ?? 0);
    const [costFuel, setCostFuel] = useState(quote.cost_settlement?.fuel_toll_cost ?? 0);
    const [costLodging, setCostLodging] = useState(quote.cost_settlement?.lodging_meal_cost ?? 0);
    const [costMaterial, setCostMaterial] = useState(quote.cost_settlement?.material_cost ?? 0);
    const [costPartnerVeh, setCostPartnerVeh] = useState(quote.cost_settlement?.partner_vehicle_cost ?? 0);
    const [costMisc, setCostMisc] = useState(quote.cost_settlement?.misc_cost ?? 0);
    const [costSettled, setCostSettled] = useState(Boolean(quote.cost_settlement?.settled));
    const [costNote, setCostNote] = useState(quote.cost_settlement?.settlement_note || '');
    const [savingCost, setSavingCost] = useState(false);

    const [isPartnerVehicle, setIsPartnerVehicle] = useState(Boolean(quote.dispatch?.is_partner_vehicle));
    const [partnerCompany, setPartnerCompany] = useState(quote.dispatch?.partner_company || '');
    const [partnerDriverPhone, setPartnerDriverPhone] = useState(quote.dispatch?.partner_driver_phone || '');
    const [selectedPartnerVehicleId, setSelectedPartnerVehicleId] = useState(() => {
        if (!quote.dispatch?.is_partner_vehicle) return '';
        const matched = partnerVehicles.find(
            (p) =>
                p.companyName === quote.dispatch?.partner_company &&
                p.phone === quote.dispatch?.partner_driver_phone
        );
        return matched?.id || '';
    });

    const [confirmedDate, setConfirmedDate] = useState(
        quote.dispatch?.confirmed_date || ''
    );
    const [returnDate, setReturnDate] = useState(
        quote.dispatch?.return_date || ''
    );
    const [originDetailAddress, setOriginDetailAddress] = useState(
        quote.dispatch?.origin_detail_address || ''
    );
    const [destDetailAddress, setDestDetailAddress] = useState(
        quote.dispatch?.dest_detail_address || ''
    );
    const [vehicleInfo, setVehicleInfo] = useState(quote.dispatch?.vehicle_info || '');
    const [handlerTeam, setHandlerTeam] = useState(quote.dispatch?.handler_team || '');
    const [dispatchMemo, setDispatchMemo] = useState(quote.dispatch?.dispatch_memo || '');
    const [packingMaterials, setPackingMaterials] = useState<Record<string, number>>(
        quote.dispatch?.packing_materials || {}
    );

    const [adminReply, setAdminReply] = useState(quote.admin_reply || '');
    const [internalNote, setInternalNote] = useState(quote.internal_note || '');
    const [markAsQuoted, setMarkAsQuoted] = useState(
        quote.status === 'pending' || quote.status === 'reviewing'
    );

    const [photoCategory, setPhotoCategory] = useState<LogisticsPhotoCategory>('site_survey');
    const [photoCaption, setPhotoCaption] = useState('');
    const [uploadingPhotos, setUploadingPhotos] = useState(false);
    const [photoProgressText, setPhotoProgressText] = useState('');
    const [previewPhoto, setPreviewPhoto] = useState<{
        url: string;
        caption?: string;
        categoryLabel?: string;
        uploadedBy?: string;
        uploadedAt?: string;
    } | null>(null);

    useEffect(() => {
        if (!previewPhoto) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setPreviewPhoto(null);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [previewPhoto]);

    const [savingStatus, setSavingStatus] = useState(false);
    const [savingQuote, setSavingQuote] = useState(false);
    const [savingReply, setSavingReply] = useState(false);
    const [printMode, setPrintMode] = useState<'none' | 'quote' | 'workorder'>('none');
    const [settings, setSettings] = useState<{
        companyName?: string;
        businessNumber?: string;
        representative?: string;
        address?: string;
        phone?: string;
        email?: string;
    } | null>(null);

    const printDialogRef = useFocusTrap<HTMLDivElement>(printMode !== 'none', () => setPrintMode('none'));

    useEffect(() => {
        let active = true;
        getSettings()
            .then((res) => {
                if (active && res?.success && res.settings) {
                    setSettings(res.settings);
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    const liveTotals = useMemo(() => {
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
        const totalWithVat = subtotal + vat;
        const diffFromEstimated = totalWithVat - quote.estimated_quote.totalWithVat;
        return { subtotal, vat, totalWithVat, diffFromEstimated };
    }, [
        baseVehicleCost,
        laborCost,
        packagingCost,
        installCost,
        ladderCost,
        insuranceCost,
        customItems,
        extraAdjustment,
        quote.estimated_quote.totalWithVat,
    ]);

    const savedSupply = quote.final_quote?.subtotal ?? quote.estimated_quote.subtotal;
    const isQuoteDirtyForSettlement = liveTotals.subtotal !== savedSupply;

    const liveSettlement = useMemo(() => {
        const totalDirect =
            (Number(costLabor) || 0) +
            (Number(costFuel) || 0) +
            (Number(costLodging) || 0) +
            (Number(costMaterial) || 0) +
            (Number(costPartnerVeh) || 0) +
            (Number(costMisc) || 0);
        const netProfit = savedSupply - totalDirect;
        const draftNetProfit = liveTotals.subtotal - totalDirect;
        return { totalDirect, netProfit, draftNetProfit };
    }, [costLabor, costFuel, costLodging, costMaterial, costPartnerVeh, costMisc, savedSupply, liveTotals.subtotal]);

    const handleSaveMeta = async () => {
        setSavingMeta(true);
        const res = await updateLogisticsB2GAndMeta(quote._id, {
            customer_segment: customerSegment,
            service_package: servicePackage,
            needs_condition_report: needsConditionReport,
            is_rental_cost_only: isRentalCostOnly,
            b2g_docs: b2gDocs,
        });
        setSavingMeta(false);
        if (res.success && res.quote) {
            onQuoteUpdated(res.quote);
            toast.success('파이프라인 · B2G 행정서류 체크 내역이 DB에 저장되었습니다.');
        } else {
            toast.error(res.error || '저장에 실패했습니다.');
        }
    };

    const handleSaveCostSettlement = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingCost(true);
        const res = await updateLogisticsCostSettlement(quote._id, {
            labor_cost: costLabor,
            fuel_toll_cost: costFuel,
            lodging_meal_cost: costLodging,
            material_cost: costMaterial,
            partner_vehicle_cost: costPartnerVeh,
            misc_cost: costMisc,
            settled: costSettled,
            settlement_note: costNote,
        });
        setSavingCost(false);
        if (res.success && res.quote) {
            onQuoteUpdated(res.quote);
            toast.success('직접 실행원가 실비 정산 및 법인 순수익이 DB에 반영되었습니다.');
        } else {
            toast.error(res.error || '원가 정산 저장에 실패했습니다.');
        }
    };

    const handleStatusChange = async (nextStatus: LogisticsQuoteStatus) => {
        if (nextStatus === quote.status) return;
        if (nextStatus === 'cancelled' || nextStatus === 'completed') {
            const ok = await confirm({
                title:
                    nextStatus === 'cancelled'
                        ? '견적을 취소 상태로 변경할까요?'
                        : '작업을 완료 상태로 전환할까요?',
                message:
                    nextStatus === 'cancelled'
                        ? '취소로 변경하면 고객 전자서명 링크가 비활성화되며 취소 건으로 집계됩니다.'
                        : '작업 완료로 전환하면 매출 및 원가 정산 집계 대상에 확정 반영됩니다.',
                confirmText: nextStatus === 'cancelled' ? '취소 처리' : '완료 처리',
                cancelText: '돌아가기',
                danger: nextStatus === 'cancelled',
            });
            if (!ok) return;
        }
        setSavingStatus(true);
        const res = await updateLogisticsQuoteStatus(quote._id, nextStatus);
        setSavingStatus(false);
        if (res.success && res.quote) {
            onQuoteUpdated(res.quote);
            toast.success(`상태가 '${LOGISTICS_STATUS_META[nextStatus].label}'(으)로 변경되었습니다.`);
        } else {
            toast.error(res.error || '상태 변경에 실패했습니다.');
        }
    };

    const handleSaveFinalQuote = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingQuote(true);
        const res = await updateLogisticsFinalQuote(quote._id, {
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
                confirmed_date: confirmedDate,
                return_date: returnDate,
                origin_detail_address: originDetailAddress,
                dest_detail_address: destDetailAddress,
                vehicle_info: vehicleInfo,
                handler_team: handlerTeam,
                is_partner_vehicle: isPartnerVehicle,
                partner_company: partnerCompany,
                partner_driver_phone: partnerDriverPhone,
                dispatch_memo: dispatchMemo,
                packing_materials: packingMaterials,
            },
        });
        setSavingQuote(false);
        if (res.success && res.quote) {
            onQuoteUpdated(res.quote);
            toast.success('확정 견적·배차·자재 준비 내역이 DB에 저장되었습니다.');
        } else {
            toast.error(res.error || '확정 견적 저장에 실패했습니다.');
        }
    };

    const handleCopySignLink = async () => {
        let token = quote.sign_token;
        if (!token) {
            const res = await ensureLogisticsSignToken(quote._id);
            if (!res.success || !res.signToken) {
                toast.error(res.error || '전자계약 서명 링크 생성에 실패했습니다.');
                return;
            }
            token = res.signToken;
            if (res.quote) onQuoteUpdated(res.quote);
        }
        const url = `${window.location.origin}/logistics/sign/${token}`;
        try {
            await navigator.clipboard.writeText(url);
            toast.success('고객용 전자계약 서명 링크를 클립보드에 복사했습니다.');
        } catch {
            toast.error('클립보드 복사에 실패했습니다.');
        }
    };

    const handlePhotoUpload = async (
        e: React.ChangeEvent<HTMLInputElement>,
        source: 'camera' | 'file'
    ) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const targets = files.slice(0, 6);
        setUploadingPhotos(true);
        let uploadedCount = 0;
        let totalCompressedKB = 0;
        let latestQuote: SerializedLogisticsQuote | null = null;

        try {
            for (let i = 0; i < targets.length; i += 1) {
                const file = targets[i];
                setPhotoProgressText(
                    targets.length > 1
                        ? `WebP 압축 중 (${i + 1}/${targets.length})...`
                        : 'WebP 압축 중...'
                );
                const { downloadURL, compressedSize } = await uploadImageAsWebP(file, 'logistics', {
                    maxSizeMB: 0.8,
                    maxWidthOrHeight: 1600,
                    initialQuality: 0.82,
                });
                const defaultCaption =
                    source === 'camera'
                        ? `현장 촬영 (${new Date().toLocaleDateString('ko-KR')})`
                        : undefined;
                const res = await addLogisticsSitePhoto(quote._id, {
                    url: downloadURL,
                    category: photoCategory,
                    caption: photoCaption.trim() || defaultCaption,
                });
                if (res.success && res.quote) {
                    latestQuote = res.quote;
                    uploadedCount += 1;
                    totalCompressedKB += Math.max(1, Math.round(compressedSize / 1024));
                } else {
                    deleteStorageFileByUrl(downloadURL).catch(() => {});
                    toast.error(res.error || '사진 등록에 실패했습니다.');
                }
            }
            if (latestQuote) {
                onQuoteUpdated(latestQuote);
                setPhotoCaption('');
                toast.success(
                    `${uploadedCount}장의 사진이 WebP(총 ${totalCompressedKB}KB)로 최적화되어 저장되었습니다.`
                );
            }
        } catch (err) {
            console.error(err);
            toast.error(err instanceof Error ? err.message : '사진 업로드에 실패했습니다.');
        } finally {
            setUploadingPhotos(false);
            setPhotoProgressText('');
            e.target.value = '';
        }
    };

    const handleDeletePhoto = async (url: string) => {
        const ok = await confirm({
            title: '현장·작품 사진 삭제',
            message: '선택한 사진을 DB 및 이미지 서버에서 영구 삭제하시겠습니까?',
            confirmText: '삭제',
            danger: true,
        });
        if (!ok) return;
        const res = await removeLogisticsSitePhoto(quote._id, url);
        if (res.success && res.quote) {
            await deleteStorageFileByUrl(res.deletedUrl || url);
            onQuoteUpdated(res.quote);
            toast.success('사진이 DB 및 이미지 서버에서 삭제되었습니다.');
        } else {
            toast.error(res.error || '사진 삭제에 실패했습니다.');
        }
    };

    const handleGenerateReplyTemplate = async () => {
        const companyName = settings?.companyName || '(주)아츠팩토리';
        const companyPhone = consultPhone || settings?.phone || '062-224-0801';
        const scheduleText = confirmedDate || quote.desired_schedule_date || '협의 후 확정';
        const returnLine = returnDate ? `\n- 예정 철수일: ${returnDate}` : '';
        const surveyNotice = quote.requires_site_survey
            ? '\n※ 대형·설치 미술품이 포함되어 있어 배차 전 현장 실측 일정을 별도 조율드리겠습니다.'
            : '';
        const adjustmentLine =
            extraAdjustment !== 0
                ? `\n- 조정 항목: ${extraAdjustment > 0 ? '+' : ''}₩${extraAdjustment.toLocaleString()} (${adjustmentNote || '현장 협의 반영'})`
                : '';

        let token = quote.sign_token;
        if (!token) {
            const res = await ensureLogisticsSignToken(quote._id);
            if (res.success && res.signToken) {
                token = res.signToken;
                if (res.quote) onQuoteUpdated(res.quote);
            }
        }
        const signUrlLine = token
            ? `\n\n■ 비대면 확정 견적 확인 및 전자계약 서명 링크\n${window.location.origin}/logistics/sign/${token}`
            : '';

        const template = `안녕하세요, ${quote.organization} ${quote.name} 담당자님.
${companyName} 아트물류 전담팀입니다.

접수해주신 아트물류 견적 요청(${quote.quote_number})을 검토하여 아래와 같이 확정 견적을 안내드립니다.

■ 운송 및 작업 개요
- 운송 구간: ${REGION_LABELS[quote.origin_region]} ➔ ${REGION_LABELS[quote.dest_region]} (${TRIP_TYPE_LABELS[quote.trip_type]})
- 대상 작품: 총 ${quote.total_pieces}점 (작품 평가액 합계 ₩${quote.total_value_krw.toLocaleString()})
- 배정 차량 및 인력: ${recommendedTruck} / 전문 핸들러 ${handlersCount}인 1조
- 예정 반입일: ${scheduleText}${returnLine}${vehicleInfo ? `\n- 배정 차량 정보: ${vehicleInfo}` : ''}${handlerTeam ? `\n- 담당 팀: ${handlerTeam}` : ''}

■ 확정 견적 금액
- 공급가액: ₩${liveTotals.subtotal.toLocaleString()}
- 부가가치세(10%): ₩${liveTotals.vat.toLocaleString()}
- 총 확정 금액(VAT 포함): ₩${liveTotals.totalWithVat.toLocaleString()}${adjustmentLine}${surveyNotice}${signUrlLine}

위 링크에서 확정 견적서 확인 및 전자서명을 완료하시면 배차가 즉시 확정됩니다. 문의 사항은 회신 또는 유선(${companyPhone})으로 연락 부탁드립니다.
감사합니다.`;

        setAdminReply(template);
        toast.info('전자서명 링크가 포함된 표준 답변 초안을 생성했습니다.');
    };

    const handleSaveReply = async (e: React.FormEvent) => {
        e.preventDefault();
        setSavingReply(true);
        const res = await saveLogisticsAdminReply(quote._id, {
            admin_reply: adminReply,
            internal_note: internalNote,
            markAsQuoted,
        });
        setSavingReply(false);
        if (res.success && res.quote) {
            onQuoteUpdated(res.quote);
            toast.success('답변 및 내부 메모가 DB에 저장되었습니다.');
        } else {
            toast.error(res.error || '답변 저장에 실패했습니다.');
        }
    };

    const handleCopyReply = async () => {
        if (!adminReply.trim()) {
            toast.error('복사할 답변 내용이 없습니다.');
            return;
        }
        try {
            await navigator.clipboard.writeText(adminReply);
            toast.success('답변 텍스트를 클립보드에 복사했습니다.');
        } catch {
            toast.error('클립보드 복사에 실패했습니다.');
        }
    };

    const handleDelete = async () => {
        const ok = await confirm({
            title: '물류 견적 삭제',
            message: `견적번호 ${quote.quote_number} (${quote.organization}) 내역과 첨부된 이미지 서버 사진을 영구 삭제하시겠습니까?`,
            confirmText: '영구 삭제',
            danger: true,
        });
        if (!ok) return;
        const res = await deleteLogisticsQuote(quote._id);
        if (res.success) {
            if (Array.isArray(res.deletedFileUrls) && res.deletedFileUrls.length > 0) {
                await Promise.allSettled(res.deletedFileUrls.map((u) => deleteStorageFileByUrl(u)));
            }
            toast.success('물류 견적 및 관련 첨부 파일이 삭제되었습니다.');
            onQuoteDeleted(quote._id);
        } else {
            toast.error(res.error || '삭제에 실패했습니다.');
        }
    };

    const mailtoHref = `mailto:${encodeURIComponent(quote.email)}?subject=${encodeURIComponent(
        `[아츠팩토리 아트물류] 확정 견적서 안내 (${quote.quote_number})`
    )}&body=${encodeURIComponent(adminReply || '')}`;

    const todayStr = new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(new Date());

    return (
        <div className="space-y-8 animate-in fade-in duration-300">
            {/* Top Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
                <div className="flex items-center gap-4">
                    <button
                        type="button"
                        onClick={onBack}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-black hover:text-white text-gray-800 text-xs font-bold transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        목록으로
                    </button>
                    <div>
                        <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono text-sm font-black text-black">{quote.quote_number}</span>
                            <span
                                className={`px-2.5 py-0.5 rounded-full text-xs font-bold border ${LOGISTICS_STATUS_META[quote.status].badgeClass}`}
                            >
                                {LOGISTICS_STATUS_META[quote.status].label}
                            </span>
                            {quote.intake_type && (
                                <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-xs font-bold border border-gray-200">
                                    {INTAKE_TYPE_LABELS[quote.intake_type]} 접수
                                </span>
                            )}
                            {quote.site_photos && quote.site_photos.length > 0 && (
                                <a
                                    href="#admin-photo-manager"
                                    className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-[#F4F1EE] text-[#121212] border border-[#C5A059]/40 hover:bg-[#C5A059]/20 transition-colors"
                                >
                                    <Camera className="w-3.5 h-3.5 text-[#C5A059]" />
                                    첨부 사진 {quote.site_photos.length}장
                                </a>
                            )}
                            {quote.requires_site_survey && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-100 text-amber-800 border border-amber-300">
                                    <AlertTriangle className="w-3.5 h-3.5" />
                                    현장 실사 필요
                                </span>
                            )}
                            {quote.final_quote && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                    <CheckCircle2 className="w-3.5 h-3.5" />
                                    확정 견적 저장됨
                                </span>
                            )}
                            {quote.contract?.signed_at && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-600 text-white">
                                    <FileSignature className="w-3.5 h-3.5" />
                                    전자계약 서명 완료
                                </span>
                            )}
                        </div>
                        <p className="text-xs text-gray-600 mt-1">
                            접수일: {new Date(quote.createdAt).toLocaleString('ko-KR')}
                            {quote.replied_at && ` · 최근 답변: ${new Date(quote.replied_at).toLocaleString('ko-KR')}`}
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                    {onOpenSurvey && (
                        <button
                            type="button"
                            onClick={() => onOpenSurvey(quote._id)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-amber-50 hover:bg-amber-600 text-amber-900 hover:text-white text-xs font-bold transition-colors"
                        >
                            <Ruler className="w-4 h-4" />
                            현장 실사 견적표
                        </button>
                    )}
                    <button
                        type="button"
                        onClick={handleCopySignLink}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-[#F4F1EE] hover:bg-[#e5dfd8] text-[#121212] text-xs font-bold transition-colors"
                    >
                        <Link2 className="w-4 h-4 text-[#C5A059]" />
                        전자서명 링크 복사
                    </button>
                    <button
                        type="button"
                        onClick={() => setPrintMode('workorder')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-indigo-50 hover:bg-indigo-600 text-indigo-700 hover:text-white text-xs font-bold transition-colors"
                    >
                        <ClipboardList className="w-4 h-4" />
                        현장 작업지시서
                    </button>
                    <button
                        type="button"
                        onClick={() => setPrintMode('quote')}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors"
                    >
                        <Printer className="w-4 h-4" />
                        확정 견적서 PDF
                    </button>
                    <button
                        type="button"
                        onClick={handleDelete}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-red-50 hover:bg-red-600 text-red-600 hover:text-white text-xs font-bold transition-colors"
                    >
                        <Trash2 className="w-4 h-4" />
                        삭제
                    </button>
                </div>
            </div>

            {/* 7-Stage Status Workflow Bar */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                <div className="flex items-center justify-between">
                    <h3 className="text-xs font-black uppercase tracking-widest text-gray-600">
                        진행 상태 변경 (즉시 DB 반영)
                    </h3>
                    {savingStatus && <span className="text-xs font-bold text-[#C5A059]">저장 중...</span>}
                </div>
                <div className="flex flex-wrap gap-2">
                    {ORDERED_STATUSES.map((st) => {
                        const meta = LOGISTICS_STATUS_META[st];
                        const isActive = quote.status === st;
                        return (
                            <button
                                key={st}
                                type="button"
                                disabled={savingStatus}
                                onClick={() => handleStatusChange(st)}
                                className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all ${
                                    isActive
                                        ? `${meta.activeClass} shadow-sm`
                                        : 'bg-gray-50 text-gray-700 border-gray-200 hover:bg-gray-100'
                                }`}
                            >
                                {meta.label}
                            </button>
                        );
                    })}
                </div>
                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-gray-100 text-[11px]">
                    <span className="font-bold text-gray-500">섹션 바로가기:</span>
                    <a href="#admin-photo-manager" className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-black hover:text-white font-bold text-gray-700 transition-colors">
                        첨부 사진 ({quote.site_photos?.length || 0})
                    </a>
                    <a href="#section-manifest-table" className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-black hover:text-white font-bold text-gray-700 transition-colors">
                        실측·작품명세
                    </a>
                    <a href="#section-quote-dispatch" className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-black hover:text-white font-bold text-gray-700 transition-colors">
                        확정견적·배차
                    </a>
                    <a href="#section-cost-settlement" className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-black hover:text-white font-bold text-gray-700 transition-colors">
                        원가정산
                    </a>
                    <a href="#section-admin-reply" className="px-2.5 py-1 rounded-lg bg-gray-100 hover:bg-black hover:text-white font-bold text-gray-700 transition-colors">
                        고객답변·이력
                    </a>
                </div>
            </div>

            {/* Client & Route Summary (상담 파악 최우선 영역) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                    <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                        <h3 className="text-sm font-black text-black">
                            신청 기관 및 담당자 정보
                        </h3>
                        {quote.intake_type && (
                            <span className="px-2.5 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-bold">
                                {INTAKE_TYPE_LABELS[quote.intake_type]}
                            </span>
                        )}
                    </div>
                    <div className="grid grid-cols-2 gap-4 text-xs sm:text-sm">
                        <div>
                            <span className="text-xs text-gray-500 block">기관 / 기업명</span>
                            <span className="font-bold text-black">{quote.organization}</span>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">담당자</span>
                            <span className="font-bold text-black">{quote.name}</span>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">연락처</span>
                            <a href={`tel:${quote.phone}`} className="font-bold text-black hover:underline">
                                {quote.phone}
                            </a>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">이메일</span>
                            {quote.email ? (
                                <a href={`mailto:${quote.email}`} className="font-bold text-black hover:underline break-all">
                                    {quote.email}
                                </a>
                            ) : (
                                <span className="text-gray-400">미입력</span>
                            )}
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">희망 반입일 / 철수일</span>
                            <span className="font-bold text-black">
                                {quote.desired_schedule_date || '협의 필요'}
                                {quote.desired_return_date ? ` ~ ${quote.desired_return_date}` : ''}
                            </span>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">회원 연동</span>
                            <span className="font-bold text-gray-700">
                                {quote.user_id ? '로그인 회원 (알림 발송 가능)' : '비회원 접수'}
                            </span>
                        </div>
                    </div>
                    {quote.memo && (
                        <div className="p-4 rounded-2xl bg-[#F4F1EE]/70 border border-[#C5A059]/30 text-xs text-gray-900 whitespace-pre-wrap leading-relaxed">
                            <span className="font-black text-[#8f6f2e] block mb-1">고객 추가 요청사항</span>
                            {quote.memo}
                        </div>
                    )}
                </div>

                <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                    <h3 className="text-sm font-black text-black border-b border-gray-100 pb-3">
                        운송 구간 및 선택 옵션
                    </h3>
                    <div className="grid grid-cols-2 gap-4 text-xs sm:text-sm">
                        <div className="col-span-2 p-3.5 rounded-2xl bg-[#F4F1EE]/60 border border-gray-200">
                            <span className="text-xs text-gray-600 block mb-1">운송 경로</span>
                            <p className="font-bold text-black">
                                {REGION_LABELS[quote.origin_region]} ({ELEVATOR_LABELS[quote.origin_elevator]}) ➔{' '}
                                {REGION_LABELS[quote.dest_region]} ({ELEVATOR_LABELS[quote.dest_elevator]})
                            </p>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">운송 유형</span>
                            <span className="font-bold text-black">{TRIP_TYPE_LABELS[quote.trip_type]}</span>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">사다리차 장비</span>
                            <span className="font-bold text-black">{quote.ladder_truck ? '필요 (포함)' : '미사용'}</span>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">특수 포장</span>
                            <span className="font-bold text-black">{PACKAGING_LABELS[quote.packaging]}</span>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">전시장 설치</span>
                            <span className="font-bold text-black">{INSTALLATION_LABELS[quote.installation]}</span>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">동산물류 적하보험</span>
                            <span className="font-bold text-black">
                                {quote.insurance_enabled ? '가입 (평가액 특약)' : '미가입'}
                            </span>
                        </div>
                        <div>
                            <span className="text-xs text-gray-500 block">총 수량 / 평가액</span>
                            <span className="font-bold text-black">
                                {quote.total_pieces}점 · ₩{quote.total_value_krw.toLocaleString()}
                            </span>
                        </div>
                    </div>
                </div>
            </div>

            {/* 고객 · 현장 첨부 사진 통합 관리 영역 (상담 파악 동선 상단 단일화) */}
            <div
                id="admin-photo-manager"
                className="bg-white p-6 rounded-3xl border border-[#C5A059]/30 shadow-sm space-y-4"
            >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div>
                        <h3 className="text-sm font-black text-black flex items-center gap-2">
                            <Camera className="w-4 h-4 text-[#C5A059]" />
                            고객 · 현장 첨부 사진 관리 ({quote.site_photos?.length || 0}장)
                        </h3>
                        <p className="text-[11px] text-gray-600 mt-0.5">
                            사진을 클릭하면 크게 확대해 확인할 수 있으며, 추가 업로드 시 WebP 경량 압축 후 작업지시서에도 자동 반영됩니다.
                        </p>
                    </div>
                </div>

                <div className="flex flex-wrap items-end gap-3 p-3.5 rounded-2xl bg-gray-50 border border-gray-200">
                    <div>
                        <label htmlFor="photo-cat" className="text-[11px] font-bold text-gray-700 block mb-1">
                            사진 구분
                        </label>
                        <select
                            id="photo-cat"
                            value={photoCategory}
                            onChange={(e) => setPhotoCategory(e.target.value as LogisticsPhotoCategory)}
                            className="px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs font-bold text-gray-800"
                        >
                            {Object.entries(PHOTO_CATEGORY_LABELS).map(([k, label]) => (
                                <option key={k} value={k}>
                                    {label}
                                </option>
                            ))}
                        </select>
                    </div>
                    <div className="flex-1 min-w-[200px]">
                        <label htmlFor="photo-caption" className="text-[11px] font-bold text-gray-700 block mb-1">
                            사진 설명 (선택)
                        </label>
                        <input
                            id="photo-caption"
                            type="text"
                            value={photoCaption}
                            onChange={(e) => setPhotoCaption(e.target.value)}
                            placeholder="예: 2층 승강기 문폭 95cm 실측 / 상차 전 프레임 모서리 확인"
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                        <label
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold cursor-pointer transition-colors ${
                                uploadingPhotos ? 'opacity-60 pointer-events-none' : ''
                            }`}
                            title="모바일에서 후면 카메라를 즉시 실행해 촬영하며 WebP로 자동 압축됩니다"
                        >
                            <Camera className="w-4 h-4 text-[#C5A059]" />
                            {uploadingPhotos ? photoProgressText || 'WebP 압축 중...' : '사진 촬영'}
                            <input
                                type="file"
                                accept="image/*"
                                capture="environment"
                                disabled={uploadingPhotos}
                                onChange={(e) => handlePhotoUpload(e, 'camera')}
                                className="hidden"
                            />
                        </label>
                        <label
                            className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-300 hover:border-black text-black text-xs font-bold cursor-pointer transition-colors ${
                                uploadingPhotos ? 'opacity-60 pointer-events-none' : ''
                            }`}
                            title="앨범 또는 폴더에서 여러 장을 선택해 WebP로 자동 압축 업로드합니다"
                        >
                            <ImagePlus className="w-4 h-4 text-[#C5A059]" />
                            파일 선택 (WebP)
                            <input
                                type="file"
                                accept="image/*"
                                multiple
                                disabled={uploadingPhotos}
                                onChange={(e) => handlePhotoUpload(e, 'file')}
                                className="hidden"
                            />
                        </label>
                    </div>
                </div>

                {!quote.site_photos || quote.site_photos.length === 0 ? (
                    <p className="text-xs text-gray-500 text-center py-4">
                        등록된 고객 또는 현장 실사 사진이 없습니다.
                    </p>
                ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
                        {quote.site_photos.map((photo, idx) => (
                            <div
                                key={`top-${photo.url}-${idx}`}
                                className="rounded-2xl border border-gray-200 overflow-hidden bg-white group hover:border-[#C5A059] transition-colors"
                            >
                                <button
                                    type="button"
                                    onClick={() =>
                                        setPreviewPhoto({
                                            url: photo.url,
                                            caption: photo.caption,
                                            categoryLabel: PHOTO_CATEGORY_LABELS[photo.category],
                                            uploadedBy: photo.uploadedBy,
                                            uploadedAt: photo.uploadedAt,
                                        })
                                    }
                                    className="block w-full text-left focus:outline-none"
                                    title="클릭하여 크게 보기"
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={photo.url}
                                        alt={photo.caption || PHOTO_CATEGORY_LABELS[photo.category]}
                                        className="w-full h-32 object-cover group-hover:scale-105 transition-transform duration-300"
                                    />
                                </button>
                                <div className="p-2.5 space-y-1">
                                    <div className="flex items-center justify-between gap-1">
                                        <span className="px-2 py-0.5 rounded-full bg-[#F4F1EE] text-gray-800 text-[10px] font-bold truncate">
                                            {PHOTO_CATEGORY_LABELS[photo.category]}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => handleDeletePhoto(photo.url)}
                                            aria-label="사진 삭제"
                                            className="p-1 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                    {photo.caption && (
                                        <p className="text-[11px] font-bold text-gray-800 line-clamp-1" title={photo.caption}>
                                            {photo.caption}
                                        </p>
                                    )}
                                    <p className="text-[10px] text-gray-500 truncate">
                                        {photo.uploadedBy || '담당자'} ·{' '}
                                        {new Date(photo.uploadedAt).toLocaleDateString('ko-KR')}
                                    </p>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </div>

            {/* 현장 동선 실측 데이터 카드 (저장된 실측치가 있는 경우 즉시 표시) */}
            {quote.site_survey &&
                (quote.site_survey.origin_floor ||
                    quote.site_survey.origin_ev_width_cm ||
                    quote.site_survey.origin_door_width_cm ||
                    quote.site_survey.dest_floor ||
                    quote.site_survey.dest_ev_width_cm ||
                    quote.site_survey.dest_door_width_cm ||
                    quote.site_survey.dest_wall_type ||
                    quote.site_survey.survey_memo) && (
                    <div
                        id="section-manifest"
                        className="bg-white p-6 rounded-3xl border border-amber-200 shadow-sm space-y-4"
                    >
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                            <h3 className="text-sm font-black text-black flex items-center gap-2">
                                <Ruler className="w-4 h-4 text-[#C5A059]" />
                                현장 동선 실측 데이터 (E/V · 출입문 · 벽면)
                            </h3>
                            <span className="text-xs text-gray-500">
                                {quote.site_survey.surveyed_at ? `실사일: ${quote.site_survey.surveyed_at}` : ''}
                                {quote.site_survey.surveyed_by ? ` · 담당: ${quote.site_survey.surveyed_by}` : ''}
                            </span>
                        </div>
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                            <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-1.5">
                                <p className="font-black text-black">출발지 실측</p>
                                <p className="text-gray-700">
                                    층수: <strong>{quote.site_survey.origin_floor || '-'}</strong> · E/V(폭×깊이×높이):{' '}
                                    <strong>
                                        {quote.site_survey.origin_ev_width_cm || '-'}×
                                        {quote.site_survey.origin_ev_depth_cm || '-'}×
                                        {quote.site_survey.origin_ev_height_cm || '-'}cm
                                    </strong>
                                </p>
                                <p className="text-gray-700">
                                    적재중량: <strong>{quote.site_survey.origin_ev_load_kg ? `${quote.site_survey.origin_ev_load_kg}kg` : '-'}</strong> ·
                                    출입문 폭: <strong>{quote.site_survey.origin_door_width_cm ? `${quote.site_survey.origin_door_width_cm}cm` : '-'}</strong> ·
                                    하역고: <strong>{quote.site_survey.origin_dock_height_m ? `${quote.site_survey.origin_dock_height_m}m` : '-'}</strong>
                                </p>
                                {quote.site_survey.origin_stair_note && (
                                    <p className="text-gray-600">동선 메모: {quote.site_survey.origin_stair_note}</p>
                                )}
                            </div>
                            <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-1.5">
                                <p className="font-black text-black">도착지 실측</p>
                                <p className="text-gray-700">
                                    층수: <strong>{quote.site_survey.dest_floor || '-'}</strong> · E/V(폭×깊이×높이):{' '}
                                    <strong>
                                        {quote.site_survey.dest_ev_width_cm || '-'}×
                                        {quote.site_survey.dest_ev_depth_cm || '-'}×
                                        {quote.site_survey.dest_ev_height_cm || '-'}cm
                                    </strong>
                                </p>
                                <p className="text-gray-700">
                                    적재중량: <strong>{quote.site_survey.dest_ev_load_kg ? `${quote.site_survey.dest_ev_load_kg}kg` : '-'}</strong> ·
                                    출입문 폭: <strong>{quote.site_survey.dest_door_width_cm ? `${quote.site_survey.dest_door_width_cm}cm` : '-'}</strong> ·
                                    설치 벽면: <strong>{quote.site_survey.dest_wall_type ? WALL_TYPE_LABELS[quote.site_survey.dest_wall_type] : '-'}</strong>
                                </p>
                                {quote.site_survey.dest_stair_note && (
                                    <p className="text-gray-600">동선 메모: {quote.site_survey.dest_stair_note}</p>
                                )}
                            </div>
                        </div>
                        {(quote.site_survey.night_or_weekend || quote.site_survey.overnight_trip || quote.site_survey.survey_memo) && (
                            <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 space-y-1">
                                <div className="flex flex-wrap gap-2">
                                    {quote.site_survey.night_or_weekend && (
                                        <span className="px-2 py-0.5 rounded-full bg-amber-200/80 font-bold">야간·주말 작업</span>
                                    )}
                                    {quote.site_survey.overnight_trip && (
                                        <span className="px-2 py-0.5 rounded-full bg-amber-200/80 font-bold">1박 2일 출장</span>
                                    )}
                                    {quote.site_survey.partner_vehicle_needed && (
                                        <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">협력 용차 필요</span>
                                    )}
                                </div>
                                {quote.site_survey.survey_memo && (
                                    <p className="whitespace-pre-wrap">{quote.site_survey.survey_memo}</p>
                                )}
                            </div>
                        )}
                    </div>
                )}

            {/* Artwork Manifest Table (or Quick Consult Survey Prompt) */}
            <div id="section-manifest-table" className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-black text-black">
                        운송 대상 작품 명세 ({quote.artworks.length}개 품목 · 총 {quote.total_pieces}점)
                    </h3>
                    <span className="text-xs font-bold text-gray-600">
                        평가액 합계: ₩{quote.total_value_krw.toLocaleString()}
                    </span>
                </div>
                {quote.artworks.length === 0 ? (
                    <div className="p-5 rounded-2xl bg-[#F4F1EE]/60 border border-dashed border-[#C5A059]/50 flex flex-wrap items-center justify-between gap-4">
                        <div className="space-y-1">
                            <p className="text-xs sm:text-sm font-bold text-black">
                                간편 상담으로 접수된 건(예상 {quote.total_pieces}점)으로, 세부 작품 규격이 아직 등록되지 않았습니다.
                            </p>
                            <p className="text-xs text-gray-600">
                                상단의 고객 요청 메모와 첨부 사진을 확인하신 뒤 현장 실사 견적표에서 작품별 치수·액자 재질을 입력해 주세요.
                            </p>
                        </div>
                        {onOpenSurvey && (
                            <button
                                type="button"
                                onClick={() => onOpenSurvey(quote._id)}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors shrink-0"
                            >
                                <Ruler className="w-4 h-4" />
                                현장 실사 견적표에서 작품 입력
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="overflow-x-auto border border-gray-200 rounded-2xl">
                        <table className="w-full text-xs text-left">
                            <thead className="bg-gray-50 text-gray-600 font-bold border-b border-gray-200">
                                <tr>
                                    <th className="p-3 text-center w-12">No.</th>
                                    <th className="p-3">작품명 · 사진</th>
                                    <th className="p-3">유형</th>
                                    <th className="p-3">규격 / 실측 치수</th>
                                    <th className="p-3 text-center">수량</th>
                                    <th className="p-3 text-right">평가액</th>
                                    <th className="p-3">비고 / 특이사항</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {quote.artworks.map((a, idx) => (
                                    <tr key={a.id || idx} className="hover:bg-gray-50/70">
                                        <td className="p-3 text-center text-gray-500 font-mono">{idx + 1}</td>
                                        <td className="p-3">
                                            <span className="font-bold text-black block">{a.title}</span>
                                            {a.photos && a.photos.length > 0 && (
                                                <div className="flex flex-wrap gap-1.5 mt-1.5">
                                                    {a.photos.map((url, pIdx) => (
                                                        <button
                                                            key={`${url}-${pIdx}`}
                                                            type="button"
                                                            onClick={() =>
                                                                setPreviewPhoto({
                                                                    url,
                                                                    caption: `[작품 #${idx + 1}] ${a.title}`,
                                                                    categoryLabel: '작품 사진',
                                                                })
                                                            }
                                                            title="클릭하여 크게 보기"
                                                            className="block w-11 h-11 rounded-lg overflow-hidden border border-gray-200 hover:border-[#C5A059] transition-colors shrink-0"
                                                        >
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={url}
                                                                alt={`${a.title} 사진 ${pIdx + 1}`}
                                                                className="w-full h-full object-cover"
                                                            />
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </td>
                                        <td className="p-3 text-gray-700">
                                            <span className="block">{ART_TYPE_LABELS[a.type] || a.type}</span>
                                            {a.frameMaterial && a.frameMaterial !== 'none' && (
                                                <span className="inline-block mt-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold">
                                                    {FRAME_MATERIAL_LABELS[a.frameMaterial]}
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-3 font-mono text-gray-700">
                                            {a.type === 'painting'
                                                ? `${a.sizeTier}호 (${a.width || '-'}×${a.height || '-'}${a.depth ? `×${a.depth}` : ''}cm)`
                                                : a.type === 'installation'
                                                ? '현장 실측 필요'
                                                : `${a.width || '-'}×${a.height || '-'}${a.depth ? `×${a.depth}` : ''}cm`}
                                        </td>
                                        <td className="p-3 text-center font-bold">{a.quantity}점</td>
                                        <td className="p-3 text-right font-mono">
                                            ₩{((a.declaredValue || 0) * 10000).toLocaleString()}
                                        </td>
                                        <td className="p-3 text-gray-600">
                                            {a.weight ? `중량 ${a.weight}kg ` : ''}
                                            {a.details || '-'}
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Final Quote Adjustment + Dispatch Form */}
            <form
                id="section-quote-dispatch"
                onSubmit={handleSaveFinalQuote}
                className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-6"
            >
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-4">
                    <div>
                        <h3 className="text-base font-black text-black flex items-center gap-2">
                            <Truck className="w-5 h-5 text-[#C5A059]" />
                            확정 견적 조정 및 배차 정보 입력
                        </h3>
                        <p className="text-xs text-gray-600 mt-1">
                            고객 자동 산출 견적(₩{quote.estimated_quote.totalWithVat.toLocaleString()})을 기준으로 실사·할인·추가비용을 반영하여 DB에 확정 저장합니다.
                        </p>
                    </div>
                    <div className="text-right">
                        <span className="text-xs text-gray-500 block">최종 확정 예상 총액 (VAT 포함)</span>
                        <span className="text-2xl font-black font-mono text-black">
                            ₩{liveTotals.totalWithVat.toLocaleString()}
                        </span>
                        {liveTotals.diffFromEstimated !== 0 && (
                            <span
                                className={`block text-xs font-bold ${
                                    liveTotals.diffFromEstimated > 0 ? 'text-red-600' : 'text-emerald-600'
                                }`}
                            >
                                (초기 견적 대비 {liveTotals.diffFromEstimated > 0 ? '+' : ''}
                                ₩{liveTotals.diffFromEstimated.toLocaleString()})
                            </span>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="sm:col-span-2">
                        <label htmlFor="fq-truck" className="text-xs font-bold text-gray-700 block mb-1">
                            배정 차량 규격
                        </label>
                        <input
                            id="fq-truck"
                            type="text"
                            value={recommendedTruck}
                            onChange={(e) => setRecommendedTruck(e.target.value)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>
                    <div>
                        <label htmlFor="fq-handlers" className="text-xs font-bold text-gray-700 block mb-1">
                            투입 핸들러 인원 (명)
                        </label>
                        <input
                            id="fq-handlers"
                            type="number"
                            min={1}
                            max={20}
                            value={handlersCount}
                            onChange={(e) => setHandlersCount(Number(e.target.value) || 1)}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono font-bold focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>
                    <div>
                        <label htmlFor="fq-vehicle-cost" className="text-xs font-bold text-gray-700 block mb-1">
                            특수차량 운임 (원)
                        </label>
                        <CurrencyInput
                            id="fq-vehicle-cost"
                            value={baseVehicleCost}
                            onChange={setBaseVehicleCost}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono font-bold focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>

                    <div>
                        <label htmlFor="fq-labor-cost" className="text-xs font-bold text-gray-700 block mb-1">
                            전문 핸들러 인건비 (원)
                        </label>
                        <CurrencyInput
                            id="fq-labor-cost"
                            value={laborCost}
                            onChange={setLaborCost}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono font-bold focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>
                    <div>
                        <label htmlFor="fq-pkg-cost" className="text-xs font-bold text-gray-700 block mb-1">
                            특수 포장비 (원)
                        </label>
                        <CurrencyInput
                            id="fq-pkg-cost"
                            value={packagingCost}
                            onChange={setPackagingCost}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono font-bold focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>
                    <div>
                        <label htmlFor="fq-inst-cost" className="text-xs font-bold text-gray-700 block mb-1">
                            전시장 설치비 (원)
                        </label>
                        <CurrencyInput
                            id="fq-inst-cost"
                            value={installCost}
                            onChange={setInstallCost}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono font-bold focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>
                    <div>
                        <label htmlFor="fq-ladder-cost" className="text-xs font-bold text-gray-700 block mb-1">
                            사다리차 장비비 (원)
                        </label>
                        <CurrencyInput
                            id="fq-ladder-cost"
                            value={ladderCost}
                            onChange={setLadderCost}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono font-bold focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>

                    <div>
                        <label htmlFor="fq-ins-cost" className="text-xs font-bold text-gray-700 block mb-1">
                            동산물류 적하보험료 (원)
                        </label>
                        <CurrencyInput
                            id="fq-ins-cost"
                            value={insuranceCost}
                            onChange={setInsuranceCost}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono font-bold focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>
                    <div>
                        <label htmlFor="fq-extra" className="text-xs font-bold text-gray-700 block mb-1">
                            추가 조정 / 할인 (원, 음수=할인)
                        </label>
                        <CurrencyInput
                            id="fq-extra"
                            allowNegative
                            value={extraAdjustment}
                            onChange={setExtraAdjustment}
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-mono font-bold focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>
                    <div className="sm:col-span-2">
                        <label htmlFor="fq-extra-note" className="text-xs font-bold text-gray-700 block mb-1">
                            조정 사유 (견적서 인쇄 반영)
                        </label>
                        <input
                            id="fq-extra-note"
                            type="text"
                            value={adjustmentNote}
                            onChange={(e) => setAdjustmentNote(e.target.value)}
                            placeholder="예: 국공립 미술관 협력 할인 / 야간 작업 할증"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>
                </div>

                {/* Custom Flexible Line Items inside Final Quote */}
                <div className="p-4 rounded-2xl bg-[#F4F1EE]/60 border border-gray-200 space-y-3">
                    <div className="flex items-center justify-between">
                        <span className="text-xs font-black text-black">
                            자유 견적 항목 (1박2일 출장비 · 협력 무진동 용차 · 특수 크레인 등 자유 추가)
                        </span>
                        <button
                            type="button"
                            onClick={() =>
                                setCustomItems((prev) => [
                                    ...prev,
                                    { id: `custom-${Date.now()}`, label: '', quantity: 1, unitPrice: 0, amount: 0, note: '' },
                                ])
                            }
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-black text-white text-xs font-bold hover:bg-[#C5A059] hover:text-black"
                        >
                            <Plus className="w-3.5 h-3.5" />
                            자유 항목 추가
                        </button>
                    </div>
                    {customItems.length > 0 && (
                        <div className="space-y-2">
                            {customItems.map((ci) => (
                                <div key={ci.id} className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center text-xs">
                                    <input
                                        type="text"
                                        value={ci.label}
                                        onChange={(e) =>
                                            setCustomItems((prev) =>
                                                prev.map((x) => (x.id === ci.id ? { ...x, label: e.target.value } : x))
                                            )
                                        }
                                        placeholder="항목명"
                                        className="sm:col-span-4 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-bold"
                                    />
                                    <input
                                        type="number"
                                        min={1}
                                        value={ci.quantity}
                                        onChange={(e) => {
                                            const qVal = Math.max(1, Number(e.target.value) || 1);
                                            setCustomItems((prev) =>
                                                prev.map((x) =>
                                                    x.id === ci.id ? { ...x, quantity: qVal, amount: qVal * x.unitPrice } : x
                                                )
                                            );
                                        }}
                                        className="sm:col-span-1 px-2 py-1.5 rounded-lg border border-gray-200 bg-white font-mono"
                                    />
                                    <CurrencyInput
                                        allowNegative
                                        value={ci.unitPrice}
                                        onChange={(uVal) => {
                                            setCustomItems((prev) =>
                                                prev.map((x) =>
                                                    x.id === ci.id ? { ...x, unitPrice: uVal, amount: x.quantity * uVal } : x
                                                )
                                            );
                                        }}
                                        placeholder="단가(원)"
                                        aria-label="자유 항목 단가"
                                        className="sm:col-span-2 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white font-mono font-bold"
                                    />
                                    <input
                                        type="text"
                                        value={ci.note || ''}
                                        onChange={(e) =>
                                            setCustomItems((prev) =>
                                                prev.map((x) => (x.id === ci.id ? { ...x, note: e.target.value } : x))
                                            )
                                        }
                                        placeholder="비고"
                                        className="sm:col-span-3 px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white"
                                    />
                                    <div className="sm:col-span-1 text-right font-mono font-bold">
                                        ₩{ci.amount.toLocaleString()}
                                    </div>
                                    <div className="sm:col-span-1 flex justify-end">
                                        <button
                                            type="button"
                                            aria-label="자유 항목 삭제"
                                            onClick={() => setCustomItems((prev) => prev.filter((x) => x.id !== ci.id))}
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

                {/* Live totals summary strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-4 rounded-2xl bg-gray-50 border border-gray-200 text-xs">
                    <div className="flex justify-between sm:block">
                        <span className="text-gray-600 block">확정 공급가액</span>
                        <span className="font-mono font-bold text-sm text-black">
                            ₩{liveTotals.subtotal.toLocaleString()}
                        </span>
                    </div>
                    <div className="flex justify-between sm:block">
                        <span className="text-gray-600 block">부가가치세 (10%)</span>
                        <span className="font-mono font-bold text-sm text-black">
                            ₩{liveTotals.vat.toLocaleString()}
                        </span>
                    </div>
                    <div className="flex justify-between sm:block">
                        <span className="text-gray-600 block">확정 총 합계 (VAT 포함)</span>
                        <span className="font-mono font-black text-base text-[#9e7c38]">
                            ₩{liveTotals.totalWithVat.toLocaleString()}
                        </span>
                    </div>
                </div>

                {/* Dispatch assignment */}
                <div className="pt-4 border-t border-gray-100 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="text-sm font-black text-black flex items-center gap-2">
                            <Calendar className="w-4 h-4 text-[#C5A059]" />
                            배차 일정(반입·철수) 및 상세 주소 · 협력 용차 · 현장 자재
                        </h4>
                        {partnerVehicles.length > 0 && (
                            <select
                                value={selectedPartnerVehicleId}
                                aria-label="협력 용차 빠른 선택"
                                onChange={(e) => {
                                    const val = e.target.value;
                                    setSelectedPartnerVehicleId(val);
                                    if (!val) {
                                        setIsPartnerVehicle(false);
                                        setPartnerCompany('');
                                        setPartnerDriverPhone('');
                                        setVehicleInfo('');
                                        setRecommendedTruck('1톤 미술품 전용 탑차');
                                        toast.info('자체 1톤 미술품 전용 탑차 배정으로 초기화했습니다.');
                                        return;
                                    }
                                    const pv = partnerVehicles.find((p) => p.id === val);
                                    if (!pv) return;
                                    setIsPartnerVehicle(true);
                                    setPartnerCompany(pv.companyName);
                                    setPartnerDriverPhone(pv.phone);
                                    setRecommendedTruck(`${pv.vehicleSpec} (협력: ${pv.companyName})`);
                                    setVehicleInfo(`${pv.vehicleSpec} / ${pv.driverName} (${pv.phone})`);
                                    toast.info(`협력 용차(${pv.companyName})를 배차 정보에 적용했습니다.`);
                                }}
                                className="px-3 py-1.5 rounded-xl border border-gray-200 bg-gray-50 text-xs font-bold text-gray-800"
                            >
                                <option value="">자체 1톤 미술품 전용 탑차 (협력 용차 해제)</option>
                                {partnerVehicles.map((pv) => (
                                    <option key={pv.id} value={pv.id}>
                                        [{REGION_LABELS[pv.region]}] {pv.companyName} · {pv.vehicleSpec} ({pv.driverName})
                                    </option>
                                ))}
                            </select>
                        )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                        <div>
                            <label htmlFor="dp-date" className="text-xs font-bold text-gray-700 block mb-1">
                                확정 반입(운송)일
                            </label>
                            <input
                                id="dp-date"
                                type="date"
                                value={confirmedDate}
                                onChange={(e) => setConfirmedDate(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-1 focus:ring-black"
                            />
                            {quote.desired_schedule_date && confirmedDate !== quote.desired_schedule_date && (
                                <button
                                    type="button"
                                    onClick={() => setConfirmedDate(quote.desired_schedule_date || '')}
                                    className="mt-1 text-[11px] font-bold text-[#9e7c38] hover:underline"
                                >
                                    고객 희망일({quote.desired_schedule_date}) 적용
                                </button>
                            )}
                        </div>
                        <div>
                            <label htmlFor="dp-return-date" className="text-xs font-bold text-gray-700 block mb-1">
                                확정 철수(반출)일 (왕복 시)
                            </label>
                            <input
                                id="dp-return-date"
                                type="date"
                                value={returnDate}
                                onChange={(e) => setReturnDate(e.target.value)}
                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-1 focus:ring-black"
                            />
                            {quote.desired_return_date && returnDate !== quote.desired_return_date && (
                                <button
                                    type="button"
                                    onClick={() => setReturnDate(quote.desired_return_date || '')}
                                    className="mt-1 text-[11px] font-bold text-[#9e7c38] hover:underline"
                                >
                                    고객 희망일({quote.desired_return_date}) 적용
                                </button>
                            )}
                        </div>
                        <div>
                            <label htmlFor="dp-vehicle" className="text-xs font-bold text-gray-700 block mb-1">
                                배정 차량번호 / 기사님
                            </label>
                            <input
                                id="dp-vehicle"
                                type="text"
                                value={vehicleInfo}
                                onChange={(e) => setVehicleInfo(e.target.value)}
                                placeholder="예: 2.5톤 무진동 81가1234 (김기사)"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-1 focus:ring-black"
                            />
                        </div>
                        <div>
                            <label htmlFor="dp-team" className="text-xs font-bold text-gray-700 block mb-1">
                                투입 핸들러 팀
                            </label>
                            <input
                                id="dp-team"
                                type="text"
                                value={handlerTeam}
                                onChange={(e) => setHandlerTeam(e.target.value)}
                                placeholder="예: 아트핸들러 A팀 (3인)"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-1 focus:ring-black"
                            />
                        </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <div>
                            <label htmlFor="dp-origin-addr" className="text-xs font-bold text-gray-700 block mb-1">
                                출발지 상세 주소 · 층수 · 하역장 (작업지시서 표기)
                            </label>
                            <input
                                id="dp-origin-addr"
                                type="text"
                                value={originDetailAddress}
                                onChange={(e) => setOriginDetailAddress(e.target.value)}
                                placeholder="예: 서울시 종로구 삼청로 00, 지하1층 하역장"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-1 focus:ring-black"
                            />
                        </div>
                        <div>
                            <label htmlFor="dp-dest-addr" className="text-xs font-bold text-gray-700 block mb-1">
                                도착지 상세 주소 · 층수 · 전시장 (작업지시서 표기)
                            </label>
                            <input
                                id="dp-dest-addr"
                                type="text"
                                value={destDetailAddress}
                                onChange={(e) => setDestDetailAddress(e.target.value)}
                                placeholder="예: 광주시 동구 문화전당로 00, 2층 제1전시실"
                                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-1 focus:ring-black"
                            />
                        </div>
                    </div>

                    <div>
                        <label htmlFor="dp-memo" className="text-xs font-bold text-gray-700 block mb-1">
                            현장 배차 / 반입 유의사항 (작업지시서 표기)
                        </label>
                        <input
                            id="dp-memo"
                            type="text"
                            value={dispatchMemo}
                            onChange={(e) => setDispatchMemo(e.target.value)}
                            placeholder="예: 지하 1층 하역장 사전 차량등록 필요, 경비실 연락처..."
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:outline-none focus:ring-1 focus:ring-black"
                        />
                    </div>

                    {/* 현장 포장·설치 자재 준비 수량 */}
                    <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-3">
                        <h5 className="text-xs font-black text-gray-800 flex items-center gap-1.5">
                            <Package className="w-4 h-4 text-[#C5A059]" />
                            현장 포장 · 설치 자재 준비 수량 (작업지시서 체크리스트 반영)
                        </h5>
                        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
                            {ART_PACKING_MATERIAL_ITEMS.map((itemName) => (
                                <div key={itemName}>
                                    <label
                                        htmlFor={`mat-${itemName}`}
                                        className="text-[11px] font-bold text-gray-600 block mb-1 truncate"
                                        title={itemName}
                                    >
                                        {itemName}
                                    </label>
                                    <input
                                        id={`mat-${itemName}`}
                                        type="number"
                                        min={0}
                                        max={1000}
                                        value={packingMaterials[itemName] ?? 0}
                                        onChange={(e) =>
                                            setPackingMaterials((prev) => ({
                                                ...prev,
                                                [itemName]: Math.max(0, Math.floor(Number(e.target.value) || 0)),
                                            }))
                                        }
                                        className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs font-mono font-bold text-black focus:outline-none focus:ring-1 focus:ring-black"
                                    />
                                </div>
                            ))}
                        </div>
                    </div>
                </div>

                <div className="flex justify-end">
                    <button
                        type="submit"
                        disabled={savingQuote}
                        className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs sm:text-sm font-bold transition-colors disabled:opacity-50"
                    >
                        <Save className="w-4 h-4" />
                        {savingQuote ? '저장 중...' : '확정 견적 및 배차 정보 DB 저장'}
                    </button>
                </div>
            </form>

            {/* Pipeline · Service Package · B2G 5-Doc Checklist */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-2">
                        <h3 className="text-sm font-black text-black">
                            수익 파이프라인 · 서비스 구분 · 관공서(B2G) 행정서류
                        </h3>
                        {quote.intake_type && (
                            <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 text-[11px] font-bold">
                                {INTAKE_TYPE_LABELS[quote.intake_type]} 접수
                            </span>
                        )}
                    </div>
                    <button
                        type="button"
                        disabled={savingMeta}
                        onClick={handleSaveMeta}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors disabled:opacity-50"
                    >
                        <Save className="w-3.5 h-3.5" />
                        {savingMeta ? '저장 중...' : '분류 · 서류 체크 저장'}
                    </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    <div>
                        <label htmlFor="dt-seg" className="font-bold text-gray-600 block mb-1">수익 파이프라인</label>
                        <select
                            id="dt-seg"
                            value={customerSegment}
                            onChange={(e) => setCustomerSegment(e.target.value as CustomerSegment)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white font-bold"
                        >
                            {Object.entries(CUSTOMER_SEGMENT_LABELS).map(([k, l]) => (
                                <option key={k} value={k}>{l}</option>
                            ))}
                        </select>
                    </div>
                    <div>
                        <label htmlFor="dt-pkg" className="font-bold text-gray-600 block mb-1">서비스 상품</label>
                        <select
                            id="dt-pkg"
                            value={servicePackage}
                            onChange={(e) => setServicePackage(e.target.value as ServicePackage)}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 bg-white font-bold"
                        >
                            {Object.entries(SERVICE_PACKAGE_LABELS).map(([k, l]) => (
                                <option key={k} value={k}>{l}</option>
                            ))}
                        </select>
                    </div>
                    <label className="flex items-center gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-800 cursor-pointer self-end">
                        <input
                            type="checkbox"
                            checked={needsConditionReport}
                            onChange={(e) => setNeedsConditionReport(e.target.checked)}
                            className="w-4 h-4 rounded"
                        />
                        컨디션 리포트 발급 대상
                    </label>
                    <label className="flex items-center gap-2 p-2.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-800 cursor-pointer self-end">
                        <input
                            type="checkbox"
                            checked={isRentalCostOnly}
                            onChange={(e) => setIsRentalCostOnly(e.target.checked)}
                            className="w-4 h-4 rounded"
                        />
                        렌탈 실비 정산 원칙 건
                    </label>
                </div>

                <div className="p-3.5 rounded-2xl bg-sky-50/70 border border-sky-200 flex flex-wrap items-center gap-4 text-xs">
                    <span className="font-black text-sky-900">관공서·기관 행정서류 5종 체크:</span>
                    {(Object.entries(B2G_DOC_LABELS) as [keyof LogisticsB2GDocs, string][]).map(([k, label]) => (
                        <label key={k} className="inline-flex items-center gap-1.5 font-bold text-sky-900 cursor-pointer">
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
            </div>

            {/* Direct Execution Cost Settlement (건별 실비 정산 & 법인 귀속 순수익) */}
            <form
                id="section-cost-settlement"
                onSubmit={handleSaveCostSettlement}
                className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5"
            >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                    <div>
                        <h3 className="text-base font-black text-black flex items-center gap-2">
                            <Wallet className="w-5 h-5 text-[#C5A059]" />
                            건별 직접 실행원가 (실비 즉시 정산 · 법인 100% 순수익 귀속)
                        </h3>
                        <p className="text-xs text-gray-600 mt-1">
                            현장 인건비·유류/통행료·1박2일 숙박/식대·포장자재·협력 용차비를 실비 정산하고 잔여 순수익을 법인 자본금(1억 목표)으로 적립합니다.
                        </p>
                    </div>
                    <div className="text-right font-mono">
                        <span className="text-xs text-gray-500 block">
                            저장된 공급가(₩{savedSupply.toLocaleString()}) − 직접원가
                        </span>
                        <span
                            className={`text-xl font-black ${
                                liveSettlement.netProfit >= 0 ? 'text-emerald-700' : 'text-red-600'
                            }`}
                        >
                            ₩{liveSettlement.netProfit.toLocaleString()}
                        </span>
                        {isQuoteDirtyForSettlement && (
                            <span className="block text-[11px] font-sans font-bold text-amber-700 mt-0.5">
                                ※ 상단 견적 수정본 미저장 (저장 시 순수익 ₩{liveSettlement.draftNetProfit.toLocaleString()})
                            </span>
                        )}
                    </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
                    <div>
                        <label htmlFor="cs-labor" className="text-xs font-bold text-gray-700 block mb-1">현장 인건비(원)</label>
                        <CurrencyInput
                            id="cs-labor"
                            value={costLabor}
                            onChange={setCostLabor}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="cs-fuel" className="text-xs font-bold text-gray-700 block mb-1">유류·통행료(원)</label>
                        <CurrencyInput
                            id="cs-fuel"
                            value={costFuel}
                            onChange={setCostFuel}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="cs-lodge" className="text-xs font-bold text-gray-700 block mb-1">숙박·식대(원)</label>
                        <CurrencyInput
                            id="cs-lodge"
                            value={costLodging}
                            onChange={setCostLodging}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="cs-mat" className="text-xs font-bold text-gray-700 block mb-1">포장·자재비(원)</label>
                        <CurrencyInput
                            id="cs-mat"
                            value={costMaterial}
                            onChange={setCostMaterial}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="cs-pv" className="text-xs font-bold text-gray-700 block mb-1">협력 용차비(원)</label>
                        <CurrencyInput
                            id="cs-pv"
                            value={costPartnerVeh}
                            onChange={setCostPartnerVeh}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                    <div>
                        <label htmlFor="cs-misc" className="text-xs font-bold text-gray-700 block mb-1">기타 실비(원)</label>
                        <CurrencyInput
                            id="cs-misc"
                            value={costMisc}
                            onChange={setCostMisc}
                            className="w-full px-3 py-2 rounded-xl border border-gray-200 text-xs sm:text-sm font-mono font-bold"
                        />
                    </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-1">
                    <div className="flex flex-wrap items-center gap-4 flex-1 min-w-[240px]">
                        <label className="inline-flex items-center gap-2 text-xs font-bold text-emerald-800 cursor-pointer shrink-0">
                            <input
                                type="checkbox"
                                checked={costSettled}
                                onChange={(e) => setCostSettled(e.target.checked)}
                                className="w-4 h-4 rounded"
                            />
                            실비 정산 완료 (법인 계좌 순수익 귀속)
                        </label>
                        <input
                            type="text"
                            value={costNote}
                            onChange={(e) => setCostNote(e.target.value)}
                            placeholder="정산 메모 (예: 외부 용역 2인 일당 40만 이체 완료, 1박2일 숙박 영수증 첨부)"
                            className="flex-1 min-w-[200px] px-3 py-2 rounded-xl border border-gray-200 text-xs"
                        />
                    </div>
                    <button
                        type="submit"
                        disabled={savingCost}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors disabled:opacity-50"
                    >
                        <Save className="w-4 h-4" />
                        {savingCost ? '정산 저장 중...' : `실비 정산 DB 저장 (원가 ₩${liveSettlement.totalDirect.toLocaleString()})`}
                    </button>
                </div>
            </form>

            {/* Admin Reply & Internal Note */}
            <form
                id="section-admin-reply"
                onSubmit={handleSaveReply}
                className="bg-white p-6 sm:p-8 rounded-3xl border border-gray-100 shadow-sm space-y-5"
            >
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 pb-4">
                    <div>
                        <h3 className="text-base font-black text-black flex items-center gap-2">
                            <Send className="w-4 h-4 text-[#C5A059]" />
                            관리자 공식 답변 작성 및 전달
                        </h3>
                        <p className="text-xs text-gray-600 mt-1">
                            저장된 공식 답변은 DB에 기록되며, 로그인 회원의 마이페이지와 알림에도 자동 표시됩니다.
                        </p>
                    </div>
                    <button
                        type="button"
                        onClick={handleGenerateReplyTemplate}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#F4F1EE] hover:bg-[#e7e1da] text-[#121212] text-xs font-bold transition-colors"
                    >
                        <Sparkles className="w-3.5 h-3.5 text-[#C5A059]" />
                        표준 답변 초안 자동 생성
                    </button>
                </div>

                <div>
                    <label htmlFor="admin-reply-body" className="text-xs font-bold text-gray-700 block mb-1.5">
                        고객 전달용 공식 답변
                    </label>
                    <textarea
                        id="admin-reply-body"
                        rows={10}
                        value={adminReply}
                        onChange={(e) => setAdminReply(e.target.value)}
                        placeholder="확정 견적 금액, 배차 가능 일정, 현장 실사 안내 등을 작성해 주세요."
                        className="w-full p-4 rounded-2xl border border-gray-200 text-sm leading-relaxed focus:outline-none focus:ring-1 focus:ring-black"
                    />
                </div>

                <div>
                    <label htmlFor="admin-internal-note" className="text-xs font-bold text-gray-700 block mb-1.5">
                        관리자 내부 메모 (고객에게 노출되지 않음)
                    </label>
                    <textarea
                        id="admin-internal-note"
                        rows={3}
                        value={internalNote}
                        onChange={(e) => setInternalNote(e.target.value)}
                        placeholder="내부 원가 메모, 협력 차량 업체 협의 내역 등"
                        className="w-full p-3.5 rounded-2xl border border-gray-200 bg-gray-50/70 text-sm focus:outline-none focus:ring-1 focus:ring-black"
                    />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-4 pt-2">
                    <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-700 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={markAsQuoted}
                            onChange={(e) => setMarkAsQuoted(e.target.checked)}
                            className="w-4 h-4 rounded border-gray-300"
                        />
                        답변 저장 시 &apos;확정 견적 발송&apos; 상태로 자동 전환
                    </label>

                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            onClick={handleCopyReply}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors"
                        >
                            <Copy className="w-3.5 h-3.5" />
                            답변 복사
                        </button>
                        {quote.email && (
                            <a
                                href={mailtoHref}
                                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors"
                            >
                                <Mail className="w-3.5 h-3.5" />
                                이메일 앱 열기
                            </a>
                        )}
                        <a
                            href={`tel:${quote.phone}`}
                            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-800 text-xs font-bold transition-colors"
                        >
                            <Phone className="w-3.5 h-3.5" />
                            전화 연결
                        </a>
                        <button
                            type="submit"
                            disabled={savingReply}
                            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors disabled:opacity-50"
                        >
                            <Save className="w-4 h-4" />
                            {savingReply ? '저장 중...' : '답변·메모 DB 저장'}
                        </button>
                    </div>
                </div>
            </form>

            {/* Electronic Contract Signature Status Card */}
            {quote.contract?.signed_at &&
                (quote.contract.signature_storage_url || quote.contract.signature_data_url) && (
                <div className="bg-white p-6 rounded-3xl border-2 border-emerald-500/30 shadow-sm flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1">
                        <h3 className="text-sm font-black text-emerald-700 flex items-center gap-2">
                            <FileSignature className="w-4 h-4" />
                            고객 전자계약 서명 완료
                        </h3>
                        <p className="text-xs text-gray-700">
                            <strong>서명자:</strong> {quote.contract.signer_name} ·{' '}
                            <strong>서명일시:</strong> {new Date(quote.contract.signed_at).toLocaleString('ko-KR')}
                        </p>
                        <div className="flex flex-wrap items-center gap-3 pt-1">
                            {quote.sign_token && (
                                <a
                                    href={`/logistics/sign/${quote.sign_token}`}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-bold text-black hover:underline"
                                >
                                    서명된 전자계약서 열기
                                    <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                            )}
                            {quote.contract.signature_storage_url && (
                                <a
                                    href={quote.contract.signature_storage_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1 text-xs font-bold text-emerald-700 hover:underline"
                                >
                                    서명 원본(Storage) 보기
                                    <ExternalLink className="w-3.5 h-3.5" />
                                </a>
                            )}
                        </div>
                    </div>
                    <div className="bg-gray-50 border border-gray-200 rounded-2xl p-2.5">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                            src={quote.contract.signature_storage_url || quote.contract.signature_data_url}
                            alt="고객 자필 서명"
                            className="h-16 w-auto object-contain"
                        />
                    </div>
                </div>
            )}

            {/* Status & Audit History */}
            <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                <h3 className="text-sm font-black text-black flex items-center gap-2">
                    <Clock className="w-4 h-4 text-[#C5A059]" />
                    처리 이력 타임라인 (DB 기록)
                </h3>
                {quote.status_history.length === 0 ? (
                    <p className="text-xs text-gray-500">기록된 처리 이력이 없습니다.</p>
                ) : (
                    <ol className="space-y-3">
                        {[...quote.status_history].reverse().map((entry, idx) => (
                            <li
                                key={`${entry.createdAt}-${idx}`}
                                className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-gray-50 border border-gray-100 text-xs"
                            >
                                <div className="flex items-center gap-2.5">
                                    <span
                                        className={`px-2 py-0.5 rounded-full font-bold border ${
                                            LOGISTICS_STATUS_META[entry.status]?.badgeClass ||
                                            'bg-gray-100 text-gray-700 border-gray-200'
                                        }`}
                                    >
                                        {LOGISTICS_STATUS_META[entry.status]?.label || entry.status}
                                    </span>
                                    <span className="font-bold text-black">{entry.note || '상태 변경'}</span>
                                </div>
                                <div className="flex items-center gap-3 text-gray-600">
                                    <span className="inline-flex items-center gap-1 font-medium">
                                        <Users className="w-3 h-3" />
                                        {entry.actor}
                                    </span>
                                    <span className="font-mono">
                                        {new Date(entry.createdAt).toLocaleString('ko-KR')}
                                    </span>
                                </div>
                            </li>
                        ))}
                    </ol>
                )}
            </div>

            {/* Print / PDF Modal (Finalized Quote OR Art Handler Work Order) */}
            {printMode !== 'none' &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        id="quote-modal-root"
                        className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto"
                    >
                        <div
                            className="fixed inset-0 bg-black/60 backdrop-blur-sm print:hidden"
                            onClick={() => setPrintMode('none')}
                        />
                        <div
                            id="quote-modal-box"
                            ref={printDialogRef}
                            tabIndex={-1}
                            role="dialog"
                            aria-modal="true"
                            aria-label={printMode === 'workorder' ? '현장 작업지시서 인쇄 미리보기' : '확정 견적서 인쇄 미리보기'}
                            className="relative z-10 w-full max-w-4xl bg-white rounded-3xl shadow-2xl overflow-hidden max-h-[90vh] flex flex-col"
                        >
                        <div className="bg-black text-white px-6 py-4 flex items-center justify-between shrink-0 print:hidden">
                            <h3 className="text-sm font-bold">
                                {printMode === 'workorder'
                                    ? `현장 작업지시서 · 상태점검표 (${quote.quote_number})`
                                    : `공식 ${quote.final_quote ? '확정 ' : ''}견적서 인쇄 / PDF (${quote.quote_number})`}
                            </h3>
                            <button
                                type="button"
                                onClick={() => setPrintMode('none')}
                                aria-label="미리보기 닫기"
                                className="p-1.5 rounded-full hover:bg-white/10 text-gray-300 hover:text-white"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <div className="p-6 overflow-y-auto print:p-0 print:overflow-visible">
                            {printMode === 'workorder' ? (
                                <PrintableWorkOrderDocument
                                    companyName={settings?.companyName}
                                    companyPhone={consultPhone || settings?.phone}
                                    data={{
                                        quoteNumber: quote.quote_number,
                                        organization: quote.organization,
                                        contactName: quote.name,
                                        phone: quote.phone,
                                        tripType: quote.trip_type,
                                        originRegion: quote.origin_region,
                                        destRegion: quote.dest_region,
                                        originElevator: quote.origin_elevator,
                                        destElevator: quote.dest_elevator,
                                        originDetailAddress,
                                        destDetailAddress,
                                        installDate: confirmedDate || quote.desired_schedule_date,
                                        returnDate: returnDate || quote.desired_return_date,
                                        ladderTruck: quote.ladder_truck,
                                        packaging: quote.packaging,
                                        installation: quote.installation,
                                        insuranceEnabled: quote.insurance_enabled,
                                        requiresSiteSurvey: quote.requires_site_survey,
                                        recommendedTruck,
                                        handlersCount,
                                        vehicleInfo,
                                        handlerTeam,
                                        dispatchMemo,
                                        customerMemo: quote.memo,
                                        packingMaterials,
                                        totalPieces: quote.total_pieces,
                                        totalValueKRW: quote.total_value_krw,
                                        artworks: quote.artworks,
                                        sitePhotos: quote.site_photos,
                                        siteSurvey: quote.site_survey,
                                    }}
                                />
                            ) : (
                                <PrintableQuoteDocument
                                    quoteNo={quote.quote_number}
                                    todayStr={todayStr}
                                    isFinalized={Boolean(quote.final_quote)}
                                    organization={quote.organization}
                                    contactName={quote.name}
                                    settings={
                                        consultPhone
                                            ? { ...(settings || {}), phone: consultPhone }
                                            : settings
                                    }
                                    scheduleInfo={{
                                        installDate: confirmedDate || quote.desired_schedule_date,
                                        returnDate: returnDate || quote.desired_return_date,
                                        originDetail: originDetailAddress,
                                        destDetail: destDetailAddress,
                                    }}
                                    contractSignature={
                                        (quote.contract?.signature_storage_url || quote.contract?.signature_data_url)
                                            ? {
                                                  signerName: quote.contract.signer_name,
                                                  signedAt: quote.contract.signed_at,
                                                  signatureDataUrl:
                                                      quote.contract.signature_storage_url ||
                                                      quote.contract.signature_data_url ||
                                                      '',
                                              }
                                            : undefined
                                    }
                                    quoteData={{
                                        originRegion: REGION_LABELS[quote.origin_region],
                                        destRegion: REGION_LABELS[quote.dest_region],
                                        totalPieces: quote.total_pieces,
                                        totalValueKRW: quote.total_value_krw,
                                        recommendedTruck,
                                        handlersCount,
                                        baseVehicleCost,
                                        laborCost,
                                        packagingCost,
                                        installCost,
                                        ladderCost,
                                        insuranceCost,
                                        customItems,
                                        extraAdjustment,
                                        adjustmentNote,
                                        subtotal: liveTotals.subtotal,
                                        vat: liveTotals.vat,
                                        totalWithVat: liveTotals.totalWithVat,
                                        artworks: quote.artworks,
                                        packaging: quote.packaging,
                                        installation: quote.installation,
                                    }}
                                />
                            )}
                        </div>
                    </div>
                </div>,
                    document.body
                )}

            {/* Inline Photo Lightbox Modal */}
            {previewPhoto &&
                typeof document !== 'undefined' &&
                createPortal(
                    <div
                        role="dialog"
                        aria-modal="true"
                        aria-label="첨부 사진 크게 보기"
                        onClick={() => setPreviewPhoto(null)}
                        className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
                    >
                        <div
                            onClick={(e) => e.stopPropagation()}
                            className="relative max-w-4xl w-full bg-[#121212] rounded-3xl overflow-hidden border border-white/15 shadow-2xl"
                        >
                            <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10 text-white">
                                <div className="flex flex-wrap items-center gap-2 min-w-0">
                                    {previewPhoto.categoryLabel && (
                                        <span className="px-2.5 py-0.5 rounded-full bg-[#C5A059] text-black text-[11px] font-black shrink-0">
                                            {previewPhoto.categoryLabel}
                                        </span>
                                    )}
                                    <span className="text-xs sm:text-sm font-bold truncate">
                                        {previewPhoto.caption || '첨부 사진'}
                                    </span>
                                    {previewPhoto.uploadedBy && (
                                        <span className="text-[11px] text-gray-400 shrink-0">
                                            · {previewPhoto.uploadedBy}
                                            {previewPhoto.uploadedAt
                                                ? ` (${new Date(previewPhoto.uploadedAt).toLocaleDateString('ko-KR')})`
                                                : ''}
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    <a
                                        href={previewPhoto.url}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors"
                                    >
                                        원본 열기
                                        <ExternalLink className="w-3.5 h-3.5" />
                                    </a>
                                    <button
                                        type="button"
                                        onClick={() => setPreviewPhoto(null)}
                                        aria-label="사진 닫기"
                                        className="p-1.5 rounded-full text-gray-300 hover:text-white hover:bg-white/10 transition-colors"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>
                            <div className="bg-black flex items-center justify-center p-3 sm:p-5">
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={previewPhoto.url}
                                    alt={previewPhoto.caption || '첨부 사진 확대'}
                                    className="max-h-[75vh] max-w-full w-auto object-contain rounded-xl"
                                />
                            </div>
                        </div>
                    </div>,
                    document.body
                )}
        </div>
    );
}
