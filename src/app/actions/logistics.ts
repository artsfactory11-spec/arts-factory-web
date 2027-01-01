'use server';

import crypto from 'crypto';
import mongoose from 'mongoose';
import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';
import dbConnect from '@/lib/mongodb';
import { authOptions } from '@/lib/auth';
import User from '@/models/User';
import LogisticsQuote, {
    ILogisticsArtworkItem,
    ILogisticsDispatch,
    ILogisticsQuoteBreakdown,
    ILogisticsSitePhoto,
    LogisticsQuoteStatus,
} from '@/models/LogisticsQuote';
import LogisticsConfig from '@/models/LogisticsConfig';
import Inquiry from '@/models/Inquiry';
import Settings from '@/models/Settings';
import {
    requireAdmin,
    isValidObjectId,
    asCleanString,
    parseNonNegativeNumber,
    sanitizeSafeUrl,
    getErrorMessage,
} from '@/lib/auth-guards';
import { checkRateLimit } from '@/lib/rate-limit';
import { validateSchema, vString, vEmail, vEnum, vBoolean } from '@/lib/validation';
import { createNotificationInternal, notifyAdmins } from '@/lib/notifications';
import {
    countInclusiveCalendarMonths,
    getKstMonthKey,
    getKstYmd,
    getKstYmdCompact,
} from '@/lib/kst';
import {
    deleteOwnedObjectIfUnreferenced,
    isAllowedManagedStorageTarget,
} from '@/lib/storage-cleanup';
import {
    ArtworkItem,
    CustomerSegment,
    DEFAULT_LOGISTICS_CONFIG,
    DEFAULT_LOGISTICS_CONSULT_PHONE,
    ElevatorType,
    FrameMaterial,
    InstallationOption,
    LogisticsB2GDocs,
    LogisticsCustomLineItem,
    LogisticsPricingConfig,
    LogisticsSiteSurvey,
    PackagingOption,
    PartnerVehicleItem,
    Region,
    ServicePackage,
    ServiceScope,
    TripType,
    calculateLogisticsQuote,
} from '@/lib/logistics-pricing';

const VALID_STATUSES: LogisticsQuoteStatus[] = [
    'pending',
    'reviewing',
    'quoted',
    'confirmed',
    'in_transit',
    'completed',
    'cancelled',
];

const STATUS_LABELS: Record<LogisticsQuoteStatus, string> = {
    pending: '접수 대기',
    reviewing: '검토·실사 중',
    quoted: '확정 견적 발송',
    confirmed: '배차 확정',
    in_transit: '운송·설치 중',
    completed: '작업 완료',
    cancelled: '취소',
};

const CREATE_QUOTE_SCHEMA = {
    organization: vString({ required: true, max: 150, label: '기관/기업명' }),
    name: vString({ required: true, max: 100, label: '담당자 성함' }),
    phone: vString({ required: true, max: 40, label: '연락처' }),
    email: vEmail({ required: true, label: '이메일' }),
    desired_schedule_date: vString({ max: 40, label: '희망 운송일' }),
    desired_return_date: vString({ max: 40, label: '희망 철수일' }),
    memo: vString({ max: 3000, label: '요청사항' }),
    trip_type: vEnum(['one_way', 'round_trip', 'consolidation'] as const, { required: true, label: '운송 유형' }),
    origin_region: vEnum(['capital', 'chungcheong', 'jeolla', 'gyeongsang', 'gangwon_jeju'] as const, {
        required: true,
        label: '출발 권역',
    }),
    dest_region: vEnum(['capital', 'chungcheong', 'jeolla', 'gyeongsang', 'gangwon_jeju'] as const, {
        required: true,
        label: '도착 권역',
    }),
    origin_elevator: vEnum(['cargo', 'passenger', 'stairs'] as const, { required: true, label: '출발지 E/V' }),
    dest_elevator: vEnum(['cargo', 'passenger', 'stairs'] as const, { required: true, label: '도착지 E/V' }),
    ladder_truck: vBoolean(false),
    packaging: vEnum(['standard', 'museum', 'crate'] as const, { required: true, label: '포장 옵션' }),
    installation: vEnum(['none', 'basic', 'laser'] as const, { required: true, label: '설치 옵션' }),
    insurance_enabled: vBoolean(true),
};

async function loadPricingConfigInternal(): Promise<{
    config: LogisticsPricingConfig;
    partnerVehicles: PartnerVehicleItem[];
    consultPhone: string;
    rawConsultPhone: string;
}> {
    const [doc, settings] = await Promise.all([
        LogisticsConfig.findOne({ singletonKey: 'default' })
            .lean<(Partial<LogisticsPricingConfig> & { partnerVehicles?: PartnerVehicleItem[]; consultPhone?: string }) | null>(),
        Settings.findOne({}).select('phone logisticsPhone').lean<{ phone?: string; logisticsPhone?: string } | null>(),
    ]);

    const settingsLogisticsPhone =
        typeof settings?.logisticsPhone === 'string' ? settings.logisticsPhone.trim() : '';
    const fallbackPhone =
        (typeof settings?.phone === 'string' && settings.phone.trim()) || DEFAULT_LOGISTICS_CONSULT_PHONE;

    if (!doc) {
        return {
            config: { ...DEFAULT_LOGISTICS_CONFIG },
            partnerVehicles: [],
            consultPhone: settingsLogisticsPhone || fallbackPhone,
            rawConsultPhone: settingsLogisticsPhone,
        };
    }

    const merged: LogisticsPricingConfig = { ...DEFAULT_LOGISTICS_CONFIG };
    (Object.keys(DEFAULT_LOGISTICS_CONFIG) as (keyof LogisticsPricingConfig)[]).forEach((key) => {
        const val = doc[key];
        if (typeof val === 'number' && Number.isFinite(val)) {
            merged[key] = val;
        }
    });
    const partnerVehicles = Array.isArray(doc.partnerVehicles)
        ? (JSON.parse(JSON.stringify(doc.partnerVehicles)) as PartnerVehicleItem[])
        : [];
    const docConsultPhone = typeof doc.consultPhone === 'string' ? doc.consultPhone.trim() : '';
    const rawConsultPhone = settingsLogisticsPhone || docConsultPhone;
    const consultPhone = rawConsultPhone || fallbackPhone;

    return { config: merged, partnerVehicles, consultPhone, rawConsultPhone };
}

function sanitizeCustomItems(raw?: LogisticsCustomLineItem[]): LogisticsCustomLineItem[] {
    if (!Array.isArray(raw)) return [];
    return raw
        .slice(0, 30)
        .map((item, idx) => {
            const label = asCleanString(item.label, 120);
            if (!label) return null;
            const quantity = Math.min(Math.max(Math.floor(Number(item.quantity) || 1), 1), 500);
            const unitPrice = Number.isFinite(Number(item.unitPrice)) ? Math.round(Number(item.unitPrice)) : 0;
            return {
                id: asCleanString(item.id, 60) || `custom-${idx + 1}`,
                label,
                quantity,
                unitPrice,
                amount: quantity * unitPrice,
                note: asCleanString(item.note, 200),
            } as LogisticsCustomLineItem;
        })
        .filter((x): x is LogisticsCustomLineItem => Boolean(x));
}

function sanitizeArtworksList(artworks?: ArtworkItem[]): ILogisticsArtworkItem[] {
    if (!Array.isArray(artworks)) return [];
    const validFrames: FrameMaterial[] = ['none', 'frame_only', 'acrylic', 'glass'];
    return artworks.slice(0, 100).map((a, idx) => {
        const type = ['painting', 'glass_frame', 'sculpture', 'installation'].includes(a.type)
            ? a.type
            : 'painting';
        const sizeTier = ['10', '30', '50', '100', '120'].includes(a.sizeTier) ? a.sizeTier : '30';
        const frameMaterial = a.frameMaterial && validFrames.includes(a.frameMaterial) ? a.frameMaterial : undefined;
        const quantity = Math.min(Math.max(Math.floor(Number(a.quantity) || 1), 1), 500);
        const declaredValue = Math.max(Math.floor(Number(a.declaredValue) || 0), 0);

        const sanitizedPhotos = Array.isArray(a.photos)
            ? Array.from(
                  new Set(
                      a.photos
                          .slice(0, 3)
                          .map((u) => sanitizeSafeUrl(u))
                          .filter(
                              (u): u is string =>
                                  Boolean(u) && isAllowedManagedStorageTarget(u, ['logistics'])
                          )
                  )
              )
            : [];

        return {
            id: asCleanString(a.id, 60) || `art-${idx + 1}`,
            title: asCleanString(a.title, 200) || `작품 ${idx + 1}`,
            type,
            frameMaterial,
            sizeTier,
            width: parseNonNegativeNumber(a.width),
            height: parseNonNegativeNumber(a.height),
            depth: parseNonNegativeNumber(a.depth),
            weight: parseNonNegativeNumber(a.weight),
            details: asCleanString(a.details, 1000),
            photos: sanitizedPhotos,
            quantity,
            declaredValue,
        };
    });
}

export interface CreateLogisticsQuoteInput {
    quoteNumber?: string;
    customer_segment?: CustomerSegment;
    service_package?: ServicePackage;
    service_scope?: ServiceScope;
    needs_condition_report?: boolean;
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
    artworks: ArtworkItem[];
    site_photos?: { url: string; category?: 'site_survey' | 'artwork'; caption?: string }[];
}

