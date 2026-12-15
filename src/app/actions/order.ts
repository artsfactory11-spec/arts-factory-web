'use server';

import crypto from "crypto";
import mongoose from "mongoose";
import { headers } from "next/headers";
import dbConnect from "@/lib/mongodb";
import Order from "@/models/Order";
import Artwork from "@/models/Artwork";
import Subscription from "@/models/Subscription";
import User from "@/models/User";
import Settings from "@/models/Settings";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import {
    requireSession,
    requireAdmin,
    isValidObjectId,
    asCleanString,
    getErrorMessage,
} from "@/lib/auth-guards";
import { notifyAdmins, createNotificationInternal } from "@/lib/notifications";
import { checkRateLimit } from "@/lib/rate-limit";

interface CreateOrderParams {
    items: {
        artwork_id: string;
        price: number;
        type: 'purchase' | 'rental';
        rental_months?: number;
    }[];
    depositor_name: string;
    guest_email?: string;
    shipping_address: {
        recipient: string;
        phone: string;
        address: string;
        detailAddress?: string;
        zipCode: string;
    };
    save_address?: boolean;
    agreed_terms?: boolean;
    agreed_privacy?: boolean;
}

async function resolveBankInfo() {
    const settings = await Settings.findOne({})
        .select('bankName accountNumber accountHolder')
        .lean<{ bankName?: string; accountNumber?: string; accountHolder?: string } | null>();

    return {
        bankName: settings?.bankName || 'IBK기업은행',
        accountNumber: settings?.accountNumber || '187-082975-01-013',
        accountHolder: settings?.accountHolder || '(예술공장)',
    };
}

function addDaysSafe(baseDate: Date, days: number): Date {
    const result = new Date(baseDate.getTime());
    result.setDate(result.getDate() + days);
    return result;
}

function getKstYmdCompact(date = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    })
        .format(date)
        .replace(/-/g, '');
}

async function getActionClientIp(): Promise<string> {
    try {
        const h = await headers();
        const forwarded = h.get('x-forwarded-for');
        if (forwarded) return forwarded.split(',')[0]?.trim() || 'unknown';
        return h.get('x-real-ip')?.trim() || 'unknown';
    } catch {
        return 'unknown';
    }
}

