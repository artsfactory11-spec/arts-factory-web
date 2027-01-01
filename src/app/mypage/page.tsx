export const dynamic = 'force-dynamic';

import type { Metadata } from "next";
import dbConnect from "@/lib/mongodb";
import Order from "@/models/Order";
import Subscription from "@/models/Subscription";
import User from "@/models/User";
import Inquiry from "@/models/Inquiry";
import LogisticsQuote from "@/models/LogisticsQuote";
import { REGION_LABELS, Region, TRIP_TYPE_LABELS, TripType } from "@/lib/logistics-pricing";
import { ORDER_STATUS_META, LOGISTICS_STATUS_META } from "@/lib/status-meta";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import LogoutButton from "@/components/auth/LogoutButton";
import MyAccountControls from "@/components/mypage/MyAccountControls";
import MyOrderActions from "@/components/mypage/MyOrderActions";
import { Truck } from "lucide-react";

export const metadata: Metadata = {
    title: "마이페이지",
    robots: { index: false, follow: false },
};

interface PopulatedArtwork {
    _id: string;
    title: string;
    firebase_image_url: string;
    price: number;
    rental_price: number;
    rental_status?: string;
    artist_id?: {
        _id: string;
        name: string;
    };
}

interface PopulatedSubscription {
    _id: string;
    status: string;
    next_payment_due: string;
    artwork_id?: PopulatedArtwork;
    monthly_fee: number;
    start_date: string;
    end_date: string;
}

interface PopulatedOrder {
    _id: string;
    order_number?: string;
    status: string;
    depositor_name?: string;
    tracking_carrier?: string;
    tracking_number?: string;
    cancellation_reason?: string;
    shipping_address?: {
        recipient?: string;
        address?: string;
        detailAddress?: string;
    };
    bank_info?: {
        bankName?: string;
        accountNumber?: string;
        accountHolder?: string;
    };
    items: {
        artwork_id?: PopulatedArtwork;
        type?: 'purchase' | 'rental';
        rental_months?: number;
        price?: number;
        artwork_snapshot?: {
            title?: string;
            artist_name?: string;
            image_url?: string;
        };
    }[];
    total_amount: number;
    createdAt: string;
}

interface PopulatedInquiry {
    _id: string;
    type: 'purchase' | 'rental' | 'general';
    status: 'pending' | 'contacted' | 'completed';
    message?: string;
    admin_reply?: string;
    replied_at?: string;
    artwork_id?: {
        _id: string;
        title: string;
    } | null;
    createdAt: string;
}

interface PopulatedUser {
    _id: string;
    name: string;
    email: string;
    phone?: string;
    address?: string;
    detailAddress?: string;
    zipCode?: string;
    mustChangePassword?: boolean;
    role: string;
    partnerType?: 'artist' | 'logistics' | null;
    status: string;
    wishlist: PopulatedArtwork[];
}

interface PopulatedLogisticsQuote {
    _id: string;
    quote_number: string;
    sign_token?: string;
    organization: string;
    origin_region: Region;
    dest_region: Region;
    trip_type: TripType;
    total_pieces: number;
    desired_schedule_date?: string;
    desired_return_date?: string;
    status: string;
    estimated_quote: {
        totalWithVat: number;
        recommendedTruck: string;
    };
    final_quote?: {
        totalWithVat: number;
        recommendedTruck: string;
    };
    dispatch?: {
        confirmed_date?: string;
        return_date?: string;
        vehicle_info?: string;
    };
    contract?: {
        signed_at?: string;
        signer_name?: string;
    };
    admin_reply?: string;
    replied_at?: string;
    createdAt: string;
}

const SUB_STATUS_LABEL: Record<string, string> = {
    pending_approve: '승인 대기',
    active: '이용 중',
    overdue: '연체',
    ended: '종료',
    cancelled: '해지',
};

const INQUIRY_STATUS_LABEL: Record<string, string> = {
    pending: '접수 대기',
    contacted: '상담 진행 중',
    completed: '답변 완료',
};

const INQUIRY_TYPE_LABEL: Record<string, string> = {
    purchase: '구매 문의',
    rental: '렌탈 문의',
    general: '일반 · 물류 문의',
};