export async function createLogisticsQuote(input: CreateLogisticsQuoteInput) {
    try {
        const parsed = validateSchema(input, CREATE_QUOTE_SCHEMA);
        if (!parsed.ok) {
            return { success: false, error: parsed.error };
        }
        const clean = parsed.data;

        const rl = checkRateLimit(`logistics_quote:${clean.email}`, 5, 5 * 60 * 1000);
        if (!rl.allowed) {
            return {
                success: false,
                error: `견적 요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.`,
            };
        }

        if (!Array.isArray(input.artworks) || input.artworks.length === 0 || input.artworks.length > 100) {
            return { success: false, error: '작품 내역은 최소 1개 이상 최대 100개 이하로 입력해 주세요.' };
        }

        const sanitizedArtworks = sanitizeArtworksList(input.artworks);

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const { config: pricingConfig } = await loadPricingConfigInternal();
        const serviceScope: ServiceScope =
            input.service_scope === 'transport_and_dp' || clean.installation !== 'none'
                ? 'transport_and_dp'
                : 'transport_only';

        const calculated = calculateLogisticsQuote(
            {
                tripType: clean.trip_type,
                serviceScope,
                artworks: sanitizedArtworks as ArtworkItem[],
                originRegion: clean.origin_region,
                destRegion: clean.dest_region,
                originElevator: clean.origin_elevator,
                destElevator: clean.dest_elevator,
                ladderTruck: clean.ladder_truck,
                packaging: clean.packaging,
                installation: clean.installation,
                insuranceEnabled: clean.insurance_enabled,
            },
            pricingConfig
        );

        const validSegments: CustomerSegment[] = ['association', 'public_b2g', 'gallery_fair', 'rental_internal'];
        const customerSegment: CustomerSegment =
            input.customer_segment && validSegments.includes(input.customer_segment)
                ? input.customer_segment
                : 'association';

        const validPackages: ServicePackage[] = [
            'basic_transport',
            'transport_dp',
            'regional_shuttle',
            'crate_storage',
        ];
        const derivedPackage: ServicePackage =
            input.service_package && validPackages.includes(input.service_package)
                ? input.service_package
                : clean.trip_type === 'consolidation'
                ? 'regional_shuttle'
                : clean.packaging === 'crate'
                ? 'crate_storage'
                : serviceScope === 'transport_and_dp'
                ? 'transport_dp'
                : 'basic_transport';

        const session = await getServerSession(authOptions);
        const userId = session?.user?.id && isValidObjectId(session.user.id) ? session.user.id : undefined;

        const datePrefix = getKstYmdCompact();
        const randomCode = crypto.randomBytes(2).toString('hex').toUpperCase();
        const quoteNumber = `AF-LOG-${datePrefix}-${randomCode}`;
        const signToken = crypto.randomBytes(24).toString('hex');

        const sanitizedPhotos: ILogisticsSitePhoto[] = Array.isArray(input.site_photos)
            ? input.site_photos
                  .slice(0, 5)
                  .map((p) => {
                      const safeUrl = sanitizeSafeUrl(p.url);
                      if (!safeUrl || !isAllowedManagedStorageTarget(safeUrl, ['logistics'])) return null;
                      const cat = p.category === 'artwork' ? 'artwork' : 'site_survey';
                      return {
                          url: safeUrl,
                          category: cat,
                          caption: asCleanString(p.caption, 200),
                          uploadedBy: `${clean.organization} (${clean.name})`,
                          uploadedAt: new Date(),
                      } as ILogisticsSitePhoto;
                  })
                  .filter((p): p is ILogisticsSitePhoto => Boolean(p))
            : [];

        // 작품별로 첨부된 선택 사진도 site_photos에 중복 없이 동기화하여 관리자 갤러리·작업지시서에서 바로 확인 가능하게 함
        const existingPhotoUrls = new Set(sanitizedPhotos.map((p) => p.url));
        sanitizedArtworks.forEach((art, idx) => {
            if (!Array.isArray(art.photos)) return;
            art.photos.forEach((url) => {
                if (sanitizedPhotos.length >= 30 || existingPhotoUrls.has(url)) return;
                existingPhotoUrls.add(url);
                sanitizedPhotos.push({
                    url,
                    category: 'artwork',
                    caption: `[작품 #${idx + 1}] ${art.title}`,
                    uploadedBy: `${clean.organization} (${clean.name})`,
                    uploadedAt: new Date(),
                });
            });
        });

        const quote = await LogisticsQuote.create({
            quote_number: quoteNumber,
            sign_token: signToken,
            intake_type: 'calculator',
            customer_segment: customerSegment,
            service_package: derivedPackage,
            needs_condition_report: Boolean(input.needs_condition_report || customerSegment === 'public_b2g'),
            is_rental_cost_only: customerSegment === 'rental_internal',
            user_id: userId,
            organization: clean.organization,
            name: clean.name,
            phone: clean.phone,
            email: clean.email,
            desired_schedule_date: clean.desired_schedule_date || undefined,
            desired_return_date: clean.desired_return_date || undefined,
            memo: clean.memo || undefined,
            trip_type: clean.trip_type,
            origin_region: clean.origin_region,
            dest_region: clean.dest_region,
            origin_elevator: clean.origin_elevator,
            dest_elevator: clean.dest_elevator,
            ladder_truck: clean.ladder_truck,
            packaging: clean.packaging,
            installation: clean.installation,
            insurance_enabled: clean.insurance_enabled,
            requires_site_survey: calculated.hasInstallation,
            total_pieces: calculated.totalPieces,
            total_value_krw: calculated.totalValueKRW,
            artworks: sanitizedArtworks,
            site_photos: sanitizedPhotos,
            estimated_quote: {
                recommendedTruck: calculated.recommendedTruck,
                handlersCount: calculated.handlersCount,
                baseVehicleCost: calculated.baseVehicleCost,
                laborCost: calculated.laborCost,
                packagingCost: calculated.packagingCost,
                installCost: calculated.installCost,
                ladderCost: calculated.ladderCost,
                insuranceCost: calculated.insuranceCost,
                extraAdjustment: 0,
                subtotal: calculated.subtotal,
                vat: calculated.vat,
                totalWithVat: calculated.totalWithVat,
            },
            status: 'pending',
            status_history: [
                {
                    status: 'pending',
                    actor: `${clean.organization} (${clean.name})`,
                    note: `물류 견적 접수 (예상 총액 ₩${calculated.totalWithVat.toLocaleString()})`,
                    createdAt: new Date(),
                },
            ],
        });

        await notifyAdmins({
            type: 'logistics',
            title: '신규 아트물류 견적 요청이 접수되었습니다.',
            message: `[${clean.organization}] ${clean.name}님 · ${calculated.totalPieces}점 · 예상 ₩${calculated.totalWithVat.toLocaleString()}${calculated.hasInstallation ? ' (현장실사 필요)' : ''}`,
            link: '/admin?tab=logistics',
        });

        revalidatePath('/admin');
        revalidatePath('/mypage');

        return {
            success: true,
            quoteId: quote._id.toString(),
            quoteNumber: quote.quote_number,
            estimatedTotalWithVat: calculated.totalWithVat,
        };
    } catch (error: unknown) {
        console.error('Create Logistics Quote Error:', error);
        return { success: false, error: getErrorMessage(error, '물류 견적 접수에 실패했습니다.') };
    }
}

export async function getAdminLogisticsQuotes() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, quotes: [], legacyCount: 0 };

        const currentKstMonth = getKstMonthKey();

        const [quotes, legacyCount, allActiveFinanceRows] = await Promise.all([
            LogisticsQuote.find({})
                .sort({ createdAt: -1 })
                .limit(300)
                .lean(),
            Inquiry.countDocuments({
                type: 'general',
                message: { $regex: '^\\[아트물류 견적 요청\\]' },
            }),
            LogisticsQuote.find({
                status: { $in: ['confirmed', 'in_transit', 'completed'] },
            })
                .select('createdAt dispatch.confirmed_date final_quote.subtotal estimated_quote.subtotal cost_settlement.total_direct_cost')
                .lean<
                    Array<{
                        createdAt: Date;
                        dispatch?: { confirmed_date?: string };
                        final_quote?: { subtotal?: number };
                        estimated_quote?: { subtotal?: number };
                        cost_settlement?: { total_direct_cost?: number };
                    }>
                >(),
        ]);

        const serialized = JSON.parse(JSON.stringify(quotes));

        let pending = 0;
        let reviewing = 0;
        let confirmed = 0;

        for (const q of serialized) {
            if (q.status === 'pending') pending += 1;
            if (q.status === 'reviewing' || q.status === 'quoted') reviewing += 1;
            if (q.status === 'confirmed' || q.status === 'in_transit') confirmed += 1;
        }

        // 전체 기간(300건 상한 무관) 이번 달 확정 공급가액 + 1억 자본금 누적 집계 (KST 기준)
        const distinctMonths = new Set<string>();
        let earliestMonth = '';
        let monthlyRevenue = 0;
        let totalSupplySales = 0;
        let totalDirectCost = 0;
        for (const row of allActiveFinanceRows) {
            const rawDate = row.dispatch?.confirmed_date;
            let monthKey = '';
            if (rawDate && /^\d{4}-\d{2}/.test(rawDate)) {
                monthKey = rawDate.slice(0, 7);
            } else if (row.createdAt) {
                monthKey = getKstMonthKey(new Date(row.createdAt));
            }
            if (/^\d{4}-\d{2}$/.test(monthKey)) {
                distinctMonths.add(monthKey);
                if (!earliestMonth || monthKey < earliestMonth) earliestMonth = monthKey;
            }
            const supply = Number(row.final_quote?.subtotal ?? row.estimated_quote?.subtotal ?? 0);
            if (monthKey === currentKstMonth) {
                monthlyRevenue += supply;
            }
            totalSupplySales += supply;
            totalDirectCost += Number(row.cost_settlement?.total_direct_cost ?? 0);
        }

        const elapsedMonthsCount = earliestMonth
            ? countInclusiveCalendarMonths(earliestMonth, currentKstMonth)
            : 0;

        return {
            success: true,
            quotes: serialized,
            summary: { pending, reviewing, confirmed, monthlyRevenue, total: serialized.length },
            cumulativeFinance: {
                activeMonthsCount: Math.max(distinctMonths.size, elapsedMonthsCount),
                distinctRevenueMonths: distinctMonths.size,
                totalSupplySales,
                totalDirectCost,
                totalCorpNetProfit: totalSupplySales - totalDirectCost,
            },
            legacyCount,
        };
    } catch (error: unknown) {
        console.error('Get Admin Logistics Quotes Error:', error);
        return { success: false, error: getErrorMessage(error), quotes: [], legacyCount: 0 };
    }
}