export async function createOrder(params: CreateOrderParams) {
    try {
        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        const session = await getServerSession(authOptions);
        const sessionUserId =
            session?.user?.id && isValidObjectId(session.user.id) ? session.user.id : null;

        if (!Array.isArray(params.items) || params.items.length === 0) {
            return { success: false, error: "주문할 작품이 없습니다." };
        }
        const maxItemsPerOrder = sessionUserId ? 20 : 5;
        if (params.items.length > maxItemsPerOrder) {
            return {
                success: false,
                error: sessionUserId
                    ? `1회 주문 시 최대 ${maxItemsPerOrder}점까지 신청할 수 있습니다.`
                    : `비회원 주문은 1회 최대 ${maxItemsPerOrder}점까지 신청할 수 있습니다. 대량 주문은 로그인 또는 1:1 문의를 이용해 주세요.`,
            };
        }

        const depositorName = asCleanString(params.depositor_name, 100);
        const recipient = asCleanString(params.shipping_address?.recipient, 100);
        const phone = asCleanString(params.shipping_address?.phone, 40);
        const address = asCleanString(params.shipping_address?.address, 300);
        const detailAddress = asCleanString(params.shipping_address?.detailAddress, 200) ?? '';
        const zipCode = asCleanString(params.shipping_address?.zipCode, 20);
        const guestEmail = asCleanString(params.guest_email, 200)?.toLowerCase() || '';

        if (params.agreed_terms !== true || params.agreed_privacy !== true) {
            return { success: false, error: "구매·렌탈 이용약관 및 개인정보 수집·이용에 모두 동의해 주세요." };
        }

        if (!depositorName || !recipient || !phone || !address || !zipCode) {
            return { success: false, error: "입금자명과 배송지 필수 항목을 모두 입력해 주세요." };
        }

        const phoneDigits = phone.replace(/\D/g, '');
        if (phoneDigits.length < 9) {
            return { success: false, error: "올바른 연락처를 입력해 주세요." };
        }

        const clientIp = await getActionClientIp();
        const rlIp = checkRateLimit(`order:ip:${clientIp}`, sessionUserId ? 10 : 4, 15 * 60 * 1000);
        const rlKey = sessionUserId ? `order:user:${sessionUserId}` : `order:guest:${phoneDigits}`;
        const rlUser = checkRateLimit(rlKey, sessionUserId ? 6 : 3, 15 * 60 * 1000);
        if (!rlIp.allowed || !rlUser.allowed) {
            const wait = Math.max(rlIp.retryAfterSec || 0, rlUser.retryAfterSec || 0);
            return { success: false, error: `주문 요청이 너무 많습니다. ${wait}초 후 다시 시도해 주세요.` };
        }

        // 비회원 미입금 주문 남용(갤러리 품절 마비) 방지: 숫자 정규화 매칭으로 동일 연락처 미입금 대기 주문 최대 2건 제한
        if (!sessionUserId) {
            const phonePattern = new RegExp(`^\\D*${phoneDigits.split('').join('\\D*')}\\D*$`);
            const pendingCount = await Order.countDocuments({
                is_guest: true,
                status: 'pending_deposit',
                'shipping_address.phone': { $regex: phonePattern },
            });
            if (pendingCount >= 2) {
                return {
                    success: false,
                    error: "입금 대기 중인 비회원 주문이 이미 2건 있습니다. 기존 주문을 입금 완료하거나 취소한 뒤 다시 신청해 주세요.",
                };
            }
        }

        // 중복 작품 ID 차단 및 유효성 검증
        const seenIds = new Set<string>();
        for (const item of params.items) {
            if (!isValidObjectId(item.artwork_id)) {
                return { success: false, error: "유효하지 않은 작품 ID가 포함되어 있습니다." };
            }
            if (item.type !== 'purchase' && item.type !== 'rental') {
                return { success: false, error: "유효하지 않은 주문 유형입니다." };
            }
            if (seenIds.has(item.artwork_id)) {
                return { success: false, error: "동일한 작품이 중복으로 포함되어 있습니다." };
            }
            seenIds.add(item.artwork_id);
        }

        // N+1 방지: 단일 배치 쿼리로 작품 조회 (작가명 포함해 주문 스냅샷 저장)
        const artworks = await Artwork.find({ _id: { $in: Array.from(seenIds) } })
            .populate('artist_id', 'name')
            .lean<{
                _id: { toString(): string };
                title: string;
                firebase_image_url?: string;
                artist_id?: { name?: string } | null;
                status: string;
                rental_status?: string;
                price: number;
                rental_price: number;
            }[]>();

        const artworkMap = new Map(artworks.map((art) => [art._id.toString(), art]));
        const verifiedItems: {
            artwork_id: string;
            price: number;
            type: 'purchase' | 'rental';
            rental_months?: number;
            artwork_snapshot: { title: string; artist_name: string; image_url: string };
        }[] = [];
        let total_amount = 0;

        for (const item of params.items) {
            const artwork = artworkMap.get(item.artwork_id);
            if (!artwork) {
                return { success: false, error: "존재하지 않는 작품입니다." };
            }
            if (artwork.status !== 'approved') {
                return { success: false, error: `주문 불가능한 작품입니다: ${artwork.title}` };
            }
            if (artwork.rental_status && artwork.rental_status !== 'available') {
                return { success: false, error: `현재 대여 중이거나 예약된 작품입니다: ${artwork.title}` };
            }

            const authoritativePrice =
                item.type === 'purchase' ? Number(artwork.price) : Number(artwork.rental_price);

            if (!Number.isFinite(authoritativePrice) || authoritativePrice <= 0) {
                return { success: false, error: `가격이 설정되지 않은 작품입니다: ${artwork.title}` };
            }

            const allowedMonths = item.rental_months === 6 || item.rental_months === 12 ? item.rental_months : 3;
            verifiedItems.push({
                artwork_id: item.artwork_id,
                price: authoritativePrice,
                type: item.type,
                rental_months: item.type === 'rental' ? allowedMonths : undefined,
                artwork_snapshot: {
                    title: artwork.title,
                    artist_name: artwork.artist_id?.name || '작가 미상',
                    image_url: artwork.firebase_image_url || '',
                },
            });
            total_amount += authoritativePrice;
        }

        const bankInfo = await resolveBankInfo();
        const orderNumber = `AF-${getKstYmdCompact()}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

        const artworkIds = verifiedItems.map((i) => i.artwork_id);
        const reservedIds: string[] = [];
        for (const aid of artworkIds) {
            const reserved = await Artwork.findOneAndUpdate(
                {
                    _id: aid,
                    status: 'approved',
                    $or: [
                        { rental_status: 'available' },
                        { rental_status: null },
                        { rental_status: { $exists: false } },
                    ],
                },
                { $set: { rental_status: 'processing' } },
                { new: true }
            ).select('_id');
            if (!reserved) {
                if (reservedIds.length > 0) {
                    await Artwork.updateMany(
                        { _id: { $in: reservedIds }, rental_status: 'processing' },
                        { $set: { rental_status: 'available' } }
                    );
                }
                return { success: false, error: "다른 고객이 방금 주문을 진행한 작품이 포함되어 있습니다." };
            }
            reservedIds.push(aid);
        }

        let order;
        try {
            order = await Order.create({
                order_number: orderNumber,
                ...(sessionUserId ? { user_id: sessionUserId } : {}),
                is_guest: !sessionUserId,
                ...(guestEmail ? { guest_email: guestEmail } : {}),
                items: verifiedItems,
                total_amount,
                payment_method: 'bank_transfer',
                depositor_name: depositorName,
                status: 'pending_deposit',
                shipping_address: {
                    recipient,
                    phone,
                    address,
                    detailAddress,
                    zipCode,
                },
                bank_info: bankInfo,
                terms_agreed_at: new Date(),
                privacy_agreed_at: new Date(),
            });
        } catch (createErr) {
            if (reservedIds.length > 0) {
                await Artwork.updateMany(
                    { _id: { $in: reservedIds }, rental_status: 'processing' },
                    { $set: { rental_status: 'available' } }
                );
            }
            throw createErr;
        }

        if (sessionUserId && params.save_address) {
            await User.findByIdAndUpdate(sessionUserId, {
                $set: { address, detailAddress, zipCode, phone },
            });
        }

        await notifyAdmins({
            type: 'order',
            title: sessionUserId ? '신규 주문이 접수되었습니다.' : '신규 비회원 주문이 접수되었습니다.',
            message: `${depositorName}님이 총 ${total_amount.toLocaleString()}원 주문을 신청했습니다.`,
            link: '/admin?tab=orders',
        });

        revalidatePath('/');
        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/gallery');
        for (const aid of artworkIds) {
            revalidatePath(`/artwork/${aid}`);
        }

        return {
            success: true,
            orderId: order._id.toString(),
            orderNumber: order.order_number,
            totalAmount: total_amount,
            bankInfo,
        };
    } catch (error: unknown) {
        console.error("Create Order Error:", error);
        return { success: false, error: getErrorMessage(error, "주문 생성에 실패했습니다.") };
    }
}

export async function cancelMyPendingOrder(orderId: string) {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(orderId)) {
            return { success: false, error: "유효하지 않은 주문 ID입니다." };
        }

        const order = await Order.findOneAndUpdate(
            {
                _id: orderId,
                user_id: auth.user.id,
                status: 'pending_deposit',
            },
            {
                $set: {
                    status: 'cancelled',
                    cancellation_reason: '고객 직접 취소 (입금 전)',
                },
            },
            { new: true }
        ).lean<{ items: { artwork_id: unknown }[] } | null>();

        if (!order) {
            return { success: false, error: "입금 대기 중인 본인 주문만 취소할 수 있습니다." };
        }

        const artworkIds = (order.items || []).map((i) => i.artwork_id);
        if (artworkIds.length > 0) {
            await Artwork.updateMany(
                { _id: { $in: artworkIds }, rental_status: 'processing' },
                { $set: { rental_status: 'available' } }
            );
        }

        revalidatePath('/');
        revalidatePath('/mypage');
        revalidatePath('/gallery');
        revalidatePath('/admin');
        for (const aid of artworkIds) {
            revalidatePath(`/artwork/${String(aid)}`);
        }
        return { success: true };
    } catch (error: unknown) {
        console.error("Cancel Order Error:", error);
        return { success: false, error: getErrorMessage(error, "주문 취소에 실패했습니다.") };
    }
}

export async function confirmDeposit(orderId: string) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(orderId)) {
            return { success: false, error: "유효하지 않은 주문 ID입니다." };
        }

        const now = new Date();
        const nextPaymentDue = addDaysSafe(now, 30);

        let confirmedOrderUserId: string | null = null;
        let confirmedOrderNumber = '';
        let confirmedItems: Array<{ artworkId: string; title: string; type: string }> = [];

        const applyConfirmation = async (session?: mongoose.ClientSession) => {
            const opt = session ? { session } : {};
            const order = await Order.findOneAndUpdate(
                { _id: orderId, status: 'pending_deposit' },
                { $set: { status: 'paid', paid_at: now, confirmed_by: auth.user.id } },
                { new: true, ...opt }
            );
            if (!order) {
                throw new Error("NOT_PENDING");
            }
            confirmedOrderUserId = order.user_id ? order.user_id.toString() : null;
            confirmedOrderNumber = order.order_number || '';
            confirmedItems = (order.items || []).map(
                (item: { artwork_id: unknown; type: string; artwork_snapshot?: { title?: string } }) => ({
                    artworkId: String(item.artwork_id),
                    title: item.artwork_snapshot?.title || '',
                    type: item.type,
                })
            );

            for (const item of order.items) {
                if (item.type === 'rental') {
                    const months = Number(item.rental_months) >= 3 ? Number(item.rental_months) : 3;
                    const itemEndDate = addDaysSafe(now, months * 30);
                    await Subscription.create(
                        [
                            {
                                ...(order.user_id ? { user_id: order.user_id } : {}),
                                ...(!order.user_id
                                    ? {
                                          guest_name: order.shipping_address?.recipient || order.depositor_name,
                                          guest_phone: order.shipping_address?.phone || '',
                                          guest_email: order.guest_email || '',
                                      }
                                    : {}),
                                artwork_id: item.artwork_id,
                                order_id: order._id,
                                status: 'active',
                                billing_cycle: 'monthly',
                                start_date: now,
                                end_date: itemEndDate,
                                next_payment_due: nextPaymentDue,
                                monthly_fee: item.price,
                                deposit_history: [
                                    {
                                        date: now,
                                        amount: item.price,
                                        confirmed_by: auth.user.email,
                                        note: "초기 입금 확인 완료",
                                    },
                                ],
                            },
                        ],
                        opt
                    );
                    const updatedArt = await Artwork.findOneAndUpdate(
                        { _id: item.artwork_id, rental_status: 'processing' },
                        { $set: { rental_status: 'rented' } },
                        { new: true, ...opt }
                    );
                    if (!updatedArt) {
                        throw new Error("ARTWORK_STATE_CONFLICT");
                    }
                } else {
                    const updatedArt = await Artwork.findOneAndUpdate(
                        { _id: item.artwork_id, rental_status: 'processing' },
                        { $set: { rental_status: 'sold' } },
                        { new: true, ...opt }
                    );
                    if (!updatedArt) {
                        throw new Error("ARTWORK_STATE_CONFLICT");
                    }
                }
            }
        };

        // MongoDB Replica Set(Atlas) 환경에서는 트랜잭션 실행, 미지원 단독 인스턴스에서는 원자적 폴백
        const dbSession = await mongoose.startSession();
        try {
            await dbSession.withTransaction(async () => {
                await applyConfirmation(dbSession);
            });
        } catch (txErr: unknown) {
            const msg = txErr instanceof Error ? txErr.message : String(txErr);
            if (msg === "NOT_PENDING") {
                return { success: false, error: "입금 대기 상태의 주문을 찾을 수 없습니다." };
            }
            if (msg === "ARTWORK_STATE_CONFLICT") {
                return {
                    success: false,
                    error: "주문에 포함된 작품이 현재 예약(processing) 상태가 아니어서 입금 확정할 수 없습니다. 작품 거래 상태를 먼저 확인해 주세요.",
                };
            }
            if (msg.includes("Transaction numbers are only allowed")) {
                await applyConfirmation();
            } else {
                throw txErr;
            }
        } finally {
            await dbSession.endSession();
        }

        if (confirmedOrderUserId) {
            await createNotificationInternal({
                recipient_id: confirmedOrderUserId,
                type: 'order',
                title: '입금이 확인되었습니다.',
                message: `주문(${confirmedOrderNumber || orderId.slice(-6)})의 입금이 확인되어 배송·설치 준비가 시작됩니다.`,
                link: '/mypage',
            });
        }

        // 작가에게 작품 판매·렌탈 확정 알림 발송
        if (confirmedItems.length > 0) {
            const confirmedArtworkDocs = await Artwork.find({
                _id: { $in: confirmedItems.map((i) => i.artworkId) },
            })
                .select('_id artist_id title')
                .lean<Array<{ _id: { toString(): string }; artist_id?: { toString(): string }; title?: string }>>();
            const artworkInfoById = new Map(
                confirmedArtworkDocs.map((doc) => [
                    doc._id.toString(),
                    { artistId: doc.artist_id?.toString() || '', title: doc.title || '' },
                ])
            );
            for (const item of confirmedItems) {
                const info = artworkInfoById.get(item.artworkId);
                if (info?.artistId) {
                    const kindLabel = item.type === 'rental' ? '렌탈' : '판매';
                    const resolvedTitle = item.title || info.title || '작품';
                    await createNotificationInternal({
                        recipient_id: info.artistId,
                        type: 'order',
                        title: `작품 ${kindLabel}이 확정되었습니다.`,
                        message: `[${resolvedTitle}] 작품의 ${kindLabel} 주문(${confirmedOrderNumber || orderId.slice(-6)}) 입금이 확인되었습니다. 정산 내역에서 확인해 주세요.`,
                        link: '/partner?tab=sales',
                    });
                }
                revalidatePath(`/artwork/${item.artworkId}`);
            }
        }

        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner');
        revalidatePath('/gallery');
        revalidatePath('/');
        return { success: true };
    } catch (error: unknown) {
        console.error("Confirm Deposit Error:", error);
        return { success: false, error: getErrorMessage(error, "입금 확인 처리에 실패했습니다.") };
    }
}

export async function updateOrderStatus(
    orderId: string,
    status: 'pending_deposit' | 'paid' | 'shipping' | 'completed' | 'cancelled'
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(orderId)) {
            return { success: false, error: "유효하지 않은 주문 ID입니다." };
        }
        if (!['pending_deposit', 'paid', 'shipping', 'completed', 'cancelled'].includes(status)) {
            return { success: false, error: "유효하지 않은 주문 상태입니다." };
        }

        const existing = await Order.findById(orderId)
            .select('status user_id order_number')
            .lean<{ status: string; user_id?: { toString(): string } | null; order_number?: string } | null>();
        if (!existing) return { success: false, error: "주문을 찾을 수 없습니다." };
        if (existing.status === status) return { success: true };

        const ALLOWED_TRANSITIONS: Record<string, string[]> = {
            pending_deposit: ['cancelled'],
            paid: ['shipping', 'completed', 'cancelled'],
            shipping: ['completed', 'cancelled'],
            completed: ['cancelled'],
            cancelled: [],
        };
        if (!(ALLOWED_TRANSITIONS[existing.status] || []).includes(status)) {
            if (existing.status === 'pending_deposit') {
                return {
                    success: false,
                    error: "입금 대기 주문은 상태 드롭다운 대신 [입금 확인] 버튼으로 처리해 주세요. (렌탈 구독·작품 상태 자동 반영)",
                };
            }
            if (existing.status === 'cancelled') {
                return {
                    success: false,
                    error: "이미 취소되어 작품 예약이 해제된 주문은 다시 활성화할 수 없습니다. 신규 주문으로 진행해 주세요.",
                };
            }
            return {
                success: false,
                error: "이전 단계로 주문 상태를 되돌릴 수 없습니다.",
            };
        }

        const updateSet: Record<string, unknown> = { status };
        if (status === 'shipping') updateSet.shipped_at = new Date();
        if (status === 'completed') updateSet.delivered_at = new Date();

        const order = await Order.findByIdAndUpdate(
            orderId,
            { $set: updateSet },
            { new: true, runValidators: true }
        );
        if (!order) return { success: false, error: "주문을 찾을 수 없습니다." };

        if (existing.user_id && (status === 'shipping' || status === 'completed')) {
            await createNotificationInternal({
                recipient_id: existing.user_id.toString(),
                type: 'order',
                title: status === 'shipping' ? '작품 배송이 시작되었습니다.' : '작품 배송·설치가 완료되었습니다.',
                message: `주문(${existing.order_number || orderId.slice(-6)})의 진행 상태가 업데이트되었습니다.`,
                link: '/mypage#orders',
            });
        }

        // 주문 취소 시 다른 활성 주문/구독이 점유하지 않은 작품만 안전하게 available로 복구
        const orderArtworkIds = (order.items || []).map((item: { artwork_id: unknown }) => item.artwork_id);
        if (status === 'cancelled') {
            await Subscription.updateMany(
                { order_id: order._id, status: { $in: ['active', 'overdue', 'pending_approve'] } },
                { $set: { status: 'cancelled' } }
            );
            for (const aid of orderArtworkIds) {
                const [otherOrder, otherSub] = await Promise.all([
                    Order.findOne({
                        _id: { $ne: order._id },
                        'items.artwork_id': aid,
                        status: { $in: ['pending_deposit', 'paid', 'shipping'] },
                    })
                        .select('_id')
                        .lean(),
                    Subscription.findOne({
                        order_id: { $ne: order._id },
                        artwork_id: aid,
                        status: { $in: ['active', 'overdue'] },
                    })
                        .select('_id')
                        .lean(),
                ]);
                if (!otherOrder && !otherSub) {
                    await Artwork.updateOne(
                        { _id: aid, rental_status: { $in: ['processing', 'rented', 'sold'] } },
                        { $set: { rental_status: 'available' } }
                    );
                }
            }
        }

        revalidatePath('/');
        revalidatePath('/admin');
        revalidatePath('/mypage');
        revalidatePath('/partner');
        revalidatePath('/gallery');
        for (const aid of orderArtworkIds) {
            revalidatePath(`/artwork/${String(aid)}`);
        }
        return { success: true };
    } catch (error: unknown) {
        console.error("Update Order Status Error:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function updateOrderTracking(
    orderId: string,
    data: { tracking_carrier?: string; tracking_number?: string; cancellation_reason?: string }
) {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!isValidObjectId(orderId)) {
            return { success: false, error: "유효하지 않은 주문 ID입니다." };
        }

        const updateSet: Record<string, unknown> = {};
        if (data.tracking_carrier !== undefined) {
            updateSet.tracking_carrier = asCleanString(data.tracking_carrier, 100) || '';
        }
        if (data.tracking_number !== undefined) {
            updateSet.tracking_number = asCleanString(data.tracking_number, 100) || '';
            if (updateSet.tracking_number) {
                updateSet.shipped_at = new Date();
            }
        }
        if (data.cancellation_reason !== undefined) {
            updateSet.cancellation_reason = asCleanString(data.cancellation_reason, 500) || '';
        }

        const order = await Order.findByIdAndUpdate(
            orderId,
            { $set: updateSet },
            { new: true, runValidators: true }
        );
        if (!order) return { success: false, error: "주문을 찾을 수 없습니다." };

        revalidatePath('/admin');
        revalidatePath('/mypage');
        return { success: true };
    } catch (error: unknown) {
        console.error("Update Order Tracking Error:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function getAdminOrders() {
    try {
        const auth = await requireAdmin();
        if (!auth.ok) return { success: false, error: auth.error, orders: [] };

        const orders = await Order.find({})
            .populate('user_id', 'name email')
            .populate('items.artwork_id', 'title')
            .sort({ createdAt: -1 })
            .limit(300)
            .lean();

        return { success: true, orders: JSON.parse(JSON.stringify(orders)) };
    } catch (error: unknown) {
        console.error("Get Admin Orders Error:", error);
        return { success: false, error: getErrorMessage(error, "주문 목록 조회에 실패했습니다."), orders: [] };
    }
}

/**
 * 비회원·회원 공용 공개 주문 조회 (주문번호 + 주문자 연락처 일치 검증)
 */
export async function lookupGuestOrder(orderNumber: string, phone: string) {
    try {
        const cleanOrderNo = asCleanString(orderNumber, 60)?.toUpperCase();
        const cleanPhone = asCleanString(phone, 40);
        if (!cleanOrderNo || !cleanPhone) {
            return { success: false, error: "주문번호와 연락처를 모두 입력해 주세요." };
        }

        const inputDigits = cleanPhone.replace(/\D/g, '');
        if (inputDigits.length < 8) {
            return { success: false, error: "연락처를 정확히 입력해 주세요." };
        }

        const clientIp = await getActionClientIp();
        const rlIp = checkRateLimit(`order_lookup:ip:${clientIp}`, 15, 5 * 60 * 1000);
        const rlNo = checkRateLimit(`order_lookup:${cleanOrderNo}`, 10, 5 * 60 * 1000);
        const rlPhone = checkRateLimit(`order_lookup:phone:${inputDigits}`, 15, 5 * 60 * 1000);
        if (!rlIp.allowed || !rlNo.allowed || !rlPhone.allowed) {
            const wait = Math.max(rlIp.retryAfterSec || 0, rlNo.retryAfterSec || 0, rlPhone.retryAfterSec || 0);
            return { success: false, error: `조회 요청이 너무 많습니다. ${wait}초 후 다시 시도해 주세요.` };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        const order = await Order.findOne({ order_number: cleanOrderNo })
            .populate('items.artwork_id', 'title firebase_image_url')
            .lean<{
                _id: { toString(): string };
                order_number: string;
                is_guest?: boolean;
                status: string;
                total_amount: number;
                depositor_name: string;
                tracking_carrier?: string;
                tracking_number?: string;
                cancellation_reason?: string;
                shipping_address?: {
                    recipient?: string;
                    phone?: string;
                    address?: string;
                    detailAddress?: string;
                    zipCode?: string;
                };
                bank_info?: {
                    bankName?: string;
                    accountNumber?: string;
                    accountHolder?: string;
                };
                items: {
                    artwork_id?: { _id?: { toString(): string }; title?: string; firebase_image_url?: string } | null;
                    artwork_snapshot?: { title?: string; artist_name?: string; image_url?: string };
                    type: 'purchase' | 'rental';
                    rental_months?: number;
                    price: number;
                }[];
                createdAt: Date;
            } | null>();

        if (!order) {
            return { success: false, error: "일치하는 주문을 찾을 수 없습니다. 주문번호와 연락처를 다시 확인해 주세요." };
        }

        const storedDigits = (order.shipping_address?.phone || '').replace(/\D/g, '');
        if (!storedDigits || storedDigits !== inputDigits) {
            return { success: false, error: "일치하는 주문을 찾을 수 없습니다. 주문번호와 연락처를 다시 확인해 주세요." };
        }

        // 공개 조회 개인정보 보호: 상세 주소·연락처 마스킹 후 반환
        const serializedOrder = JSON.parse(JSON.stringify(order));
        if (serializedOrder.shipping_address) {
            serializedOrder.shipping_address = {
                ...serializedOrder.shipping_address,
                phone:
                    storedDigits.length >= 8
                        ? `${storedDigits.slice(0, 3)}-****-${storedDigits.slice(-4)}`
                        : '****',
                detailAddress: serializedOrder.shipping_address.detailAddress ? '*** (상세주소 비공개)' : '',
            };
        }

        return {
            success: true,
            order: serializedOrder,
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, "주문 조회 중 오류가 발생했습니다.") };
    }
}

/**
 * 비회원 미입금 주문 직접 취소 (주문번호 + 연락처 일치 검증)
 */
export async function cancelGuestPendingOrder(orderNumber: string, phone: string) {
    try {
        const cleanOrderNo = asCleanString(orderNumber, 60)?.toUpperCase();
        const cleanPhone = asCleanString(phone, 40);
        if (!cleanOrderNo || !cleanPhone) {
            return { success: false, error: "주문번호와 연락처를 모두 입력해 주세요." };
        }

        const inputDigits = cleanPhone.replace(/\D/g, '');
        const clientIp = await getActionClientIp();
        const rlIp = checkRateLimit(`order_cancel:ip:${clientIp}`, 10, 5 * 60 * 1000);
        const rl = checkRateLimit(`order_cancel:${cleanOrderNo}`, 5, 5 * 60 * 1000);
        if (!rlIp.allowed || !rl.allowed) {
            const wait = Math.max(rlIp.retryAfterSec || 0, rl.retryAfterSec || 0);
            return { success: false, error: `요청이 너무 많습니다. ${wait}초 후 다시 시도해 주세요.` };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        // 보안: 비회원 주문(is_guest: true)만 비인증 취소 허용 (회원 주문은 로그인 후 마이페이지에서 취소)
        const existing = await Order.findOne({
            order_number: cleanOrderNo,
            status: 'pending_deposit',
            is_guest: true,
        })
            .select('shipping_address.phone items')
            .lean<{ shipping_address?: { phone?: string }; items: { artwork_id: unknown }[] } | null>();

        const storedDigits = (existing?.shipping_address?.phone || '').replace(/\D/g, '');
        if (!existing || !storedDigits || storedDigits !== inputDigits) {
            return { success: false, error: "입금 대기 상태의 일치하는 비회원 주문을 찾을 수 없습니다. 회원 주문은 로그인 후 마이페이지에서 취소해 주세요." };
        }

        const updated = await Order.findOneAndUpdate(
            { order_number: cleanOrderNo, status: 'pending_deposit', is_guest: true },
            { $set: { status: 'cancelled', cancellation_reason: '비회원 고객 직접 취소 (입금 전)' } },
            { new: true }
        );
        if (!updated) {
            return { success: false, error: "이미 처리되었거나 취소할 수 없는 주문입니다." };
        }

        const artworkIds = (existing.items || []).map((i) => i.artwork_id);
        if (artworkIds.length > 0) {
            await Artwork.updateMany(
                { _id: { $in: artworkIds }, rental_status: 'processing' },
                { $set: { rental_status: 'available' } }
            );
        }

        revalidatePath('/');
        revalidatePath('/admin');
        revalidatePath('/gallery');
        for (const aid of artworkIds) {
            revalidatePath(`/artwork/${String(aid)}`);
        }
        return { success: true };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error, "주문 취소에 실패했습니다.") };
    }
}
