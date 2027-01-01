'use server';

import { revalidatePath } from 'next/cache';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import LogisticsQuote, {
    ILogisticsSitePhoto,
    LogisticsQuoteStatus,
} from '@/models/LogisticsQuote';
import {
    requireSession,
    isValidObjectId,
    asCleanString,
    sanitizeSafeUrl,
    getErrorMessage,
} from '@/lib/auth-guards';
import { notifyAdmins } from '@/lib/notifications';
import {
    deleteOwnedObjectIfUnreferenced,
    isAllowedManagedStorageTarget,
} from '@/lib/storage-cleanup';

/**
 * 물류차량 파트너 포털 전용 보안 격리 DTO
 * 총 견적가(estimated_quote / final_quote), 내부메모(internal_note), 관리자 답변(admin_reply),
 * 기타 직접원가 및 법인 순수익(net_profit_to_corp) 필드는 절대 포함하지 않습니다.
 */
export interface PartnerAssignedQuote {
    _id: string;
    quote_number: string;
    organization: string;
    name: string;
    phone: string;
    status: LogisticsQuoteStatus;
    origin_region: string;
    dest_region: string;
    total_pieces: number;
    desired_schedule_date?: string;
    artworks: {
        title: string;
        quantity: number;
        sizeTier?: string;
        photos?: string[];
    }[];
    dispatch: {
        confirmed_date?: string;
        return_date?: string;
        origin_detail_address?: string;
        dest_detail_address?: string;
        vehicle_info?: string;
        handler_team?: string;
        dispatch_memo?: string;
    };
    site_photos: {
        url: string;
        category: 'site_survey' | 'artwork' | 'before_load' | 'after_install';
        caption?: string;
        uploadedBy?: string;
        uploadedAt: string;
    }[];
    partner_settlement: {
        partner_vehicle_cost: number;
        settled: boolean;
        settled_at?: string;
    };
}

const PARTNER_QUOTE_PROJECTION =
    'quote_number organization name phone status origin_region dest_region total_pieces desired_schedule_date artworks.title artworks.quantity artworks.sizeTier artworks.photos dispatch.confirmed_date dispatch.return_date dispatch.origin_detail_address dispatch.dest_detail_address dispatch.vehicle_info dispatch.handler_team dispatch.dispatch_memo site_photos cost_settlement.partner_vehicle_cost cost_settlement.settled cost_settlement.settled_at';

const ALLOWED_TRANSITIONS: Partial<Record<LogisticsQuoteStatus, ('in_transit' | 'completed')[]>> = {
    confirmed: ['in_transit'],
    in_transit: ['completed'],
};

const PARTNER_STATUS_LABELS: Record<'in_transit' | 'completed', string> = {
    in_transit: '운송·설치 중',
    completed: '작업 완료',
};

const PARTNER_PHOTO_LABELS: Record<'before_load' | 'after_install', string> = {
    before_load: '상차 전 컨디션',
    after_install: '설치 완료',
};

interface RawPartnerQuoteDoc {
    _id: { toString(): string };
    quote_number: string;
    organization: string;
    name: string;
    phone: string;
    status: LogisticsQuoteStatus;
    origin_region: string;
    dest_region: string;
    total_pieces?: number;
    desired_schedule_date?: string;
    artworks?: {
        title?: string;
        quantity?: number;
        sizeTier?: string;
        photos?: string[];
    }[];
    dispatch?: {
        confirmed_date?: string;
        return_date?: string;
        origin_detail_address?: string;
        dest_detail_address?: string;
        vehicle_info?: string;
        handler_team?: string;
        dispatch_memo?: string;
    };
    site_photos?: {
        url?: string;
        category?: 'site_survey' | 'artwork' | 'before_load' | 'after_install';
        caption?: string;
        uploadedBy?: string;
        uploadedAt?: Date | string;
    }[];
    cost_settlement?: {
        partner_vehicle_cost?: number;
        settled?: boolean;
        settled_at?: Date | string;
    };
}