export async function updateLogisticsQuoteStatus(
    id: string,
    status: LogisticsQuoteStatus,
    note?: string
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };
        if (!VALID_STATUSES.includes(status)) return { success: false, error: '유효하지 않은 상태입니다.' };

        const cleanNote = asCleanString(note, 500) || `상태 변경: ${STATUS_LABELS[status]}`;

        const updated = await LogisticsQuote.findByIdAndUpdate(
            id,
            {
                $set: { status },
                $push: {
                    status_history: {
                        status,
                        actor: auth.user.name || auth.user.email,
                        note: cleanNote,
                        createdAt: new Date(),
                    },
                },
            },
            { new: true, runValidators: true }
        ).lean();

        if (!updated) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner/logistics');
        return { success: true, quote: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

export interface ApprovedLogisticsPartnerItem {
    id: string;
    name: string;
    phone: string;
    companyName: string;
    vehicleType: string;
    vehicleNumber: string;
    serviceRegions: string[];
    hasLiftGate: boolean;
    hasCargoInsurance: boolean;
}

export async function getApprovedLogisticsPartners(): Promise<{
    success: boolean;
    error?: string;
    partners: ApprovedLogisticsPartnerItem[];
}> {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, partners: [] };

        const docs = await User.find({
            role: 'partner',
            status: 'approved',
            partnerType: 'logistics',
            isDeleted: { $ne: true },
        })
            .select('_id name phone logistics_profile')
            .sort({ name: 1 })
            .lean<
                {
                    _id: mongoose.Types.ObjectId;
                    name: string;
                    phone?: string;
                    logistics_profile?: {
                        companyName?: string;
                        vehicleType?: string;
                        vehicleNumber?: string;
                        serviceRegions?: string[];
                        hasLiftGate?: boolean;
                        hasCargoInsurance?: boolean;
                    };
                }[]
            >();

        const partners: ApprovedLogisticsPartnerItem[] = (docs || []).map((doc) => ({
            id: doc._id.toString(),
            name: doc.name || '',
            phone: doc.phone || '',
            companyName: doc.logistics_profile?.companyName || '',
            vehicleType: doc.logistics_profile?.vehicleType || '',
            vehicleNumber: doc.logistics_profile?.vehicleNumber || '',
            serviceRegions: Array.isArray(doc.logistics_profile?.serviceRegions)
                ? doc.logistics_profile.serviceRegions
                : [],
            hasLiftGate: Boolean(doc.logistics_profile?.hasLiftGate),
            hasCargoInsurance: Boolean(doc.logistics_profile?.hasCargoInsurance),
        }));

        return { success: true, partners };
    } catch (error: unknown) {
        console.error('Get Approved Logistics Partners Error:', error);
        return { success: false, error: getErrorMessage(error), partners: [] };
    }
}

export async function updateLogisticsFinalQuote(
    id: string,
    data: {
        finalQuote: {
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
        };
        dispatch?: Omit<ILogisticsDispatch, 'assigned_partner_id'> & {
            assigned_partner_id?: string | null;
        };
    }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };

        const existing = await LogisticsQuote.findById(id)
            .select('quote_number organization status cost_settlement dispatch.assigned_partner_id')
            .lean<{
                quote_number: string;
                organization: string;
                status: LogisticsQuoteStatus;
                cost_settlement?: { total_direct_cost?: number };
                dispatch?: { assigned_partner_id?: mongoose.Types.ObjectId };
            } | null>();
        if (!existing) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        const fq = data.finalQuote;
        const baseVehicleCost = parseNonNegativeNumber(fq.baseVehicleCost) ?? 0;
        const laborCost = parseNonNegativeNumber(fq.laborCost) ?? 0;
        const packagingCost = parseNonNegativeNumber(fq.packagingCost) ?? 0;
        const installCost = parseNonNegativeNumber(fq.installCost) ?? 0;
        const ladderCost = parseNonNegativeNumber(fq.ladderCost) ?? 0;
        const insuranceCost = parseNonNegativeNumber(fq.insuranceCost) ?? 0;
        const customItems = sanitizeCustomItems(fq.customItems);
        const customSum = customItems.reduce((acc, item) => acc + item.amount, 0);
        const extraAdjustment = Number.isFinite(Number(fq.extraAdjustment)) ? Math.round(Number(fq.extraAdjustment)) : 0;

        const subtotal = Math.max(
            0,
            baseVehicleCost + laborCost + packagingCost + installCost + ladderCost + insuranceCost + customSum + extraAdjustment
        );
        const vat = Math.round(subtotal * 0.1);
        const totalWithVat = subtotal + vat;

        const finalQuoteDoc: ILogisticsQuoteBreakdown = {
            recommendedTruck: asCleanString(fq.recommendedTruck, 120) || '1톤 미술품 전용 탑차',
            handlersCount: Math.min(Math.max(Math.floor(Number(fq.handlersCount) || 2), 1), 20),
            baseVehicleCost,
            laborCost,
            packagingCost,
            installCost,
            ladderCost,
            insuranceCost,
            customItems,
            extraAdjustment,
            adjustmentNote: asCleanString(fq.adjustmentNote, 500),
            subtotal,
            vat,
            totalWithVat,
            updatedBy: auth.user.email,
            updatedAt: new Date(),
        };

        const rawMaterials = data.dispatch?.packing_materials;
        const cleanMaterials: Record<string, number> = {};
        if (rawMaterials && typeof rawMaterials === 'object') {
            for (const [k, v] of Object.entries(rawMaterials)) {
                const cleanKey = asCleanString(k, 80);
                const cleanQty = parseNonNegativeNumber(v);
                if (cleanKey && cleanQty !== undefined && cleanQty <= 1000) {
                    cleanMaterials[cleanKey] = Math.floor(cleanQty);
                }
            }
        }

        const rawAssignedPartnerId =
            typeof data.dispatch?.assigned_partner_id === 'string'
                ? data.dispatch.assigned_partner_id.trim()
                : '';

        let validatedPartner: { id: string; name: string } | null = null;
        if (rawAssignedPartnerId) {
            if (!isValidObjectId(rawAssignedPartnerId)) {
                return { success: false, error: '유효하지 않은 물류 파트너 ID입니다.' };
            }
            const partnerDoc = await User.findOne({
                _id: rawAssignedPartnerId,
                role: 'partner',
                status: 'approved',
                partnerType: 'logistics',
                isDeleted: { $ne: true },
            })
                .select('_id name')
                .lean<{ _id: mongoose.Types.ObjectId; name: string } | null>();
            if (!partnerDoc) {
                return { success: false, error: '승인된 물류차량 파트너 계정만 배정할 수 있습니다.' };
            }
            validatedPartner = { id: partnerDoc._id.toString(), name: partnerDoc.name };
        }

        const prevAssignedPartnerId = existing.dispatch?.assigned_partner_id?.toString() || '';

        const dispatchDoc: ILogisticsDispatch = {
            confirmed_date: asCleanString(data.dispatch?.confirmed_date, 50) || '',
            return_date: asCleanString(data.dispatch?.return_date, 50) || '',
            origin_detail_address: asCleanString(data.dispatch?.origin_detail_address, 300) || '',
            dest_detail_address: asCleanString(data.dispatch?.dest_detail_address, 300) || '',
            vehicle_info: asCleanString(data.dispatch?.vehicle_info, 150) || '',
            handler_team: asCleanString(data.dispatch?.handler_team, 150) || '',
            is_partner_vehicle: validatedPartner ? true : Boolean(data.dispatch?.is_partner_vehicle),
            ...(validatedPartner
                ? { assigned_partner_id: new mongoose.Types.ObjectId(validatedPartner.id) }
                : {}),
            partner_company: asCleanString(data.dispatch?.partner_company, 120) || '',
            partner_driver_phone: asCleanString(data.dispatch?.partner_driver_phone, 40) || '',
            dispatch_memo: asCleanString(data.dispatch?.dispatch_memo, 1000) || '',
            packing_materials: cleanMaterials,
        };

        const partnerHistorySuffix =
            validatedPartner && validatedPartner.id !== prevAssignedPartnerId
                ? ` · 물류파트너 배정(${validatedPartner.name})`
                : !validatedPartner && prevAssignedPartnerId
                ? ' · 물류파트너 배정 해제'
                : '';

        const setPayload: Record<string, unknown> = {
            final_quote: finalQuoteDoc,
            dispatch: dispatchDoc,
        };
        if (existing.cost_settlement) {
            setPayload['cost_settlement.net_profit_to_corp'] =
                subtotal - (existing.cost_settlement.total_direct_cost || 0);
        }

        const updated = await LogisticsQuote.findByIdAndUpdate(
            id,
            {
                $set: setPayload,
                $push: {
                    status_history: {
                        status: existing.status,
                        actor: auth.user.name || auth.user.email,
                        note: `확정 견적 및 배차 정보 저장 (확정 총액 ₩${totalWithVat.toLocaleString()})${partnerHistorySuffix}`,
                        createdAt: new Date(),
                    },
                },
            },
            { new: true, runValidators: true }
        ).lean();

        if (validatedPartner && validatedPartner.id !== prevAssignedPartnerId) {
            await createNotificationInternal({
                recipient_id: validatedPartner.id,
                sender_id: auth.user.id,
                type: 'logistics',
                title: '새로운 아트물류 배차가 배정되었습니다.',
                message: `[${existing.organization}] ${existing.quote_number} · ${dispatchDoc.confirmed_date || '일정 협의'}`,
                link: '/partner/logistics',
            });
        }

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner/logistics');
        return { success: true, quote: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        console.error('Update Logistics Final Quote Error:', error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function saveLogisticsAdminReply(
    id: string,
    data: {
        admin_reply: string;
        internal_note?: string;
        markAsQuoted?: boolean;
    }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };

        const existing = await LogisticsQuote.findById(id)
            .select('status user_id quote_number')
            .lean<{ status: LogisticsQuoteStatus; user_id?: { toString(): string }; quote_number: string } | null>();
        if (!existing) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        const adminReply = asCleanString(data.admin_reply, 10000) || '';
        const internalNote = asCleanString(data.internal_note, 5000);

        const nextStatus: LogisticsQuoteStatus =
            data.markAsQuoted && (existing.status === 'pending' || existing.status === 'reviewing')
                ? 'quoted'
                : existing.status;

        const updateSet: Record<string, unknown> = {
            admin_reply: adminReply,
            replied_at: new Date(),
            replied_by: auth.user.name || auth.user.email,
            status: nextStatus,
        };
        if (internalNote !== undefined) {
            updateSet.internal_note = internalNote;
        }

        const updated = await LogisticsQuote.findByIdAndUpdate(
            id,
            {
                $set: updateSet,
                $push: {
                    status_history: {
                        status: nextStatus,
                        actor: auth.user.name || auth.user.email,
                        note: data.markAsQuoted ? '관리자 공식 답변 저장 및 확정 견적 안내 완료' : '관리자 답변·내부 메모 저장',
                        createdAt: new Date(),
                    },
                },
            },
            { new: true, runValidators: true }
        ).lean();

        // 로그인 상태에서 신청한 회원이라면 사이트 알림 전송
        if (existing.user_id && adminReply) {
            await createNotificationInternal({
                recipient_id: existing.user_id.toString(),
                sender_id: auth.user.id,
                type: 'logistics',
                title: `아트물류 견적(${existing.quote_number}) 답변이 등록되었습니다.`,
                message: '마이페이지에서 확정 견적 금액과 담당자 안내 내용을 확인해 주세요.',
                link: '/mypage#logistics',
            });
        }

        revalidatePath('/admin');
        revalidatePath('/mypage');
        return { success: true, quote: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        console.error('Save Logistics Reply Error:', error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function deleteLogisticsQuote(id: string) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, deletedFileUrls: [] as string[] };
        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.', deletedFileUrls: [] as string[] };

        const target = await LogisticsQuote.findById(id)
            .select('site_photos artworks contract.signature_storage_url')
            .lean<{
                site_photos?: { url?: string }[];
                artworks?: { photos?: string[] }[];
                contract?: { signature_storage_url?: string };
            } | null>();
        if (!target) return { success: false, error: '물류 견적을 찾을 수 없습니다.', deletedFileUrls: [] as string[] };

        const urlSet = new Set<string>();
        target.site_photos?.forEach((p) => {
            if (p.url) urlSet.add(p.url);
        });
        target.artworks?.forEach((a) => {
            a.photos?.forEach((u) => {
                if (u) urlSet.add(u);
            });
        });
        if (target.contract?.signature_storage_url) {
            urlSet.add(target.contract.signature_storage_url);
        }

        await LogisticsQuote.findByIdAndDelete(id);

        if (urlSet.size > 0) {
            await Promise.allSettled(
                Array.from(urlSet).map((u) =>
                    deleteOwnedObjectIfUnreferenced(u, ['logistics', 'signatures'])
                )
            );
        }

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner/logistics');
        return { success: true, deletedFileUrls: [] as string[] };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error), deletedFileUrls: [] as string[] };
    }
}