async function getMyData() {
    const conn = await dbConnect();
    if (!conn) return null;
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return null;

    const user = await User.findById(session.user.id)
        .select('-password')
        .populate({
            path: 'wishlist',
            match: { status: 'approved' },
            populate: { path: 'artist_id', select: 'name' }
        })
        .lean() as unknown as PopulatedUser | null;

    if (!user) return null;

    // 보안: 이메일 문자열 매칭은 타인의 비회원 문의/물류견적 탈취 위험이 있으므로 본인 user_id로만 엄격 조회
    const [orders, subscriptions, logisticsQuotes, inquiries] = await Promise.all([
        Order.find({ user_id: user._id })
            .populate('items.artwork_id')
            .sort({ createdAt: -1 })
            .lean(),
        Subscription.find({ user_id: user._id })
            .populate('artwork_id')
            .sort({ createdAt: -1 })
            .lean(),
        LogisticsQuote.find({ user_id: user._id })
            .sort({ createdAt: -1 })
            .limit(30)
            .lean(),
        Inquiry.find({ user_id: user._id })
            .populate('artwork_id', 'title')
            .sort({ createdAt: -1 })
            .limit(30)
            .lean(),
    ]);

    return {
        user: JSON.parse(JSON.stringify(user)) as PopulatedUser,
        orders: JSON.parse(JSON.stringify(orders)) as PopulatedOrder[],
        subscriptions: JSON.parse(JSON.stringify(subscriptions)) as PopulatedSubscription[],
        logisticsQuotes: JSON.parse(JSON.stringify(logisticsQuotes)) as PopulatedLogisticsQuote[],
        inquiries: JSON.parse(JSON.stringify(inquiries)) as PopulatedInquiry[],
    };
}