function serializePartnerQuote(doc: RawPartnerQuoteDoc): PartnerAssignedQuote {
    return {
        _id: doc._id.toString(),
        quote_number: doc.quote_number,
        organization: doc.organization,
        name: doc.name,
        phone: doc.phone,
        status: doc.status,
        origin_region: doc.origin_region,
        dest_region: doc.dest_region,
        total_pieces: Number(doc.total_pieces) || 0,
        desired_schedule_date: doc.desired_schedule_date || undefined,
        artworks: Array.isArray(doc.artworks)
            ? doc.artworks.map((a) => ({
                  title: a.title || '작품',
                  quantity: Number(a.quantity) || 1,
                  sizeTier: a.sizeTier || undefined,
                  photos: Array.isArray(a.photos) ? a.photos.filter(Boolean) : [],
              }))
            : [],
        dispatch: {
            confirmed_date: doc.dispatch?.confirmed_date || undefined,
            return_date: doc.dispatch?.return_date || undefined,
            origin_detail_address: doc.dispatch?.origin_detail_address || undefined,
            dest_detail_address: doc.dispatch?.dest_detail_address || undefined,
            vehicle_info: doc.dispatch?.vehicle_info || undefined,
            handler_team: doc.dispatch?.handler_team || undefined,
            dispatch_memo: doc.dispatch?.dispatch_memo || undefined,
        },
        site_photos: Array.isArray(doc.site_photos)
            ? doc.site_photos
                  .filter((p): p is NonNullable<typeof p> & { url: string } => Boolean(p?.url))
                  .map((p) => ({
                      url: p.url,
                      category: p.category || 'site_survey',
                      caption: p.caption || undefined,
                      uploadedBy: p.uploadedBy || undefined,
                      uploadedAt:
                          p.uploadedAt instanceof Date
                              ? p.uploadedAt.toISOString()
                              : p.uploadedAt
                              ? String(p.uploadedAt)
                              : new Date().toISOString(),
                  }))
            : [],
        partner_settlement: {
            partner_vehicle_cost: Number(doc.cost_settlement?.partner_vehicle_cost) || 0,
            settled: Boolean(doc.cost_settlement?.settled),
            settled_at:
                doc.cost_settlement?.settled_at instanceof Date
                    ? doc.cost_settlement.settled_at.toISOString()
                    : doc.cost_settlement?.settled_at
                    ? String(doc.cost_settlement.settled_at)
                    : undefined,
        },
    };
}

async function requireApprovedLogisticsPartner() {
    const auth = await requireSession();
    if (!auth.ok) return auth;

    const conn = await dbConnect();
    if (!conn) return { ok: false as const, error: '데이터베이스 연결에 실패했습니다.' };

    const dbUser = await User.findById(auth.user.id)
        .select('role status partnerType isDeleted name')
        .lean<{
            role: 'admin' | 'partner' | 'user';
            status: 'pending' | 'approved' | 'rejected' | 'none';
            partnerType?: 'artist' | 'logistics' | null;
            isDeleted?: boolean;
            name?: string;
        } | null>();

    if (!dbUser || dbUser.isDeleted) {
        return { ok: false as const, error: '유효하지 않은 계정입니다.' };
    }

    const isAllowed =
        dbUser.role === 'admin' ||
        (dbUser.role === 'partner' &&
            dbUser.status === 'approved' &&
            dbUser.partnerType === 'logistics');

    if (!isAllowed) {
        return { ok: false as const, error: '승인된 물류차량 파트너 권한이 필요합니다.' };
    }

    return auth;
}

/**
 * 물류차량 파트너 전용: 본인 배정 건 현장 상태 변경 (confirmed -> in_transit -> completed)
 */