const PUBLIC_SIGN_QUOTE_PROJECTION =
    'quote_number sign_token organization name phone email desired_schedule_date desired_return_date trip_type origin_region dest_region packaging installation insurance_enabled requires_site_survey total_pieces total_value_krw artworks estimated_quote final_quote dispatch.confirmed_date dispatch.return_date dispatch.origin_detail_address dispatch.dest_detail_address dispatch.vehicle_info dispatch.handler_team admin_reply status contract createdAt';

export async function getLogisticsPricingConfig() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) {
            return {
                success: false,
                error: auth.error,
                config: { ...DEFAULT_LOGISTICS_CONFIG },
                partnerVehicles: [] as PartnerVehicleItem[],
                consultPhone: DEFAULT_LOGISTICS_CONSULT_PHONE,
                rawConsultPhone: '',
            };
        }
        const conn = await dbConnect();
        if (!conn) {
            return {
                success: true,
                config: { ...DEFAULT_LOGISTICS_CONFIG },
                partnerVehicles: [] as PartnerVehicleItem[],
                consultPhone: DEFAULT_LOGISTICS_CONSULT_PHONE,
                rawConsultPhone: '',
            };
        }
        const { config, partnerVehicles, consultPhone, rawConsultPhone } = await loadPricingConfigInternal();
        return { success: true, config, partnerVehicles, consultPhone, rawConsultPhone };
    } catch (error: unknown) {
        return {
            success: false,
            error: getErrorMessage(error),
            config: { ...DEFAULT_LOGISTICS_CONFIG },
            partnerVehicles: [] as PartnerVehicleItem[],
            consultPhone: DEFAULT_LOGISTICS_CONSULT_PHONE,
            rawConsultPhone: '',
        };
    }
}

