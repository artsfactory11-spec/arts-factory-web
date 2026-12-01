'use server';

import { revalidatePath } from 'next/cache';
import { getServerSession } from 'next-auth';
import dbConnect from '@/lib/mongodb';
import { authOptions } from '@/lib/auth';
import LogisticsQuote, {
    ILogisticsArtworkItem,
    ILogisticsDispatch,
    ILogisticsQuoteBreakdown,
    LogisticsQuoteStatus,
} from '@/models/LogisticsQuote';
import LogisticsConfig from '@/models/LogisticsConfig';
import Inquiry from '@/models/Inquiry';
import {
    requireAdmin,
    isValidObjectId,
    asCleanString,
    parseNonNegativeNumber,
    getErrorMessage,
} from '@/lib/auth-guards';
import { checkRateLimit } from '@/lib/rate-limit';
import { validateSchema, vString, vEmail, vEnum, vBoolean } from '@/lib/validation';
import { createNotificationInternal, notifyAdmins } from '@/lib/notifications';
import {
    ArtworkItem,
    DEFAULT_LOGISTICS_CONFIG,
    ElevatorType,
    InstallationOption,
    LogisticsPricingConfig,
    PackagingOption,
    Region,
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

async function loadPricingConfigInternal(): Promise<LogisticsPricingConfig> {
    const doc = await LogisticsConfig.findOne({ singletonKey: 'default' })
        .lean<Partial<LogisticsPricingConfig> | null>();
    if (!doc) return { ...DEFAULT_LOGISTICS_CONFIG };
    const merged: LogisticsPricingConfig = { ...DEFAULT_LOGISTICS_CONFIG };
    (Object.keys(DEFAULT_LOGISTICS_CONFIG) as (keyof LogisticsPricingConfig)[]).forEach((key) => {
        const val = doc[key];
        if (typeof val === 'number' && Number.isFinite(val)) {
            merged[key] = val;
        }
    });
    return merged;
}

export interface CreateLogisticsQuoteInput {
    quoteNumber?: string;
    organization: string;
    name: string;
    phone: string;
    email: string;
    desired_schedule_date?: string;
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

        const sanitizedArtworks: ILogisticsArtworkItem[] = input.artworks.map((a, idx) => {
            const type = ['painting', 'glass_frame', 'sculpture', 'installation'].includes(a.type)
                ? a.type
                : 'painting';
            const sizeTier = ['10', '30', '50', '100', '120'].includes(a.sizeTier) ? a.sizeTier : '30';
            const quantity = Math.min(Math.max(Math.floor(Number(a.quantity) || 1), 1), 500);
            const declaredValue = Math.max(Math.floor(Number(a.declaredValue) || 0), 0);

            return {
                id: asCleanString(a.id, 60) || `art-${idx + 1}`,
                title: asCleanString(a.title, 200) || `작품 ${idx + 1}`,
                type,
                sizeTier,
                width: parseNonNegativeNumber(a.width),
                height: parseNonNegativeNumber(a.height),
                depth: parseNonNegativeNumber(a.depth),
                weight: parseNonNegativeNumber(a.weight),
                details: asCleanString(a.details, 1000),
                quantity,
                declaredValue,
            };
        });

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const pricingConfig = await loadPricingConfigInternal();
        const calculated = calculateLogisticsQuote(
            {
                tripType: clean.trip_type,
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

        const session = await getServerSession(authOptions);
        const userId = session?.user?.id && isValidObjectId(session.user.id) ? session.user.id : undefined;

        const datePrefix = new Date().toISOString().slice(0, 10).replace(/-/g, '');
        const randomCode = Math.random().toString(36).substring(2, 6).toUpperCase();
        const quoteNumber = `AF-LOG-${datePrefix}-${randomCode}`;

        const quote = await LogisticsQuote.create({
            quote_number: quoteNumber,
            user_id: userId,
            organization: clean.organization,
            name: clean.name,
            phone: clean.phone,
            email: clean.email,
            desired_schedule_date: clean.desired_schedule_date || undefined,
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
            link: '/admin',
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

        const now = new Date();
        const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

        const [quotes, legacyCount] = await Promise.all([
            LogisticsQuote.find({})
                .sort({ createdAt: -1 })
                .limit(300)
                .lean(),
            Inquiry.countDocuments({
                type: 'general',
                message: { $regex: '^\\[아트물류 견적 요청\\]' },
            }),
        ]);

        const serialized = JSON.parse(JSON.stringify(quotes));

        let pending = 0;
        let reviewing = 0;
        let confirmed = 0;
        let monthlyRevenue = 0;

        for (const q of serialized) {
            if (q.status === 'pending') pending += 1;
            if (q.status === 'reviewing' || q.status === 'quoted') reviewing += 1;
            if (q.status === 'confirmed' || q.status === 'in_transit') confirmed += 1;
            if (
                ['confirmed', 'in_transit', 'completed'].includes(q.status) &&
                new Date(q.createdAt) >= startOfMonth
            ) {
                monthlyRevenue += Number(q.final_quote?.totalWithVat ?? q.estimated_quote?.totalWithVat ?? 0);
            }
        }

        return {
            success: true,
            quotes: serialized,
            summary: { pending, reviewing, confirmed, monthlyRevenue, total: serialized.length },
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
        return { success: true, quote: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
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
            extraAdjustment?: number;
            adjustmentNote?: string;
        };
        dispatch?: ILogisticsDispatch;
    }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };

        const existing = await LogisticsQuote.findById(id).select('status').lean<{ status: LogisticsQuoteStatus } | null>();
        if (!existing) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        const fq = data.finalQuote;
        const baseVehicleCost = parseNonNegativeNumber(fq.baseVehicleCost) ?? 0;
        const laborCost = parseNonNegativeNumber(fq.laborCost) ?? 0;
        const packagingCost = parseNonNegativeNumber(fq.packagingCost) ?? 0;
        const installCost = parseNonNegativeNumber(fq.installCost) ?? 0;
        const ladderCost = parseNonNegativeNumber(fq.ladderCost) ?? 0;
        const insuranceCost = parseNonNegativeNumber(fq.insuranceCost) ?? 0;
        const extraAdjustment = Number.isFinite(Number(fq.extraAdjustment)) ? Math.round(Number(fq.extraAdjustment)) : 0;

        const subtotal = Math.max(
            0,
            baseVehicleCost + laborCost + packagingCost + installCost + ladderCost + insuranceCost + extraAdjustment
        );
        const vat = Math.round(subtotal * 0.1);
        const totalWithVat = subtotal + vat;

        const finalQuoteDoc: ILogisticsQuoteBreakdown = {
            recommendedTruck: asCleanString(fq.recommendedTruck, 120) || '1톤 하이탑 무진동 특수탑차',
            handlersCount: Math.min(Math.max(Math.floor(Number(fq.handlersCount) || 2), 1), 20),
            baseVehicleCost,
            laborCost,
            packagingCost,
            installCost,
            ladderCost,
            insuranceCost,
            extraAdjustment,
            adjustmentNote: asCleanString(fq.adjustmentNote, 500),
            subtotal,
            vat,
            totalWithVat,
            updatedBy: auth.user.email,
            updatedAt: new Date(),
        };

        const dispatchDoc: ILogisticsDispatch = {
            confirmed_date: asCleanString(data.dispatch?.confirmed_date, 50) || '',
            vehicle_info: asCleanString(data.dispatch?.vehicle_info, 150) || '',
            handler_team: asCleanString(data.dispatch?.handler_team, 150) || '',
            dispatch_memo: asCleanString(data.dispatch?.dispatch_memo, 1000) || '',
        };

        const updated = await LogisticsQuote.findByIdAndUpdate(
            id,
            {
                $set: {
                    final_quote: finalQuoteDoc,
                    dispatch: dispatchDoc,
                },
                $push: {
                    status_history: {
                        status: existing.status,
                        actor: auth.user.name || auth.user.email,
                        note: `확정 견적 및 배차 정보 저장 (확정 총액 ₩${totalWithVat.toLocaleString()})`,
                        createdAt: new Date(),
                    },
                },
            },
            { new: true, runValidators: true }
        ).lean();

        revalidatePath('/admin');
        revalidatePath('/mypage');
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
                link: '/mypage',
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
        if (!auth.ok) return { success: false, error: auth.error };
        if (!isValidObjectId(id)) return { success: false, error: '유효하지 않은 견적 ID입니다.' };

        const deleted = await LogisticsQuote.findByIdAndDelete(id);
        if (!deleted) return { success: false, error: '물류 견적을 찾을 수 없습니다.' };

        revalidatePath('/admin');
        revalidatePath('/mypage');
        return { success: true };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function getLogisticsPricingConfig() {
    try {
        const conn = await dbConnect();
        if (!conn) return { success: true, config: { ...DEFAULT_LOGISTICS_CONFIG } };
        const config = await loadPricingConfigInternal();
        return { success: true, config };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error), config: { ...DEFAULT_LOGISTICS_CONFIG } };
    }
}

export async function updateLogisticsPricingConfig(input: Partial<LogisticsPricingConfig>) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        const allowedKeys = Object.keys(DEFAULT_LOGISTICS_CONFIG) as (keyof LogisticsPricingConfig)[];
        const updateSet: Record<string, unknown> = { updatedBy: auth.user.email };

        for (const key of allowedKeys) {
            if (input[key] !== undefined) {
                const num = parseNonNegativeNumber(input[key]);
                if (num !== undefined) {
                    updateSet[key] = num;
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

        const updated = await LogisticsConfig.findOneAndUpdate(
            { singletonKey: 'default' },
            { $set: updateSet },
            { upsert: true, new: true, runValidators: true }
        ).lean();

        revalidatePath('/logistics');
        revalidatePath('/admin');

        return { success: true, config: JSON.parse(JSON.stringify(updated)) };
    } catch (error: unknown) {
        console.error('Update Logistics Config Error:', error);
        return { success: false, error: getErrorMessage(error) };
    }
}