export default async function MyPage() {
    const data = await getMyData();

    if (!data) {
        redirect('/login?callbackUrl=/mypage');
    }

    const { user, orders, subscriptions, logisticsQuotes, inquiries } = data;
    const validWishlist = (user.wishlist || []).filter(Boolean);

    return (
        <main className="min-h-screen bg-white pt-8 sm:pt-12 pb-20 px-6 lg:px-12">
            <div className="max-w-7xl mx-auto space-y-16 sm:space-y-20">
                {/* 임시 비밀번호 변경 권장 배너 */}
                {user.mustChangePassword && (
                    <div className="bg-amber-50 border border-amber-200 rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                        <div>
                            <p className="text-sm font-bold text-amber-900">
                                임시 비밀번호로 로그인하셨습니다.
                            </p>
                            <p className="text-xs text-amber-800 mt-0.5">
                                안전한 계정 보호를 위해 아래 &lsquo;계정 관리 &gt; 비밀번호 변경&rsquo;에서 새 비밀번호로 변경해 주세요.
                            </p>
                        </div>
                        <a
                            href="#account-controls"
                            className="shrink-0 px-4 py-2 bg-amber-900 text-white rounded-full text-xs font-bold hover:bg-black transition-colors text-center"
                        >
                            비밀번호 변경하러 가기
                        </a>
                    </div>
                )}

                {/* Header */}
                <div className="border-b border-black pb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                    <div>
                        <span className="text-xs font-bold text-accent uppercase tracking-widest block mb-2">마이페이지</span>
                        <h1 className="text-3xl sm:text-5xl font-serif text-black">{user.name}님, 안녕하세요.</h1>
                        <p className="mt-2 text-sm text-gray-600">{user.email}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        <Link
                            href="/orders/track"
                            className="px-4 py-2.5 rounded-full border border-gray-300 text-charcoal text-xs font-bold hover:border-black transition-colors"
                        >
                            비회원 주문 조회
                        </Link>
                        {user.role === 'partner' && user.status === 'approved' && (
                            <Link
                                href={user.partnerType === 'logistics' ? '/partner/logistics' : '/partner'}
                                className="px-5 py-2.5 rounded-full bg-charcoal text-white text-xs font-bold hover:bg-accent hover:text-charcoal transition-colors"
                            >
                                {user.partnerType === 'logistics' ? '물류 파트너 포털' : '파트너 대시보드'}
                            </Link>
                        )}
                        {user.role === 'admin' && (
                            <Link
                                href="/admin"
                                className="px-5 py-2.5 rounded-full bg-black text-white text-xs font-bold hover:bg-accent hover:text-charcoal transition-colors"
                            >
                                관리자 콘솔
                            </Link>
                        )}
                        <LogoutButton />
                    </div>
                </div>

                {/* Sticky Section Quick Navigation */}
                <nav
                    aria-label="마이페이지 섹션 바로가기"
                    className="sticky top-20 z-20 -mx-2 px-2 py-2.5 bg-white/95 backdrop-blur-md border-b border-gray-100 flex items-center gap-2 overflow-x-auto no-scrollbar"
                >
                    <a href="#rentals" className="shrink-0 px-3.5 py-1.5 rounded-full bg-gray-100 hover:bg-black hover:text-white text-xs font-bold text-charcoal transition-colors">
                        렌탈 구독 ({subscriptions.length})
                    </a>
                    <a href="#orders" className="shrink-0 px-3.5 py-1.5 rounded-full bg-gray-100 hover:bg-black hover:text-white text-xs font-bold text-charcoal transition-colors">
                        주문 내역 ({orders.length})
                    </a>
                    <a href="#inquiries" className="shrink-0 px-3.5 py-1.5 rounded-full bg-gray-100 hover:bg-black hover:text-white text-xs font-bold text-charcoal transition-colors">
                        1:1 문의 ({inquiries.length})
                    </a>
                    <a href="#logistics" className="shrink-0 px-3.5 py-1.5 rounded-full bg-gray-100 hover:bg-black hover:text-white text-xs font-bold text-charcoal transition-colors">
                        아트물류 ({logisticsQuotes.length})
                    </a>
                    <a href="#wishlist" className="shrink-0 px-3.5 py-1.5 rounded-full bg-gray-100 hover:bg-black hover:text-white text-xs font-bold text-charcoal transition-colors">
                        위시리스트 ({validWishlist.length})
                    </a>
                    <a href="#account-controls" className="shrink-0 px-3.5 py-1.5 rounded-full bg-gray-100 hover:bg-black hover:text-white text-xs font-bold text-charcoal transition-colors">
                        계정·배송지
                    </a>
                    {user.role === 'user' && (
                        <a href="#partner-apply" className="shrink-0 px-3.5 py-1.5 rounded-full bg-[#F4F1EE] hover:bg-black hover:text-white text-xs font-bold text-[#9e7c38] transition-colors">
                            {user.status === 'pending' ? '파트너 심사 중' : '파트너 신청'}
                        </a>
                    )}
                </nav>

                {/* Subscriptions */}
                <section id="rentals" className="scroll-mt-36">
                    <h2 className="text-2xl font-serif mb-6 flex items-center gap-3">
                        나의 렌탈 구독
                        <span className="text-xs font-sans font-bold bg-accent text-charcoal px-2.5 py-0.5 rounded-full tabular-nums">
                            {subscriptions.length}
                        </span>
                    </h2>
                    {subscriptions.length === 0 ? (
                        <div className="bg-gray-50 rounded-2xl p-10 text-center text-sm text-gray-600">
                            현재 이용 중인 렌탈 서비스가 없습니다.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                            {subscriptions.map((sub: PopulatedSubscription) => (
                                <div key={sub._id} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow flex flex-col">
                                    <div className="p-4 border-b border-gray-50 flex justify-between items-center bg-gray-50/70">
                                        <span
                                            className={`text-xs font-bold px-2.5 py-1 rounded-full ${
                                                sub.status === 'active'
                                                    ? 'bg-emerald-100 text-emerald-700'
                                                    : sub.status === 'overdue'
                                                    ? 'bg-red-100 text-red-700'
                                                    : 'bg-gray-200 text-gray-700'
                                            }`}
                                        >
                                            {SUB_STATUS_LABEL[sub.status] || sub.status}
                                        </span>
                                        {sub.next_payment_due && (
                                            <span className="text-xs text-gray-600">
                                                다음 결제: {new Date(sub.next_payment_due).toLocaleDateString('ko-KR')}
                                            </span>
                                        )}
                                    </div>
                                    <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                                        <div className="flex gap-4 items-center">
                                            {sub.artwork_id?.firebase_image_url && (
                                                <Link
                                                    href={`/artwork/${sub.artwork_id._id}`}
                                                    className="w-16 h-16 rounded-xl bg-[#F7F6F3] relative overflow-hidden shrink-0 p-1.5"
                                                >
                                                    <Image
                                                        src={sub.artwork_id.firebase_image_url}
                                                        alt={sub.artwork_id.title}
                                                        fill
                                                        className="object-contain p-1"
                                                    />
                                                </Link>
                                            )}
                                            <div className="min-w-0">
                                                {sub.artwork_id?._id ? (
                                                    <Link href={`/artwork/${sub.artwork_id._id}`} className="font-bold text-base text-charcoal hover:text-accent transition-colors block truncate">
                                                        {sub.artwork_id.title}
                                                    </Link>
                                                ) : (
                                                    <h3 className="font-bold text-base text-charcoal">작품 정보 없음</h3>
                                                )}
                                                <p className="text-sm text-accent font-black mt-0.5">월 ₩{sub.monthly_fee.toLocaleString()}</p>
                                            </div>
                                        </div>

                                        <div className="space-y-1.5 text-xs text-gray-600 border-t border-gray-100 pt-3">
                                            <div className="flex justify-between">
                                                <span>시작일</span>
                                                <span className="font-medium">{sub.start_date ? new Date(sub.start_date).toLocaleDateString('ko-KR') : '-'}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span>약정 종료일</span>
                                                <span className="font-medium">{sub.end_date ? new Date(sub.end_date).toLocaleDateString('ko-KR') : '-'}</span>
                                            </div>
                                        </div>

                                        {sub.status === 'overdue' && (
                                            <div className="p-3 rounded-xl bg-red-50 border border-red-200 text-[11px] text-red-800 leading-relaxed">
                                                <strong>월 렌탈료 입금 확인이 지연되고 있습니다.</strong><br />
                                                입금 완료 후 고객센터 또는 아래 문의하기로 알려주시면 즉시 정상 처리해 드립니다.
                                            </div>
                                        )}

                                        <Link
                                            href={`/inquiry?type=rental&subject=${encodeURIComponent(`[렌탈 교체·연장·반납 문의] ${sub.artwork_id?.title || ''}`)}`}
                                            className="w-full py-2.5 text-center rounded-xl border border-gray-200 text-xs font-bold text-charcoal hover:border-black transition-colors"
                                        >
                                            교체 · 연장 · 반납 문의하기
                                        </Link>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* Orders */}
                <section id="orders" className="scroll-mt-36">
                    <h2 className="text-2xl font-serif mb-6 flex items-center gap-3">
                        주문 내역
                        <span className="text-xs font-sans font-bold bg-black text-white px-2.5 py-0.5 rounded-full">
                            {orders.length}
                        </span>
                    </h2>
                    <div className="space-y-5">
                        {orders.length === 0 ? (
                            <div className="bg-gray-50 rounded-2xl p-10 text-center text-sm text-gray-600">
                                주문 내역이 없습니다.
                            </div>
                        ) : (
                            orders.map((order: PopulatedOrder) => {
                                const firstItem = order.items[0];
                                const thumbUrl =
                                    firstItem?.artwork_id?.firebase_image_url ||
                                    firstItem?.artwork_snapshot?.image_url ||
                                    '';
                                const itemTitle =
                                    firstItem?.artwork_id?.title ||
                                    firstItem?.artwork_snapshot?.title ||
                                    '작품 정보';
                                const itemHref = firstItem?.artwork_id?._id
                                    ? `/artwork/${firstItem.artwork_id._id}`
                                    : null;

                                return (
                                    <div key={order._id} className="bg-white border border-gray-100 rounded-2xl p-5 sm:p-6 shadow-sm">
                                        <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-5">
                                            <div className="flex items-start gap-4">
                                                {thumbUrl && (
                                                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl bg-[#F7F6F3] relative overflow-hidden shrink-0 border border-gray-100">
                                                        <Image
                                                            src={thumbUrl}
                                                            alt={itemTitle}
                                                            fill
                                                            className="object-contain p-1.5"
                                                        />
                                                    </div>
                                                )}
                                                <div className="space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2 mb-1">
                                                        <span className="text-xs font-mono font-bold text-gray-600">
                                                            {order.order_number || `#${order._id.toString().substring(0, 8)}`}
                                                        </span>
                                                        <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${ORDER_STATUS_META[order.status]?.badgeClass || 'bg-gray-100 text-gray-800'}`}>
                                                            {ORDER_STATUS_META[order.status]?.label || order.status}
                                                        </span>
                                                        {firstItem?.type === 'rental' && (
                                                            <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-accent/15 text-accent">
                                                                렌탈 ({firstItem.rental_months || 3}개월 약정)
                                                            </span>
                                                        )}
                                                    </div>
                                                    {itemHref ? (
                                                        <Link href={itemHref} className="font-bold text-base sm:text-lg text-charcoal hover:text-accent transition-colors block">
                                                            {itemTitle}
                                                            {order.items.length > 1 && ` 외 ${order.items.length - 1}건`}
                                                        </Link>
                                                    ) : (
                                                        <p className="font-bold text-base sm:text-lg text-charcoal">
                                                            {itemTitle}
                                                            {order.items.length > 1 && ` 외 ${order.items.length - 1}건`}
                                                        </p>
                                                    )}
                                                    {order.items.length > 1 && (
                                                        <ul className="mt-1.5 space-y-0.5 text-xs text-gray-600">
                                                            {order.items.map((it, idx) => (
                                                                <li key={idx}>
                                                                    • {it.artwork_id?.title || it.artwork_snapshot?.title || '작품 정보'} (
                                                                    {it.type === 'rental' ? `렌탈 ${it.rental_months || 3}개월` : '구매'}
                                                                    {it.price ? ` · ₩${it.price.toLocaleString()}` : ''})
                                                                </li>
                                                            ))}
                                                        </ul>
                                                    )}
                                                    <p className="text-xs text-gray-500">
                                                        주문일: {new Date(order.createdAt).toLocaleDateString('ko-KR')}
                                                        {order.shipping_address?.address
                                                            ? ` · 배송지: ${order.shipping_address.address}`
                                                            : ''}
                                                    </p>
                                                    {order.status === 'cancelled' && order.cancellation_reason && (
                                                        <p className="text-xs text-red-600 font-medium">
                                                            취소 사유: {order.cancellation_reason}
                                                        </p>
                                                    )}
                                                </div>
                                            </div>

                                            <div className="flex flex-wrap items-center gap-6 lg:text-right">
                                                <div>
                                                    <span className="text-xs font-bold text-gray-500 block mb-0.5">주문 금액</span>
                                                    <span className="font-serif text-xl font-bold text-charcoal tabular-nums">₩ {order.total_amount.toLocaleString()}</span>
                                                </div>
                                            </div>
                                        </div>

                                        {/* 배송 송장 정보 */}
                                        {(order.tracking_carrier || order.tracking_number) && (
                                            <div className="mt-4 pt-3 border-t border-gray-100 flex items-center gap-2 text-xs text-gray-700">
                                                <Truck className="w-4 h-4 text-accent shrink-0" />
                                                <span className="font-bold">배송 정보:</span>
                                                <span>{order.tracking_carrier || '전문 운송'}</span>
                                                {order.tracking_number && (
                                                    <span className="font-mono font-bold text-charcoal">{order.tracking_number}</span>
                                                )}
                                            </div>
                                        )}

                                        {/* 입금 대기 계좌 안내 + 계좌 복사 + 주문 취소 */}
                                        {order.status === 'pending_deposit' && (
                                            <MyOrderActions
                                                orderId={order._id}
                                                bankInfo={order.bank_info}
                                                depositorName={order.depositor_name}
                                            />
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </section>

                {/* 나의 1:1 문의 내역 */}
                <section id="inquiries" className="scroll-mt-36">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-2xl font-serif flex items-center gap-3">
                            나의 1:1 문의 내역
                            <span className="text-xs font-sans font-bold bg-gray-800 text-white px-2.5 py-0.5 rounded-full">
                                {inquiries.length}
                            </span>
                        </h2>
                        <Link
                            href="/inquiry"
                            className="text-xs font-bold text-gray-600 hover:text-accent border-b border-gray-200 pb-0.5 transition-colors"
                        >
                            새 문의 작성하기
                        </Link>
                    </div>
                    {inquiries.length === 0 ? (
                        <div className="bg-gray-50 rounded-2xl p-10 text-center text-sm text-gray-600">
                            접수된 1:1 문의 내역이 없습니다.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {inquiries.map((inq) => (
                                <div key={inq._id} className="bg-white border border-gray-100 rounded-2xl p-5 shadow-sm space-y-2">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <div className="flex items-center gap-2">
                                            <span className="text-xs font-bold px-2.5 py-0.5 rounded-full bg-surface text-charcoal">
                                                {INQUIRY_TYPE_LABEL[inq.type] || inq.type}
                                            </span>
                                            <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${
                                                inq.status === 'completed'
                                                    ? 'bg-emerald-50 text-emerald-700'
                                                    : inq.status === 'contacted'
                                                    ? 'bg-blue-50 text-blue-700'
                                                    : 'bg-gray-100 text-gray-700'
                                            }`}>
                                                {INQUIRY_STATUS_LABEL[inq.status] || inq.status}
                                            </span>
                                            {inq.artwork_id?.title && (
                                                <Link
                                                    href={`/artwork/${inq.artwork_id._id}`}
                                                    className="text-xs font-bold text-accent hover:underline"
                                                >
                                                    [{inq.artwork_id.title}]
                                                </Link>
                                            )}
                                        </div>
                                        <span className="text-xs text-gray-500">
                                            {new Date(inq.createdAt).toLocaleDateString('ko-KR')}
                                        </span>
                                    </div>
                                    <p className="text-sm text-gray-700 whitespace-pre-wrap leading-relaxed">
                                        {inq.message || '(문의 내용 없음)'}
                                    </p>
                                    {inq.admin_reply && (
                                        <div className="mt-3 p-4 rounded-xl bg-[#F4F1EE]/70 border border-[#C5A059]/30 space-y-1.5">
                                            <div className="flex items-center justify-between text-xs">
                                                <span className="font-bold text-accent">관리자 답변</span>
                                                {inq.replied_at && (
                                                    <span className="text-gray-500">
                                                        {new Date(inq.replied_at).toLocaleString('ko-KR')}
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs sm:text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                                                {inq.admin_reply}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* Art Logistics Quotes */}
                <section id="logistics" className="scroll-mt-36">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-2xl font-serif flex items-center gap-3">
                            나의 아트물류 견적 및 답변
                            <span className="text-xs font-sans font-bold bg-black text-white px-2.5 py-0.5 rounded-full">
                                {logisticsQuotes.length}
                            </span>
                        </h2>
                        <Link
                            href="/logistics"
                            className="text-xs font-bold text-gray-600 hover:text-accent border-b border-gray-200 pb-0.5 transition-colors"
                        >
                            새 물류 견적 · 상담
                        </Link>
                    </div>
                    {logisticsQuotes.length === 0 ? (
                        <div className="bg-gray-50 rounded-2xl p-10 text-center text-sm text-gray-600">
                            접수된 아트물류 견적 내역이 없습니다.
                        </div>
                    ) : (
                        <div className="space-y-5">
                            {logisticsQuotes.map((lq) => {
                                const confirmedTotal = lq.final_quote?.totalWithVat;
                                const displayTotal = confirmedTotal ?? lq.estimated_quote.totalWithVat;
                                return (
                                    <div
                                        key={lq._id}
                                        className="bg-white border border-gray-100 rounded-2xl p-6 space-y-4 shadow-sm"
                                    >
                                        <div className="flex flex-col lg:flex-row justify-between lg:items-center gap-4">
                                            <div className="space-y-1">
                                                <div className="flex flex-wrap items-center gap-2 mb-1">
                                                    <span className="text-xs font-mono font-bold text-gray-700">
                                                        {lq.quote_number}
                                                    </span>
                                                    <span className={`text-xs font-bold px-2.5 py-0.5 rounded-full ${LOGISTICS_STATUS_META[lq.status]?.badgeClass || 'bg-gray-100 text-gray-800'}`}>
                                                        {LOGISTICS_STATUS_META[lq.status]?.label || lq.status}
                                                    </span>
                                                </div>
                                                <p className="font-bold text-base text-black">
                                                    {lq.organization} · {REGION_LABELS[lq.origin_region]} ➔{' '}
                                                    {REGION_LABELS[lq.dest_region]} ({TRIP_TYPE_LABELS[lq.trip_type]})
                                                </p>
                                                <p className="text-xs text-gray-600">
                                                    총 {lq.total_pieces}점 ·{' '}
                                                    {lq.final_quote?.recommendedTruck ||
                                                        lq.estimated_quote.recommendedTruck}
                                                    {(lq.dispatch?.confirmed_date || lq.desired_schedule_date) &&
                                                        ` · 반입 ${lq.dispatch?.confirmed_date || lq.desired_schedule_date}`}
                                                    {(lq.dispatch?.return_date || lq.desired_return_date) &&
                                                        ` / 철수 ${lq.dispatch?.return_date || lq.desired_return_date}`}
                                                </p>
                                            </div>
                                            <div className="flex flex-col sm:flex-row lg:flex-col items-start lg:items-end gap-2">
                                                <div className="lg:text-right">
                                                    <span className="text-xs font-bold text-gray-600 block mb-0.5">
                                                        {confirmedTotal !== undefined
                                                            ? '확정 견적 (VAT 포함)'
                                                            : displayTotal > 0
                                                            ? '예상 견적 (VAT 포함)'
                                                            : '견적 안내'}
                                                    </span>
                                                    <span className="font-serif text-xl font-bold text-black tabular-nums">
                                                        {displayTotal > 0 ? `₩${displayTotal.toLocaleString()}` : '실사·상담 후 산출'}
                                                    </span>
                                                </div>
                                                {lq.status !== 'cancelled' && (
                                                    lq.contract?.signed_at && lq.sign_token ? (
                                                        <Link
                                                            href={`/logistics/sign/${lq.sign_token}`}
                                                            className="px-4 py-2 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100 transition-colors"
                                                        >
                                                            서명된 전자계약서 보기
                                                        </Link>
                                                    ) : lq.sign_token &&
                                                      (lq.status === 'quoted' || lq.status === 'confirmed') ? (
                                                        <Link
                                                            href={`/logistics/sign/${lq.sign_token}`}
                                                            className="px-4 py-2 rounded-full text-xs font-bold bg-black text-white hover:bg-accent hover:text-charcoal transition-colors"
                                                        >
                                                            전자계약서 확인 및 서명
                                                        </Link>
                                                    ) : (
                                                        <span className="px-3 py-1.5 rounded-full text-[11px] font-semibold bg-gray-100 text-gray-600">
                                                            견적 확정 후 서명 활성화
                                                        </span>
                                                    )
                                                )}
                                            </div>
                                        </div>

                                        {lq.admin_reply && (
                                            <div className="p-4 rounded-xl bg-[#F4F1EE]/70 border border-[#C5A059]/30 space-y-1.5">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-bold text-accent">
                                                        담당자 답변
                                                    </span>
                                                    {lq.replied_at && (
                                                        <span className="text-gray-500">
                                                            {new Date(lq.replied_at).toLocaleString('ko-KR')}
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs sm:text-sm text-gray-800 whitespace-pre-wrap leading-relaxed">
                                                    {lq.admin_reply}
                                                </p>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </section>

                {/* Wishlist */}
                <section id="wishlist" className="scroll-mt-36">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-2xl font-serif">위시리스트</h2>
                        {validWishlist.length > 0 && (
                            <Link
                                href="/gallery/wishlist"
                                className="text-xs font-bold text-gray-600 hover:text-accent border-b border-gray-200 pb-0.5 transition-colors"
                            >
                                전체보기 및 일괄 문의
                            </Link>
                        )}
                    </div>
                    {validWishlist.length === 0 ? (
                        <div className="bg-gray-50 rounded-2xl p-10 text-center text-sm text-gray-600">
                            위시리스트가 비어있습니다.
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-6">
                            {validWishlist.map((art: PopulatedArtwork) => (
                                <Link href={`/artwork/${art._id}`} key={art._id} className="group block">
                                    <div className="aspect-[4/4] overflow-hidden rounded-2xl bg-[#F7F6F3] mb-3 relative p-3 border border-gray-100">
                                        <div className="relative w-full h-full">
                                            <Image
                                                src={art.firebase_image_url}
                                                alt={art.title}
                                                fill
                                                className="object-contain group-hover:scale-105 transition-transform duration-500"
                                            />
                                        </div>
                                    </div>
                                    <h3 className="font-bold text-sm sm:text-base truncate group-hover:text-accent transition-colors">{art.title}</h3>
                                    <p className="text-xs font-medium text-gray-600">
                                        {art.artist_id?.name || '작가 미상'}
                                    </p>
                                    <div className="flex items-center justify-between gap-2 mt-1">
                                        <span className="text-xs font-bold text-charcoal">
                                            {art.price > 0 ? `₩ ${art.price.toLocaleString()}` : '별도 문의'}
                                        </span>
                                        {art.rental_status && art.rental_status !== 'available' && (
                                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">
                                                {art.rental_status === 'sold'
                                                    ? '판매 완료'
                                                    : art.rental_status === 'rented'
                                                    ? '렌탈 중'
                                                    : '예약 중'}
                                            </span>
                                        )}
                                    </div>
                                </Link>
                            ))}
                        </div>
                    )}
                </section>

                {/* Partner Application */}
                {user.role === 'user' && (user.status === 'none' || user.status === 'rejected') && (
                    <section id="partner-apply" className="scroll-mt-36 bg-gray-900 rounded-[36px] p-10 lg:p-14 text-center text-white relative overflow-hidden">
                        <div className="relative z-10 max-w-2xl mx-auto space-y-6">
                            <div>
                                <span className="text-accent font-black tracking-[0.25em] text-xs uppercase block mb-3">파트너 모집 · 작가 · 물류차량</span>
                                <h2 className="text-2xl sm:text-4xl font-serif mb-3">
                                    {user.status === 'rejected'
                                        ? '파트너 신청 내용을 보완해 다시 지원해 보세요'
                                        : '작가 또는 물류차량 파트너로 함께하시겠습니까?'}
                                </h2>
                                <p className="text-gray-300 text-sm sm:text-base leading-relaxed">
                                    원화 전시·판매·렌탈을 위한 작가 입점과, 미술품 전문 배차·운송을 위한 물류차량 파트너 신청을 모두 진행하실 수 있습니다.
                                </p>
                            </div>
                            <div className="flex flex-wrap items-center justify-center gap-3">
                                <Link
                                    href="/partner/join"
                                    className="inline-flex items-center gap-2 px-7 py-4 bg-white text-black rounded-full font-bold text-sm hover:bg-accent hover:text-charcoal transition-all duration-300"
                                >
                                    {user.status === 'rejected' ? '작가(파트너) 다시 신청하기' : '작가 입점 신청하기'}
                                </Link>
                                <Link
                                    href="/partner/join?type=logistics"
                                    className="inline-flex items-center gap-2 px-7 py-4 bg-white/10 text-white border border-white/25 rounded-full font-bold text-sm hover:bg-accent hover:text-charcoal hover:border-accent transition-all duration-300"
                                >
                                    <Truck className="w-4 h-4" />
                                    {user.status === 'rejected' ? '물류차량 파트너 다시 신청하기' : '물류차량 파트너 신청하기'}
                                </Link>
                            </div>
                        </div>
                    </section>
                )}

                {user.status === 'pending' && (
                    <section id="partner-apply" className="scroll-mt-36 bg-amber-50 rounded-3xl p-8 text-center border border-amber-200">
                        <h2 className="text-xl font-bold mb-2 text-amber-900">파트너 입점 심사 진행 중</h2>
                        <p className="text-sm text-amber-800">
                            현재 파트너 신청이 접수되어 검토 중입니다. 승인 완료 시 사이트 알림으로 안내해 드립니다.
                        </p>
                    </section>
                )}

                {/* Account Management */}
                <div id="account-controls" className="scroll-mt-24">
                    <MyAccountControls
                        initialTab={user.mustChangePassword ? 'password' : 'profile'}
                        initialProfile={{
                            name: user.name,
                            phone: user.phone,
                            address: user.address,
                            detailAddress: user.detailAddress,
                            zipCode: user.zipCode,
                            role: user.role,
                        }}
                    />
                </div>
            </div>
        </main>
    );
}