export async function updateLogisticsPricingConfig(
    input: Partial<LogisticsPricingConfig> & {
        partnerVehicles?: PartnerVehicleItem[];
        consultPhone?: string;
    }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const allowedKeys = Object.keys(DEFAULT_LOGISTICS_CONFIG) as (keyof LogisticsPricingConfig)[];
        const updateSet: Record<string, unknown> = { updatedBy: auth.user.email };

        for (const key of allowedKeys) {
            if (input[key] !== undefined) {
                if (key === 'initialCapitalBalance') {
                    const num = Number(input[key]);
                    if (Number.isFinite(num)) updateSet[key] = Math.round(num);
                } else {
                    const num = parseNonNegativeNumber(input[key]);
                    if (num !== undefined) {
                        updateSet[key] = num;
                    }
                }
            }
        }

        if (typeof updateSet.roundTripDiscountRate === 'number' && updateSet.roundTripDiscountRate > 0.5) {
            return { success: false, error: '왕복 할인율은 최대 50%(0.5)까지 설정 가능합니다.' };
        }
        if (typeof updateSet.consolidationDiscountRate === 'number' && updateSet.consolidationDiscountRate > 0.7) {
            return { success: false, error: '혼적 할인율은 최대 70%(0.7)까지 설정 가능합니다.' };
        }
        if (typeof updateSet.insuranceRate === 'number' && updateSet.insuranceRate > 0.1) {
            return { success: false, error: '보험요율은 최대 10%(0.1)까지 설정 가능합니다.' };
        }
        if (typeof updateSet.dpMinHandlers === 'number') {
            updateSet.dpMinHandlers = Math.min(Math.max(Math.floor(updateSet.dpMinHandlers), 1), 10);
        }

        if (input.consultPhone !== undefined) {
            const cleanedPhone = String(input.consultPhone)
                .trim()
                .replace(/[^0-9+\-.\s()]/g, '')
                .slice(0, 30);
            updateSet.consultPhone = cleanedPhone;
        }

        if (Array.isArray(input.partnerVehicles)) {
            const validRegions: Region[] = ['capital', 'chungcheong', 'jeolla', 'gyeongsang', 'gangwon_jeju'];
            updateSet.partnerVehicles = input.partnerVehicles
                .slice(0, 50)
                .map((pv, idx) => {
                    const companyName = asCleanString(pv.companyName, 120);
                    const driverName = asCleanString(pv.driverName, 80);
                    const phone = asCleanString(pv.phone, 40);
                    const vehicleSpec = asCleanString(pv.vehicleSpec, 120);
                    if (!companyName || !driverName || !phone || !vehicleSpec) return null;
                    const region: Region = validRegions.includes(pv.region) ? pv.region : 'capital';
                    return {
                        id: asCleanString(pv.id, 60) || `pv-${Date.now()}-${idx}`,
                        region,
                        companyName,
                        driverName,
                        phone,
                        vehicleSpec,
                        isAirRide: Boolean(pv.isAirRide),
                        baseRateNote: asCleanString(pv.baseRateNote, 150) || '',
                        memo: asCleanString(pv.memo, 300) || '',
                    };
                })
                .filter(Boolean);
        }

        const updated = await LogisticsConfig.findOneAndUpdate(
            { singletonKey: 'default' },
            { $set: updateSet },
            { upsert: true, new: true, runValidators: true }
        ).lean();

        if (input.consultPhone !== undefined) {
            const cleanConsultPhone = String(updateSet.consultPhone ?? '');
            const existingSettings = await Settings.findOne({})
                .select('_id')
                .lean<{ _id: unknown } | null>();
            await Settings.findOneAndUpdate(
                existingSettings ? { _id: existingSettings._id } : { key: 'global' },
                { $set: { logisticsPhone: cleanConsultPhone } },
                { upsert: true }
            );
            revalidatePath('/admin/settings');
        }

        revalidatePath('/logistics');
        revalidatePath('/logistics/calculator');
        revalidatePath('/admin');

        return { success: true, config: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        console.error('Update Logistics Config Error:', error);
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 관리자 전용: 전자계약 서명 토큰 발급/조회 (기존 견적에 토큰이 없을 경우 자동 생성)
 */
export async function ensureLogisticsSignToken(id: string) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };
        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };

        const existing = await LogisticsQuote.findById(id)
            .select('sign_token')
            .lean<{ sign_token?: string } | null>();
        if (!existing) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        if (existing.sign_token) {
            return { success: true, signToken: existing.sign_token };
        }

        const newToken = crypto.randomBytes(24).toString('hex');
        const updated = await LogisticsQuote.findByIdAndUpdate(
            id,
            { $set: { sign_token: newToken } },
            { new: true }
        ).lean();

        revalidatePath('/admin');
        revalidatePath('/mypage');
        return { success: true, signToken: newToken, quote: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 공개(토큰 인증): 고객 비대면 전자계약서 열람 (내부 메모 제외)
 */
export async function getLogisticsQuoteBySignToken(token: string) {
    try {
        const cleanToken = asCleanString(token, 100);
        if (!cleanToken || !/^[a-f0-9]{32,64}$/.test(cleanToken)) {
            return { success: false, error: '유효하지 않은 전자계약 링크입니다.' };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const [quote, settings] = await Promise.all([
            LogisticsQuote.findOne({ sign_token: cleanToken })
                .select(PUBLIC_SIGN_QUOTE_PROJECTION)
                .lean(),
            Settings.findOne({})
                .select('companyName businessNumber representative address phone email bankName accountNumber accountHolder')
                .lean(),
        ]);

        if (!quote) {
            return { success: false, error: '해당 전자계약서를 찾을 수 없습니다.' };
        }

        return {
            success: true,
            quote: JSON.parse(JSON.stringify(quote)),
            settings: settings ? JSON.parse(JSON.stringify(settings)) : null,
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 공개(토큰 인증): 고객 전자계약 자필 서명 제출 -> DB 저장 및 상태 'confirmed' 자동 전환
 */
export async function signLogisticsContract(
    token: string,
    payload: {
        signerName: string;
        signatureDataUrl: string;
        signatureStorageUrl?: string;
        agreedTerms: boolean;
    }
) {
    try {
        const cleanToken = asCleanString(token, 100);
        if (!cleanToken || !/^[a-f0-9]{32,64}$/.test(cleanToken)) {
            return { success: false, error: '유효하지 않은 전자계약 링크입니다.' };
        }

        const rl = checkRateLimit(`logistics_sign:${cleanToken}`, 5, 5 * 60 * 1000);
        if (!rl.allowed) {
            return { success: false, error: `요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.` };
        }

        const signerName = asCleanString(payload.signerName, 100);
        if (!signerName) return { success: false, error: '서명자 성함을 입력해 주세요.' };
        if (!payload.agreedTerms) return { success: false, error: '운송 약관 및 보험 고지사항에 동의해 주세요.' };

        const sig = typeof payload.signatureDataUrl === 'string' ? payload.signatureDataUrl.trim() : '';
        const safeStorageUrl = payload.signatureStorageUrl ? sanitizeSafeUrl(payload.signatureStorageUrl) : undefined;
        if (safeStorageUrl && !isAllowedManagedStorageTarget(safeStorageUrl, ['signatures'])) {
            return { success: false, error: '허용되지 않은 서명 스토리지 경로입니다.' };
        }
        const hasValidDataUrl = sig.startsWith('data:image/png;base64,') && sig.length >= 100 && sig.length <= 400_000;
        if (!safeStorageUrl && !hasValidDataUrl) {
            return { success: false, error: '유효한 서명 데이터가 아닙니다. 서명란에 다시 서명해 주세요.' };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const existing = await LogisticsQuote.findOne({ sign_token: cleanToken })
            .select('status contract quote_number organization name estimated_quote.totalWithVat final_quote.totalWithVat')
            .lean<{
                _id: { toString(): string };
                status: LogisticsQuoteStatus;
                contract?: { signed_at?: Date };
                estimated_quote?: { totalWithVat?: number };
                final_quote?: { totalWithVat?: number };
                quote_number: string;
                organization: string;
                name: string;
            } | null>();

        if (!existing) return { success: false, error: '해당 전자계약서를 찾을 수 없습니다.' };
        if (existing.status === 'cancelled') {
            return { success: false, error: '취소된 견적 건은 서명할 수 없습니다.' };
        }
        if (existing.contract?.signed_at) {
            return { success: false, error: '이미 전자서명이 완료된 계약서입니다.' };
        }

        const effectiveTotal =
            Number(existing.final_quote?.totalWithVat) > 0
                ? Number(existing.final_quote?.totalWithVat)
                : Number(existing.estimated_quote?.totalWithVat) || 0;
        // 'reviewing' 등 내부 실사 초안 단계에서는 서명 차단 — 관리자가 확정 견적 발송('quoted') 또는 배차 확정('confirmed') 처리한 건만 서명 허용
        const canSignStatus = existing.status === 'quoted' || existing.status === 'confirmed';
        if (!canSignStatus) {
            return {
                success: false,
                error: '담당자 검토 및 확정 견적 안내가 완료된 후 전자계약 서명이 가능합니다.',
            };
        }
        if (effectiveTotal <= 0) {
            return {
                success: false,
                error: '확정 견적 금액이 산정된 후 전자계약 서명을 진행할 수 있습니다.',
            };
        }

        const nextStatus: LogisticsQuoteStatus = existing.status === 'quoted' ? 'confirmed' : existing.status;

        const signedAt = new Date();
        const updated = await LogisticsQuote.findOneAndUpdate(
            {
                sign_token: cleanToken,
                status: { $in: ['quoted', 'confirmed'] },
                'contract.signed_at': null,
            },
            {
                $set: {
                    status: nextStatus,
                    contract: {
                        signed_at: signedAt,
                        signer_name: signerName,
                        // MongoDB Atlas 512MB 용량 보호: MinIO 경량 WebP URL 저장 성공 시 400KB Base64는 DB에 중복 저장하지 않음
                        ...(safeStorageUrl
                            ? { signature_storage_url: safeStorageUrl, signature_data_url: '' }
                            : { signature_data_url: sig }),
                        agreed_terms: true,
                    },
                },
                $push: {
                    status_history: {
                        status: nextStatus,
                        actor: `${existing.organization} (${signerName})`,
                        note: '고객 비대면 전자계약 서명 완료 (배차 확정 자동 전환)',
                        createdAt: signedAt,
                    },
                },
            },
            { new: true, runValidators: true }
        )
            .select(PUBLIC_SIGN_QUOTE_PROJECTION)
            .lean();

        if (!updated) {
            return { success: false, error: '이미 서명이 완료되었거나 처리할 수 없습니다.' };
        }

        await notifyAdmins({
            type: 'logistics',
            title: `아트물류 전자계약(${existing.quote_number}) 서명이 완료되었습니다.`,
            message: `[${existing.organization}] ${signerName}님이 확정 견적서에 전자서명하여 배차 확정 단계로 전환되었습니다.`,
            link: '/admin?tab=logistics',
        });

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath(`/logistics/sign/${cleanToken}`);

        return { success: true, quote: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        console.error('Sign Logistics Contract Error:', error);
        return { success: false, error: getErrorMessage(error, '전자서명 처리에 실패했습니다.') };
    }
}

/**
 * 관리자 전용: 현장 실사 / 작품 컨디션 사진 추가 (Firebase Storage WebP URL DB 기록)
 */
export async function addLogisticsSitePhoto(
    id: string,
    photo: {
        url: string;
        category: 'site_survey' | 'artwork' | 'before_load' | 'after_install';
        caption?: string;
    }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };
        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };

        const safeUrl = sanitizeSafeUrl(photo.url);
        if (!safeUrl) return { success: false, error: '유효하지 않은 이미지 URL입니다.' };
        if (!isAllowedManagedStorageTarget(safeUrl, ['logistics'])) {
            return { success: false, error: '허용되지 않은 이미지 경로입니다.' };
        }

        const validCategories = ['site_survey', 'artwork', 'before_load', 'after_install'] as const;
        const category = validCategories.includes(photo.category) ? photo.category : 'site_survey';
        const caption = asCleanString(photo.caption, 200);

        const existing = await LogisticsQuote.findById(id)
            .select('status site_photos')
            .lean<{ status: LogisticsQuoteStatus; site_photos?: ILogisticsSitePhoto[] } | null>();
        if (!existing) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };
        if ((existing.site_photos?.length || 0) >= 30) {
            return { success: false, error: '사진은 견적당 최대 30장까지 등록할 수 있습니다.' };
        }

        const updated = await LogisticsQuote.findByIdAndUpdate(
            id,
            {
                $push: {
                    site_photos: {
                        url: safeUrl,
                        category,
                        caption,
                        uploadedBy: auth.user.name || auth.user.email,
                        uploadedAt: new Date(),
                    },
                    status_history: {
                        status: existing.status,
                        actor: auth.user.name || auth.user.email,
                        note: `현장·작품 사진 등록 (${category})${caption ? `: ${caption}` : ''}`,
                        createdAt: new Date(),
                    },
                },
            },
            { new: true }
        ).lean();

        revalidatePath('/admin');
        revalidatePath('/partner/logistics');
        return { success: true, quote: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}
/**
 * 관리자 전용: 현장 실사 / 작품 컨디션 사진 삭제
 */
export async function removeLogisticsSitePhoto(id: string, url: string) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };
        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };

        const safeUrl = sanitizeSafeUrl(url);
        if (!safeUrl) return { success: false, error: '유효하지 않은 이미지 URL입니다.' };

        const existing = await LogisticsQuote.findById(id)
            .select('status')
            .lean<{ status: LogisticsQuoteStatus } | null>();
        if (!existing) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        const updated = await LogisticsQuote.findByIdAndUpdate(
            id,
            {
                $pull: {
                    site_photos: { url: safeUrl },
                    'artworks.$[].photos': safeUrl,
                },
                $push: {
                    status_history: {
                        status: existing.status,
                        actor: auth.user.name || auth.user.email,
                        note: '현장·작품 사진 삭제 (DB 및 Storage 정리)',
                        createdAt: new Date(),
                    },
                },
            },
            { new: true }
        ).lean();

        if (!updated) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        await deleteOwnedObjectIfUnreferenced(safeUrl, ['logistics', 'signatures']);

        revalidatePath('/admin');
        revalidatePath('/partner/logistics');
        return { success: true, quote: JSON.parse(JSON.stringify(updated)), deletedUrl: safeUrl };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 공개: 30초 간편 상담 요청 (Consultation-First UI) -> LogisticsQuote 영구 저장
 */
export interface CreateQuickConsultInput {
    customer_segment: CustomerSegment;
    service_package: ServicePackage;
    organization: string;
    name: string;
    phone: string;
    email?: string;
    origin_region: Region;
    dest_region: Region;
    desired_schedule_date?: string;
    desired_return_date?: string;
    approx_pieces?: number;
    needs_condition_report?: boolean;
    memo?: string;
    site_photos?: { url: string; category?: 'site_survey' | 'artwork'; caption?: string }[];
}

export async function createQuickLogisticsConsult(input: CreateQuickConsultInput) {
    try {
        const organization = asCleanString(input.organization, 150);
        const name = asCleanString(input.name, 100);
        const phone = asCleanString(input.phone, 40);
        const email = asCleanString(input.email, 200) || '';
        if (!organization || !name || !phone) {
            return { success: false, error: '기관/작가명, 담당자 성함, 연락처는 필수 입력 항목입니다.' };
        }

        const rlKey = `logistics_quick:${phone.replace(/[^0-9]/g, '') || name}`;
        const rl = checkRateLimit(rlKey, 5, 5 * 60 * 1000);
        if (!rl.allowed) {
            return { success: false, error: `상담 요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.` };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const validSegments: CustomerSegment[] = ['association', 'public_b2g', 'gallery_fair', 'rental_internal'];
        const customerSegment: CustomerSegment = validSegments.includes(input.customer_segment)
            ? input.customer_segment
            : 'association';
        const validPackages: ServicePackage[] = [
            'basic_transport',
            'transport_dp',
            'regional_shuttle',
            'crate_storage',
        ];
        const servicePackage: ServicePackage = validPackages.includes(input.service_package)
            ? input.service_package
            : 'basic_transport';

        const validRegions: Region[] = ['capital', 'chungcheong', 'jeolla', 'gyeongsang', 'gangwon_jeju'];
        const originRegion: Region = validRegions.includes(input.origin_region) ? input.origin_region : 'jeolla';
        const destRegion: Region = validRegions.includes(input.dest_region) ? input.dest_region : 'capital';
        const approxPieces = Math.min(Math.max(Math.floor(Number(input.approx_pieces) || 1), 0), 500);

        const tripType: TripType =
            servicePackage === 'regional_shuttle'
                ? 'consolidation'
                : input.desired_return_date
                ? 'round_trip'
                : 'one_way';
        const installation: InstallationOption = servicePackage === 'transport_dp' ? 'laser' : 'none';
        const packaging: PackagingOption =
            servicePackage === 'crate_storage'
                ? 'crate'
                : servicePackage === 'transport_dp'
                ? 'museum'
                : 'standard';

        const { config: pricingConfig } = await loadPricingConfigInternal();
        const defaultHandlers = servicePackage === 'transport_dp' ? Math.max(pricingConfig.dpMinHandlers || 3, 3) : 2;

        const session = await getServerSession(authOptions);
        const userId = session?.user?.id && isValidObjectId(session.user.id) ? session.user.id : undefined;

        const datePrefix = getKstYmdCompact();
        const randomCode = crypto.randomBytes(2).toString('hex').toUpperCase();
        const quoteNumber = `AF-LOG-${datePrefix}-${randomCode}`;
        const signToken = crypto.randomBytes(24).toString('hex');

        const sanitizedPhotos: ILogisticsSitePhoto[] = Array.isArray(input.site_photos)
            ? input.site_photos
                  .slice(0, 5)
                  .map((p) => {
                      const safeUrl = sanitizeSafeUrl(p.url);
                      if (!safeUrl || !isAllowedManagedStorageTarget(safeUrl, ['logistics'])) return null;
                      return {
                          url: safeUrl,
                          category: p.category === 'artwork' ? 'artwork' : 'site_survey',
                          caption: asCleanString(p.caption, 200),
                          uploadedBy: `${organization} (${name})`,
                          uploadedAt: new Date(),
                      } as ILogisticsSitePhoto;
                  })
                  .filter((p): p is ILogisticsSitePhoto => Boolean(p))
            : [];

        const quote = await LogisticsQuote.create({
            quote_number: quoteNumber,
            sign_token: signToken,
            intake_type: 'quick_consult',
            customer_segment: customerSegment,
            service_package: servicePackage,
            needs_condition_report: Boolean(input.needs_condition_report || customerSegment === 'public_b2g'),
            is_rental_cost_only: customerSegment === 'rental_internal',
            user_id: userId,
            organization,
            name,
            phone,
            email: email.toLowerCase(),
            desired_schedule_date: asCleanString(input.desired_schedule_date, 40) || undefined,
            desired_return_date: asCleanString(input.desired_return_date, 40) || undefined,
            memo: asCleanString(input.memo, 3000) || undefined,
            trip_type: tripType,
            origin_region: originRegion,
            dest_region: destRegion,
            origin_elevator: 'cargo',
            dest_elevator: 'cargo',
            ladder_truck: false,
            packaging,
            installation,
            insurance_enabled: true,
            requires_site_survey: servicePackage === 'crate_storage' || servicePackage === 'transport_dp',
            total_pieces: approxPieces,
            total_value_krw: 0,
            artworks: [],
            site_photos: sanitizedPhotos,
            estimated_quote: {
                recommendedTruck: '1톤 미술품 전용 탑차',
                handlersCount: defaultHandlers,
                baseVehicleCost: 0,
                laborCost: 0,
                packagingCost: 0,
                installCost: 0,
                ladderCost: 0,
                insuranceCost: 0,
                customItems: [],
                extraAdjustment: 0,
                subtotal: 0,
                vat: 0,
                totalWithVat: 0,
            },
            status: 'pending',
            status_history: [
                {
                    status: 'pending',
                    actor: `${organization} (${name})`,
                    note: `간편 상담 접수 (약 ${approxPieces}점 · 담당자 확인/실사 후 견적 산출)`,
                    createdAt: new Date(),
                },
            ],
        });

        await notifyAdmins({
            type: 'logistics',
            title: '신규 아트물류 간편 상담이 접수되었습니다.',
            message: `[${organization}] ${name}님 (${phone}) · 약 ${approxPieces}점`,
            link: '/admin?tab=logistics',
        });

        revalidatePath('/admin');
        revalidatePath('/mypage');
        return { success: true, quoteId: quote._id.toString(), quoteNumber: quote.quote_number };
    } catch (error: unknown) {
        console.error('Create Quick Consult Error:', error);
        return { success: false, error: getErrorMessage(error, '간편 상담 접수에 실패했습니다.') };
    }
}

/**
 * 관리자 전용: 현장 실사 견적표 작성 및 저장 (신규 현장 생성 또는 기존 접수 건 실사 업데이트)
 */
export interface SaveFieldSurveyInput {
    quoteId?: string;
    organization: string;
    name: string;
    phone: string;
    email?: string;
    customer_segment: CustomerSegment;
    service_package: ServicePackage;
    needs_condition_report: boolean;
    is_rental_cost_only: boolean;
    trip_type: TripType;
    origin_region: Region;
    dest_region: Region;
    origin_elevator: ElevatorType;
    dest_elevator: ElevatorType;
    ladder_truck: boolean;
    packaging: PackagingOption;
    installation: InstallationOption;
    insurance_enabled: boolean;
    desired_schedule_date?: string;
    desired_return_date?: string;
    memo?: string;
    artworks: ArtworkItem[];
    site_survey: LogisticsSiteSurvey;
    b2g_docs?: LogisticsB2GDocs;
    finalQuote: {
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
    };
    dispatch?: ILogisticsDispatch;
    newPhotos?: { url: string; category: 'site_survey' | 'artwork' | 'before_load' | 'after_install'; caption?: string }[];
    nextStatus?: LogisticsQuoteStatus;
}

export async function saveFieldSurveyQuote(input: SaveFieldSurveyInput) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const organization = asCleanString(input.organization, 150);
        const name = asCleanString(input.name, 100);
        const phone = asCleanString(input.phone, 40);
        if (!organization || !name || !phone) {
            return { success: false, error: '기관/작가명, 담당자, 연락처는 필수입니다.' };
        }

        const sanitizedArtworks = sanitizeArtworksList(input.artworks);
        const totalPieces = sanitizedArtworks.reduce((acc, a) => acc + a.quantity, 0);
        const totalValueKRW = sanitizedArtworks.reduce((acc, a) => acc + a.declaredValue * 10000, 0);

        const fq = input.finalQuote;
        const baseVehicleCost = parseNonNegativeNumber(fq.baseVehicleCost) ?? 0;
        const laborCost = parseNonNegativeNumber(fq.laborCost) ?? 0;
        const packagingCost = parseNonNegativeNumber(fq.packagingCost) ?? 0;
        const installCost = parseNonNegativeNumber(fq.installCost) ?? 0;
        const ladderCost = parseNonNegativeNumber(fq.ladderCost) ?? 0;
        const insuranceCost = parseNonNegativeNumber(fq.insuranceCost) ?? 0;
        const customItems = sanitizeCustomItems(fq.customItems);
        const customSum = customItems.reduce((acc, item) => acc + item.amount, 0);
        const extraAdjustment = Number.isFinite(Number(fq.extraAdjustment)) ? Math.round(Number(fq.extraAdjustment)) : 0;

        const subtotal = Math.max(
            0,
            baseVehicleCost + laborCost + packagingCost + installCost + ladderCost + insuranceCost + customSum + extraAdjustment
        );
        const vat = Math.round(subtotal * 0.1);
        const totalWithVat = subtotal + vat;

        const finalQuoteDoc: ILogisticsQuoteBreakdown = {
            recommendedTruck: asCleanString(fq.recommendedTruck, 120) || '1톤 미술품 전용 탑차',
            handlersCount: Math.min(Math.max(Math.floor(Number(fq.handlersCount) || 2), 1), 20),
            baseVehicleCost,
            laborCost,
            packagingCost,
            installCost,
            ladderCost,
            insuranceCost,
            customItems,
            extraAdjustment,
            adjustmentNote: asCleanString(fq.adjustmentNote, 500),
            subtotal,
            vat,
            totalWithVat,
            updatedBy: auth.user.email,
            updatedAt: new Date(),
        };

        const sv = input.site_survey || {};
        const surveyDoc: LogisticsSiteSurvey = {
            surveyed_at: asCleanString(sv.surveyed_at, 40) || getKstYmd(),
            surveyed_by: asCleanString(sv.surveyed_by, 80) || auth.user.name || auth.user.email,
            origin_floor: asCleanString(sv.origin_floor, 30),
            origin_ev_width_cm: parseNonNegativeNumber(sv.origin_ev_width_cm),
            origin_ev_depth_cm: parseNonNegativeNumber(sv.origin_ev_depth_cm),
            origin_ev_height_cm: parseNonNegativeNumber(sv.origin_ev_height_cm),
            origin_ev_load_kg: parseNonNegativeNumber(sv.origin_ev_load_kg),
            origin_door_width_cm: parseNonNegativeNumber(sv.origin_door_width_cm),
            origin_dock_height_m: parseNonNegativeNumber(sv.origin_dock_height_m),
            origin_stair_note: asCleanString(sv.origin_stair_note, 300),
            dest_floor: asCleanString(sv.dest_floor, 30),
            dest_ev_width_cm: parseNonNegativeNumber(sv.dest_ev_width_cm),
            dest_ev_depth_cm: parseNonNegativeNumber(sv.dest_ev_depth_cm),
            dest_ev_height_cm: parseNonNegativeNumber(sv.dest_ev_height_cm),
            dest_ev_load_kg: parseNonNegativeNumber(sv.dest_ev_load_kg),
            dest_door_width_cm: parseNonNegativeNumber(sv.dest_door_width_cm),
            dest_dock_height_m: parseNonNegativeNumber(sv.dest_dock_height_m),
            dest_wall_type: sv.dest_wall_type,
            dest_stair_note: asCleanString(sv.dest_stair_note, 300),
            ladder_accessible: Boolean(sv.ladder_accessible),
            night_or_weekend: Boolean(sv.night_or_weekend),
            overnight_trip: Boolean(sv.overnight_trip),
            partner_vehicle_needed: Boolean(sv.partner_vehicle_needed),
            survey_memo: asCleanString(sv.survey_memo, 2000),
        };

        const dispatchDoc: ILogisticsDispatch = {
            confirmed_date: asCleanString(input.dispatch?.confirmed_date, 50) || '',
            return_date: asCleanString(input.dispatch?.return_date, 50) || '',
            origin_detail_address: asCleanString(input.dispatch?.origin_detail_address, 300) || '',
            dest_detail_address: asCleanString(input.dispatch?.dest_detail_address, 300) || '',
            vehicle_info: asCleanString(input.dispatch?.vehicle_info, 150) || '',
            handler_team: asCleanString(input.dispatch?.handler_team, 150) || '',
            is_partner_vehicle: Boolean(input.dispatch?.is_partner_vehicle || surveyDoc.partner_vehicle_needed),
            partner_company: asCleanString(input.dispatch?.partner_company, 120) || '',
            partner_driver_phone: asCleanString(input.dispatch?.partner_driver_phone, 40) || '',
            dispatch_memo: asCleanString(input.dispatch?.dispatch_memo, 1000) || '',
            packing_materials: input.dispatch?.packing_materials || {},
        };

        const b2gDocs: LogisticsB2GDocs = {
            comparison_quote: Boolean(input.b2g_docs?.comparison_quote),
            business_license: Boolean(input.b2g_docs?.business_license),
            bank_copy: Boolean(input.b2g_docs?.bank_copy),
            insurance_cert: Boolean(input.b2g_docs?.insurance_cert),
            pre_registration: Boolean(input.b2g_docs?.pre_registration),
        };

        const addedPhotos: ILogisticsSitePhoto[] = Array.isArray(input.newPhotos)
            ? input.newPhotos
                  .slice(0, 15)
                  .map((p) => {
                      const safeUrl = sanitizeSafeUrl(p.url);
                      if (!safeUrl) return null;
                      return {
                          url: safeUrl,
                          category: p.category || 'site_survey',
                          caption: asCleanString(p.caption, 200),
                          uploadedBy: auth.user.name || auth.user.email,
                          uploadedAt: new Date(),
                      } as ILogisticsSitePhoto;
                  })
                  .filter((p): p is ILogisticsSitePhoto => Boolean(p))
            : [];

        const hasSurveyTrigger =
            sanitizedArtworks.some((a) => a.type === 'installation') ||
            Boolean(surveyDoc.partner_vehicle_needed || input.ladder_truck);

        const nextStatus: LogisticsQuoteStatus =
            input.nextStatus && VALID_STATUSES.includes(input.nextStatus) ? input.nextStatus : 'quoted';

        if (input.quoteId && isValidObjectId(input.quoteId)) {
            const existing = await LogisticsQuote.findById(input.quoteId)
                .select('sign_token cost_settlement dispatch.packing_materials dispatch.assigned_partner_id site_photos requires_site_survey')
                .lean<{
                    sign_token?: string;
                    cost_settlement?: { total_direct_cost?: number };
                    dispatch?: {
                        packing_materials?: Record<string, number>;
                        assigned_partner_id?: mongoose.Types.ObjectId;
                    };
                    site_photos?: { url?: string }[];
                    requires_site_survey?: boolean;
                } | null>();
            if (!existing) return { success: false, error: '대상 견적을 찾을 수 없습니다.' };

            // 기존 포장 자재 수량 보존 (현장 실사 탭에서 미전달 시 빈 객체로 덮어쓰지 않음)
            const preservedMaterials =
                input.dispatch?.packing_materials !== undefined
                    ? dispatchDoc.packing_materials
                    : existing.dispatch?.packing_materials || {};

            // 중복 사진 방지 (기존 site_photos에 없는 신규 사진·작품 사진만 추가)
            const existingUrls = new Set(
                (existing.site_photos || []).map((p) => p.url).filter((u): u is string => Boolean(u))
            );
            const dedupedNewPhotos: ILogisticsSitePhoto[] = [];
            for (const p of addedPhotos) {
                if (!existingUrls.has(p.url)) {
                    existingUrls.add(p.url);
                    dedupedNewPhotos.push(p);
                }
            }
            sanitizedArtworks.forEach((art, idx) => {
                art.photos?.forEach((url) => {
                    if (!existingUrls.has(url)) {
                        existingUrls.add(url);
                        dedupedNewPhotos.push({
                            url,
                            category: 'artwork',
                            caption: `[작품 #${idx + 1}] ${art.title}`,
                            uploadedBy: auth.user.name || auth.user.email,
                            uploadedAt: new Date(),
                        });
                    }
                });
            });

            const signToken = existing.sign_token || crypto.randomBytes(24).toString('hex');
            const setFields: Record<string, unknown> = {
                sign_token: signToken,
                organization,
                name,
                phone,
                email: (asCleanString(input.email, 200) || '').toLowerCase(),
                customer_segment: input.customer_segment,
                service_package: input.service_package,
                needs_condition_report: Boolean(input.needs_condition_report),
                is_rental_cost_only: Boolean(input.is_rental_cost_only),
                trip_type: input.trip_type,
                origin_region: input.origin_region,
                dest_region: input.dest_region,
                origin_elevator: input.origin_elevator,
                dest_elevator: input.dest_elevator,
                ladder_truck: Boolean(input.ladder_truck),
                packaging: input.packaging,
                installation: input.installation,
                insurance_enabled: Boolean(input.insurance_enabled),
                requires_site_survey: Boolean(existing.requires_site_survey || hasSurveyTrigger),
                desired_schedule_date: asCleanString(input.desired_schedule_date, 40) || undefined,
                desired_return_date: asCleanString(input.desired_return_date, 40) || undefined,
                memo: asCleanString(input.memo, 3000) || undefined,
                total_pieces: totalPieces,
                total_value_krw: totalValueKRW,
                artworks: sanitizedArtworks,
                site_survey: surveyDoc,
                b2g_docs: b2gDocs,
                final_quote: finalQuoteDoc,
                dispatch: {
                    ...dispatchDoc,
                    ...(existing.dispatch?.assigned_partner_id
                        ? { assigned_partner_id: existing.dispatch.assigned_partner_id }
                        : {}),
                    packing_materials: preservedMaterials,
                },
                status: nextStatus,
            };
            if (existing.cost_settlement) {
                setFields['cost_settlement.net_profit_to_corp'] =
                    subtotal - (existing.cost_settlement.total_direct_cost || 0);
            }

            const updateQuery: Record<string, unknown> = {
                $set: setFields,
                $push: {
                    status_history: {
                        status: nextStatus,
                        actor: auth.user.name || auth.user.email,
                        note: `현장 실사 견적표 저장 (확정 총액 ₩${totalWithVat.toLocaleString()})`,
                        createdAt: new Date(),
                    },
                    ...(dedupedNewPhotos.length > 0 ? { site_photos: { $each: dedupedNewPhotos } } : {}),
                },
            };

            const updated = await LogisticsQuote.findByIdAndUpdate(input.quoteId, updateQuery, {
                new: true,
                runValidators: true,
            }).lean();

            revalidatePath('/admin');
            revalidatePath('/mypage');
            return { success: true, quote: JSON.parse(JSON.stringify(updated)), signToken };
        }

        // 신규 현장 실사 견적 생성
        const datePrefix = getKstYmdCompact();
        const randomCode = crypto.randomBytes(2).toString('hex').toUpperCase();
        const quoteNumber = `AF-LOG-${datePrefix}-${randomCode}`;
        const signToken = crypto.randomBytes(24).toString('hex');

        const created = await LogisticsQuote.create({
            quote_number: quoteNumber,
            sign_token: signToken,
            intake_type: 'field_survey',
            customer_segment: input.customer_segment,
            service_package: input.service_package,
            needs_condition_report: Boolean(input.needs_condition_report),
            is_rental_cost_only: Boolean(input.is_rental_cost_only),
            organization,
            name,
            phone,
            email: (asCleanString(input.email, 200) || '').toLowerCase(),
            desired_schedule_date: asCleanString(input.desired_schedule_date, 40) || undefined,
            desired_return_date: asCleanString(input.desired_return_date, 40) || undefined,
            memo: asCleanString(input.memo, 3000) || undefined,
            trip_type: input.trip_type,
            origin_region: input.origin_region,
            dest_region: input.dest_region,
            origin_elevator: input.origin_elevator,
            dest_elevator: input.dest_elevator,
            ladder_truck: Boolean(input.ladder_truck),
            packaging: input.packaging,
            installation: input.installation,
            insurance_enabled: Boolean(input.insurance_enabled),
            requires_site_survey: true,
            total_pieces: totalPieces,
            total_value_krw: totalValueKRW,
            artworks: sanitizedArtworks,
            estimated_quote: finalQuoteDoc,
            final_quote: finalQuoteDoc,
            dispatch: dispatchDoc,
            b2g_docs: b2gDocs,
            site_survey: surveyDoc,
            site_photos: addedPhotos,
            status: nextStatus,
            status_history: [
                {
                    status: nextStatus,
                    actor: auth.user.name || auth.user.email,
                    note: `현장 실사 견적표 신규 등록 (확정 총액 ₩${totalWithVat.toLocaleString()})`,
                    createdAt: new Date(),
                },
            ],
        });

        revalidatePath('/admin');
        return { success: true, quote: JSON.parse(JSON.stringify(created)), signToken };
    } catch (error: unknown) {
        console.error('Save Field Survey Error:', error);
        return { success: false, error: getErrorMessage(error, '현장 실사 견적 저장에 실패했습니다.') };
    }
}

/**
 * 관리자 전용: 건별 직접 실행원가(실비) 정산 & 법인 귀속 순수익 DB 저장
 */
export async function updateLogisticsCostSettlement(
    id: string,
    data: {
        labor_cost: number;
        fuel_toll_cost: number;
        lodging_meal_cost: number;
        material_cost: number;
        partner_vehicle_cost: number;
        misc_cost: number;
        settled: boolean;
        settlement_note?: string;
    }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };
        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };

        const existing = await LogisticsQuote.findById(id)
            .select('status final_quote estimated_quote')
            .lean<{
                status: LogisticsQuoteStatus;
                final_quote?: { subtotal?: number };
                estimated_quote?: { subtotal?: number };
            } | null>();
        if (!existing) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        const labor_cost = parseNonNegativeNumber(data.labor_cost) ?? 0;
        const fuel_toll_cost = parseNonNegativeNumber(data.fuel_toll_cost) ?? 0;
        const lodging_meal_cost = parseNonNegativeNumber(data.lodging_meal_cost) ?? 0;
        const material_cost = parseNonNegativeNumber(data.material_cost) ?? 0;
        const partner_vehicle_cost = parseNonNegativeNumber(data.partner_vehicle_cost) ?? 0;
        const misc_cost = parseNonNegativeNumber(data.misc_cost) ?? 0;

        const total_direct_cost =
            labor_cost + fuel_toll_cost + lodging_meal_cost + material_cost + partner_vehicle_cost + misc_cost;
        const supplyPrice = existing.final_quote?.subtotal ?? existing.estimated_quote?.subtotal ?? 0;
        const net_profit_to_corp = supplyPrice - total_direct_cost;

        const updated = await LogisticsQuote.findByIdAndUpdate(
            id,
            {
                $set: {
                    cost_settlement: {
                        labor_cost,
                        fuel_toll_cost,
                        lodging_meal_cost,
                        material_cost,
                        partner_vehicle_cost,
                        misc_cost,
                        total_direct_cost,
                        net_profit_to_corp,
                        settled: Boolean(data.settled),
                        settled_at: data.settled ? new Date() : undefined,
                        settlement_note: asCleanString(data.settlement_note, 500) || '',
                    },
                },
                $push: {
                    status_history: {
                        status: existing.status,
                        actor: auth.user.name || auth.user.email,
                        note: `실비 원가 정산 저장 (직접원가 ₩${total_direct_cost.toLocaleString()} / 법인 순수익 ₩${net_profit_to_corp.toLocaleString()})`,
                        createdAt: new Date(),
                    },
                },
            },
            { new: true, runValidators: true }
        ).lean();

        revalidatePath('/admin');
        revalidatePath('/partner/logistics');
        return { success: true, quote: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 관리자 전용: 파이프라인 · 서비스 상품 · 관공서(B2G) 5종 행정서류 체크 업데이트
 */
export async function updateLogisticsB2GAndMeta(
    id: string,
    data: {
        customer_segment: CustomerSegment;
        service_package: ServicePackage;
        needs_condition_report: boolean;
        is_rental_cost_only: boolean;
        b2g_docs: LogisticsB2GDocs;
    }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };
        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };

        const existing = await LogisticsQuote.findById(id)
            .select('status')
            .lean<{ status: LogisticsQuoteStatus } | null>();
        if (!existing) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        const updated = await LogisticsQuote.findByIdAndUpdate(
            id,
            {
                $set: {
                    customer_segment: data.customer_segment,
                    service_package: data.service_package,
                    needs_condition_report: Boolean(data.needs_condition_report),
                    is_rental_cost_only: Boolean(data.is_rental_cost_only),
                    b2g_docs: {
                        comparison_quote: Boolean(data.b2g_docs?.comparison_quote),
                        business_license: Boolean(data.b2g_docs?.business_license),
                        bank_copy: Boolean(data.b2g_docs?.bank_copy),
                        insurance_cert: Boolean(data.b2g_docs?.insurance_cert),
                        pre_registration: Boolean(data.b2g_docs?.pre_registration),
                    },
                },
                $push: {
                    status_history: {
                        status: existing.status,
                        actor: auth.user.name || auth.user.email,
                        note: '파이프라인·관공서(B2G) 행정서류 체크 내역 저장',
                        createdAt: new Date(),
                    },
                },
            },
            { new: true, runValidators: true }
        ).lean();

        if (!updated) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };
        revalidatePath('/admin');
        return { success: true, quote: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

/**
 * 비회원·회원 공용 공개 아트물류 견적 진행 조회 (견적번호 + 신청자 연락처 일치 검증)
 * 내부 메모·원가정산·협력기사 개인 연락처 등 민감 정보는 완전히 제외하여 반환합니다.
 */
export async function lookupPublicLogisticsQuote(quoteNumber: string, phone: string) {
    try {
        const cleanNo = asCleanString(quoteNumber, 60)?.toUpperCase();
        const cleanPhone = asCleanString(phone, 40);
        if (!cleanNo || !cleanPhone) {
            return { success: false, error: '견적번호와 신청 시 입력한 연락처를 모두 입력해 주세요.' };
        }

        const inputDigits = cleanPhone.replace(/\D/g, '');
        if (inputDigits.length < 8) {
            return { success: false, error: '연락처를 정확히 입력해 주세요.' };
        }

        const rlNo = checkRateLimit(`logistics_lookup:${cleanNo}`, 10, 5 * 60 * 1000);
        const rlPhone = checkRateLimit(`logistics_lookup_phone:${inputDigits}`, 20, 10 * 60 * 1000);
        if (!rlNo.allowed || !rlPhone.allowed) {
            const wait = Math.max(rlNo.retryAfterSec || 0, rlPhone.retryAfterSec || 0);
            return { success: false, error: `조회 요청이 너무 많습니다. ${wait}초 후 다시 시도해 주세요.` };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const quote = await LogisticsQuote.findOne({ quote_number: cleanNo })
            .select(
                'quote_number sign_token intake_type service_package organization name phone desired_schedule_date desired_return_date trip_type origin_region dest_region total_pieces artworks estimated_quote final_quote dispatch.confirmed_date dispatch.return_date dispatch.vehicle_info status admin_reply replied_at contract.signed_at contract.signer_name createdAt updatedAt'
            )
            .lean<{
                phone?: string;
                status?: LogisticsQuoteStatus;
                sign_token?: string;
                contract?: { signed_at?: Date; signer_name?: string };
                [key: string]: unknown;
            } | null>();

        if (!quote) {
            return { success: false, error: '일치하는 견적 내역을 찾을 수 없습니다. 견적번호와 연락처를 확인해 주세요.' };
        }

        const storedDigits = (quote.phone || '').replace(/\D/g, '');
        if (!storedDigits || storedDigits !== inputDigits) {
            return { success: false, error: '일치하는 견적 내역을 찾을 수 없습니다. 견적번호와 연락처를 확인해 주세요.' };
        }

        const canExposeSignToken =
            quote.status === 'quoted' ||
            quote.status === 'confirmed' ||
            Boolean(quote.contract?.signed_at);

        // 연락처 마스킹 및 미확정/취소 상태 sign_token 차단 후 반환
        const serializedQuote = JSON.parse(JSON.stringify(quote));
        if (!canExposeSignToken) {
            delete serializedQuote.sign_token;
        }
        const safeQuote = {
            ...serializedQuote,
            phone: storedDigits.length >= 8
                ? `${storedDigits.slice(0, 3)}-****-${storedDigits.slice(-4)}`
                : '****',
        };

        return { success: true, quote: safeQuote };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, '견적 조회 중 오류가 발생했습니다.') };
    }
}