export async function updateAssignedDispatchStatus(
    quoteId: string,
    nextStatus: 'in_transit' | 'completed',
    note?: string
): Promise<{ success: boolean; error?: string; quote?: PartnerAssignedQuote }> {
    try {
        const auth = await requireApprovedLogisticsPartner();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(quoteId)) {
            return { success: false, error: '유효하지 않은 배차 ID입니다.' };
        }
        if (nextStatus !== 'in_transit' && nextStatus !== 'completed') {
            return { success: false, error: '허용되지 않은 상태 변경입니다.' };
        }

        const existing = await LogisticsQuote.findOne({
            _id: quoteId,
            'dispatch.assigned_partner_id': auth.user.id,
        })
            .select('status quote_number organization')
            .lean<{
                status: LogisticsQuoteStatus;
                quote_number: string;
                organization: string;
            } | null>();

        if (!existing) {
            return { success: false, error: '본인에게 배정된 운송 일정만 변경할 수 있습니다.' };
        }

        const allowedNext = ALLOWED_TRANSITIONS[existing.status] || [];
        if (!allowedNext.includes(nextStatus)) {
            return {
                success: false,
                error:
                    nextStatus === 'in_transit'
                        ? '배차 확정 상태에서만 운송 시작 처리할 수 있습니다.'
                        : '운송·설치 중 상태에서만 완료 처리할 수 있습니다.',
            };
        }

        const cleanNote =
            asCleanString(note, 300) ||
            (nextStatus === 'in_transit'
                ? '상차 완료 및 운송·설치 시작'
                : '현장 운송 및 설치 완료');
        const actor = `[물류파트너] ${auth.user.name || auth.user.email}`;

        const updated = await LogisticsQuote.findOneAndUpdate(
            {
                _id: quoteId,
                'dispatch.assigned_partner_id': auth.user.id,
                status: existing.status,
            },
            {
                $set: { status: nextStatus },
                $push: {
                    status_history: {
                        status: nextStatus,
                        actor,
                        note: cleanNote,
                        createdAt: new Date(),
                    },
                },
            },
            { new: true, runValidators: true }
        )
            .select(PARTNER_QUOTE_PROJECTION)
            .lean<RawPartnerQuoteDoc | null>();

        if (!updated) {
            return { success: false, error: '상태가 이미 변경되었거나 처리할 수 없습니다. 새로고침 후 다시 시도해 주세요.' };
        }

        await notifyAdmins({
            type: 'logistics',
            title: `물류 배차(${existing.quote_number}) 상태가 '${PARTNER_STATUS_LABELS[nextStatus]}'(으)로 변경되었습니다.`,
            message: `[${existing.organization}] ${actor} · ${cleanNote}`,
            link: '/admin?tab=logistics',
        });

        revalidatePath('/partner/logistics');
        revalidatePath('/admin');
        revalidatePath('/mypage');

        return { success: true, quote: serializePartnerQuote(updated) };
    } catch (error: unknown) {
        console.error('Update Assigned Dispatch Status Error:', error);
        return { success: false, error: getErrorMessage(error, '배차 상태 변경에 실패했습니다.') };
    }
}

/**
 * 물류차량 파트너 전용: 본인 배정 건 현장 사진 업로드 기록 (before_load / after_install)
 */
export async function addAssignedDispatchPhoto(
    quoteId: string,
    photo: {
        url: string;
        category: 'before_load' | 'after_install';
        caption?: string;
    }
): Promise<{ success: boolean; error?: string; quote?: PartnerAssignedQuote }> {
    try {
        const auth = await requireApprovedLogisticsPartner();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(quoteId)) {
            return { success: false, error: '유효하지 않은 배차 ID입니다.' };
        }

        const safeUrl = sanitizeSafeUrl(photo.url);
        if (!safeUrl || !isAllowedManagedStorageTarget(safeUrl, ['logistics'])) {
            return { success: false, error: '허용되지 않은 이미지 경로입니다.' };
        }

        const category: 'before_load' | 'after_install' =
            photo.category === 'after_install' ? 'after_install' : 'before_load';
        const caption = asCleanString(photo.caption, 200);

        const existing = await LogisticsQuote.findOne({
            _id: quoteId,
            'dispatch.assigned_partner_id': auth.user.id,
        })
            .select('status quote_number organization site_photos')
            .lean<{
                status: LogisticsQuoteStatus;
                quote_number: string;
                organization: string;
                site_photos?: ILogisticsSitePhoto[];
            } | null>();

        if (!existing) {
            return { success: false, error: '본인에게 배정된 운송 일정에만 사진을 등록할 수 있습니다.' };
        }
        if (!['confirmed', 'in_transit', 'completed'].includes(existing.status)) {
            return { success: false, error: '확정·진행·완료 상태의 배차 건에만 사진을 등록할 수 있습니다.' };
        }
        if ((existing.site_photos?.length || 0) >= 30) {
            return { success: false, error: '사진은 배차 건당 최대 30장까지 등록할 수 있습니다.' };
        }

        const actor = `[물류파트너] ${auth.user.name || auth.user.email}`;

        const updated = await LogisticsQuote.findOneAndUpdate(
            {
                _id: quoteId,
                'dispatch.assigned_partner_id': auth.user.id,
            },
            {
                $push: {
                    site_photos: {
                        url: safeUrl,
                        category,
                        caption,
                        uploadedBy: actor,
                        uploadedAt: new Date(),
                    },
                    status_history: {
                        status: existing.status,
                        actor,
                        note: `현장 사진 등록 (${PARTNER_PHOTO_LABELS[category]})${caption ? `: ${caption}` : ''}`,
                        createdAt: new Date(),
                    },
                },
            },
            { new: true }
        )
            .select(PARTNER_QUOTE_PROJECTION)
            .lean<RawPartnerQuoteDoc | null>();

        if (!updated) {
            return { success: false, error: '사진 등록에 실패했습니다.' };
        }

        await notifyAdmins({
            type: 'logistics',
            title: `물류 배차(${existing.quote_number}) 현장 사진이 등록되었습니다.`,
            message: `[${existing.organization}] ${actor} · ${PARTNER_PHOTO_LABELS[category]}`,
            link: '/admin?tab=logistics',
        });

        revalidatePath('/partner/logistics');
        revalidatePath('/admin');

        return { success: true, quote: serializePartnerQuote(updated) };
    } catch (error: unknown) {
        console.error('Add Assigned Dispatch Photo Error:', error);
        return { success: false, error: getErrorMessage(error, '현장 사진 등록에 실패했습니다.') };
    }
}

/**
 * 물류차량 파트너 전용: 본인이 업로드한 현장 사진(before_load / after_install) 삭제
 */
export async function removeAssignedDispatchPhoto(
    quoteId: string,
    photoUrl: string
): Promise<{ success: boolean; error?: string; quote?: PartnerAssignedQuote }> {
    try {
        const auth = await requireApprovedLogisticsPartner();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(quoteId)) {
            return { success: false, error: '유효하지 않은 배차 ID입니다.' };
        }

        const safeUrl = sanitizeSafeUrl(photoUrl);
        if (!safeUrl) {
            return { success: false, error: '유효하지 않은 이미지 URL입니다.' };
        }

        const existing = await LogisticsQuote.findOne({
            _id: quoteId,
            'dispatch.assigned_partner_id': auth.user.id,
        })
            .select('status site_photos')
            .lean<{
                status: LogisticsQuoteStatus;
                site_photos?: ILogisticsSitePhoto[];
            } | null>();

        if (!existing) {
            return { success: false, error: '본인에게 배정된 운송 일정에서만 삭제할 수 있습니다.' };
        }

        const targetPhoto = (existing.site_photos || []).find((p) => p.url === safeUrl);
        if (!targetPhoto) {
            return { success: false, error: '삭제할 사진을 찾을 수 없습니다.' };
        }

        const isPartnerOwnPhoto =
            (targetPhoto.category === 'before_load' || targetPhoto.category === 'after_install') &&
            typeof targetPhoto.uploadedBy === 'string' &&
            targetPhoto.uploadedBy.startsWith('[물류파트너]');

        if (!isPartnerOwnPhoto) {
            return { success: false, error: '본인이 등록한 현장 사진(상차 전/설치 후)만 삭제할 수 있습니다.' };
        }

        const actor = `[물류파트너] ${auth.user.name || auth.user.email}`;

        const updated = await LogisticsQuote.findOneAndUpdate(
            {
                _id: quoteId,
                'dispatch.assigned_partner_id': auth.user.id,
            },
            {
                $pull: {
                    site_photos: { url: safeUrl },
                },
                $push: {
                    status_history: {
                        status: existing.status,
                        actor,
                        note: `현장 사진 삭제 (${PARTNER_PHOTO_LABELS[targetPhoto.category as 'before_load' | 'after_install']})`,
                        createdAt: new Date(),
                    },
                },
            },
            { new: true }
        )
            .select(PARTNER_QUOTE_PROJECTION)
            .lean<RawPartnerQuoteDoc | null>();

        if (!updated) {
            return { success: false, error: '사진 삭제에 실패했습니다.' };
        }

        await deleteOwnedObjectIfUnreferenced(safeUrl, ['logistics']);

        revalidatePath('/partner/logistics');
        revalidatePath('/admin');

        return { success: true, quote: serializePartnerQuote(updated) };
    } catch (error: unknown) {
        console.error('Remove Assigned Dispatch Photo Error:', error);
        return { success: false, error: getErrorMessage(error, '현장 사진 삭제에 실패했습니다.') };
    }
}
