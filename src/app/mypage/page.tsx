export const dynamic = 'force-dynamic';

import dbConnect from "@/lib/mongodb";
import Order from "@/models/Order";
import Subscription from "@/models/Subscription";
import User from "@/models/User";
import LogisticsQuote from "@/models/LogisticsQuote";
import { REGION_LABELS, Region, TRIP_TYPE_LABELS, TripType } from "@/lib/logistics-pricing";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { redirect } from "next/navigation";
import Image from "next/image";
import Link from "next/link";
import LogoutButton from "@/components/auth/LogoutButton";
import MyAccountControls from "@/components/mypage/MyAccountControls";

interface PopulatedArtwork {
    _id: string;
    title: string;
    firebase_image_url: string;
    price: number;
    rental_price: number;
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
    status: string;
    items: {
        artwork_id?: PopulatedArtwork;
    }[];
    total_amount: number;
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
    role: string;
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

const LOGISTICS_STATUS_LABEL: Record<string, string> = {
    pending: '접수 대기',
    reviewing: '검토·실사 중',
    quoted: '확정 견적 발송',
    confirmed: '배차 확정',
    in_transit: '운송·설치 중',
    completed: '작업 완료',
    cancelled: '취소',
};

const ORDER_STATUS_LABEL: Record<string, string> = {
    pending_deposit: '입금 대기',
    paid: '결제 완료',
    shipping: '배송 중',
    completed: '완료',
    cancelled: '취소됨',
};

const SUB_STATUS_LABEL: Record<string, string> = {
    pending_approve: '승인 대기',
    active: '이용 중',
    overdue: '연체',
    ended: '종료',
    cancelled: '해지',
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
            populate: { path: 'artist_id', select: 'name' }
        })
        .lean() as unknown as PopulatedUser | null;

    if (!user) return null;

    const [orders, subscriptions, logisticsQuotes] = await Promise.all([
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
    ]);

    return {
        user: JSON.parse(JSON.stringify(user)) as PopulatedUser,
        orders: JSON.parse(JSON.stringify(orders)) as PopulatedOrder[],
        subscriptions: JSON.parse(JSON.stringify(subscriptions)) as PopulatedSubscription[],
        logisticsQuotes: JSON.parse(JSON.stringify(logisticsQuotes)) as PopulatedLogisticsQuote[],
    };
}

export default async function MyPage() {
    const data = await getMyData();

    if (!data) {
        redirect('/login?callbackUrl=/mypage');
    }

    const { user, orders, subscriptions, logisticsQuotes } = data;
    const validWishlist = (user.wishlist || []).filter(Boolean);

    return (
        <main className="min-h-screen bg-white pt-16 pb-20 px-6 lg:px-12">
            <div className="max-w-7xl mx-auto space-y-20">
                {/* Header */}
                <div className="border-b border-black pb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-6">
                    <div>
                        <span className="text-xs font-bold text-gray-600 uppercase tracking-widest block mb-2">My Account</span>
                        <h1 className="text-4xl sm:text-5xl font-serif italic text-black">{user.name}님, 안녕하세요.</h1>
                        <p className="mt-3 text-gray-700">{user.email}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-3">
                        {user.role === 'partner' && user.status === 'approved' && (
                            <Link
                                href="/partner"
                                className="px-5 py-2.5 rounded-full bg-charcoal text-white text-xs font-bold hover:bg-accent transition-colors"
                            >
                                파트너 대시보드
                            </Link>
                        )}
                        {user.role === 'admin' && (
                            <Link
                                href="/admin"
                                className="px-5 py-2.5 rounded-full bg-black text-white text-xs font-bold hover:bg-accent transition-colors"
                            >
                                관리자 콘솔
                            </Link>
                        )}
                        <LogoutButton />
                    </div>
                </div>

                {/* Subscriptions */}
                <section>
                    <h2 className="text-2xl font-serif italic mb-8 flex items-center gap-4">
                        나의 구독 (렌탈)
                        <span className="text-sm font-sans font-bold bg-accent text-white px-3 py-1 rounded-full not-italic">
                            {subscriptions.length}
                        </span>
                    </h2>
                    {subscriptions.length === 0 ? (
                        <div className="bg-gray-50 rounded-2xl p-12 text-center text-gray-600">
                            현재 이용 중인 렌탈 서비스가 없습니다.
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8">
                            {subscriptions.map((sub: PopulatedSubscription) => (
                                <div key={sub._id} className="bg-white border border-gray-100 rounded-2xl overflow-hidden shadow-sm hover:shadow-md transition-shadow">
                                    <div className="p-6 border-b border-gray-50 flex justify-between items-center bg-gray-50/50">
                                        <span className={`text-xs font-black tracking-wider px-2.5 py-1 rounded ${sub.status === 'active' ? 'bg-green-100 text-green-700' : 'bg-gray-200 text-gray-700'}`}>
                                            {SUB_STATUS_LABEL[sub.status] || sub.status}
                                        </span>
                                        {sub.next_payment_due && (
                                            <span className="text-xs text-gray-600">
                                                다음 결제일: {new Date(sub.next_payment_due).toLocaleDateString('ko-KR')}
                                            </span>
                                        )}
                                    </div>
                                    <div className="p-6">
                                        <h3 className="font-serif text-xl italic mb-2">{sub.artwork_id?.title || '작품 정보 없음'}</h3>
                                        <p className="text-sm text-gray-700 mb-6 font-medium">월 {sub.monthly_fee.toLocaleString()}원</p>
                                        <div className="space-y-2 text-xs text-gray-600">
                                            <div className="flex justify-between">
                                                <span>시작일</span>
                                                <span>{sub.start_date ? new Date(sub.start_date).toLocaleDateString('ko-KR') : '-'}</span>
                                            </div>
                                            <div className="flex justify-between">
                                                <span>약정 종료일</span>
                                                <span>{sub.end_date ? new Date(sub.end_date).toLocaleDateString('ko-KR') : '-'}</span>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </section>

                {/* Orders */}
                <section>
                    <h2 className="text-2xl font-serif italic mb-8">주문 내역</h2>
                    <div className="space-y-6">
                        {orders.length === 0 ? (
                            <div className="bg-gray-50 rounded-2xl p-12 text-center text-gray-600">
                                주문 내역이 없습니다.
                            </div>
                        ) : (
                            orders.map((order: PopulatedOrder) => (
                                <div key={order._id} className="bg-white border border-gray-100 rounded-2xl p-6 flex flex-col lg:flex-row justify-between lg:items-center gap-6">
                                    <div className="space-y-1">
                                        <div className="flex items-center gap-3 mb-2">
                                            <span className="text-xs font-mono text-gray-600">#{order._id.toString().substring(0, 8)}</span>
                                            <span className="text-xs font-black tracking-wider bg-gray-100 px-2.5 py-1 rounded text-gray-800">
                                                {ORDER_STATUS_LABEL[order.status] || order.status}
                                            </span>
                                        </div>
                                        <p className="font-bold text-lg">
                                            {order.items[0]?.artwork_id?.title || '삭제된 작품'}
                                            {order.items.length > 1 && ` 외 ${order.items.length - 1}건`}
                                        </p>
                                        <p className="text-sm text-gray-600">{new Date(order.createdAt).toLocaleDateString('ko-KR')}</p>
                                    </div>
                                    <div className="flex items-center gap-8 sm:gap-12">
                                        <div>
                                            <span className="text-xs font-bold text-gray-600 uppercase block mb-1">Total</span>
                                            <span className="font-serif text-xl">{order.total_amount.toLocaleString()} KRW</span>
                                        </div>
                                        {order.status === 'pending_deposit' && (
                                            <div className="bg-blue-50 px-4 py-2 rounded-lg text-xs text-blue-700 font-bold">
                                                입금 확인 중
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))
                        )}
                    </div>
                </section>

                {/* Art Logistics Quotes */}
                <section>
                    <div className="flex justify-between items-center mb-8">
                        <h2 className="text-2xl font-serif italic flex items-center gap-4">
                            나의 아트물류 견적 및 답변
                            <span className="text-sm font-sans font-bold bg-black text-white px-3 py-1 rounded-full not-italic">
                                {logisticsQuotes.length}
                            </span>
                        </h2>
                        <Link
                            href="/logistics"
                            className="text-xs font-bold text-gray-600 hover:text-accent border-b border-gray-200 pb-1 uppercase tracking-widest transition-colors"
                        >
                            새 견적 계산하기
                        </Link>
                    </div>
                    {logisticsQuotes.length === 0 ? (
                        <div className="bg-gray-50 rounded-2xl p-12 text-center text-gray-600">
                            접수된 아트물류 견적 내역이 없습니다.
                        </div>
                    ) : (
                        <div className="space-y-6">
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
                                                    <span className="text-xs font-black tracking-wider bg-gray-100 px-2.5 py-1 rounded text-gray-800">
                                                        {LOGISTICS_STATUS_LABEL[lq.status] || lq.status}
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
                                                    <span className="text-xs font-bold text-gray-600 uppercase block mb-1">
                                                        {confirmedTotal !== undefined ? '확정 견적 (VAT 포함)' : '예상 견적 (VAT 포함)'}
                                                    </span>
                                                    <span className="font-serif text-xl font-bold text-black">
                                                        ₩{displayTotal.toLocaleString()}
                                                    </span>
                                                </div>
                                                {lq.sign_token && lq.status !== 'cancelled' && (
                                                    <Link
                                                        href={`/logistics/sign/${lq.sign_token}`}
                                                        className={`px-4 py-2 rounded-full text-xs font-bold transition-colors ${
                                                            lq.contract?.signed_at
                                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                                                                : 'bg-black text-white hover:bg-accent'
                                                        }`}
                                                    >
                                                        {lq.contract?.signed_at ? '서명된 전자계약서 보기' : '전자계약서 확인 및 서명'}
                                                    </Link>
                                                )}
                                            </div>
                                        </div>

                                        {lq.admin_reply && (
                                            <div className="p-4 rounded-xl bg-[#F4F1EE]/70 border border-[#C5A059]/30 space-y-1.5">
                                                <div className="flex items-center justify-between text-xs">
                                                    <span className="font-bold text-[#9e7c38]">
                                                        담당자 공식 답변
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
                <section>
                    <div className="flex justify-between items-center mb-8">
                        <h2 className="text-2xl font-serif italic">위시리스트</h2>
                        {validWishlist.length > 0 && (
                            <Link
                                href="/gallery/wishlist"
                                className="text-xs font-bold text-gray-600 hover:text-accent border-b border-gray-200 pb-1 uppercase tracking-widest transition-colors"
                            >
                                전체보기 및 관리
                            </Link>
                        )}
                    </div>
                    {validWishlist.length === 0 ? (
                        <div className="bg-gray-50 rounded-2xl p-12 text-center text-gray-600">
                            위시리스트가 비어있습니다.
                        </div>
                    ) : (
                        <div className="grid grid-cols-2 md:grid-cols-4 gap-6 sm:gap-8">
                            {validWishlist.map((art: PopulatedArtwork) => (
                                <Link href={`/artwork/${art._id}`} key={art._id} className="group block">
                                    <div className="aspect-[4/5] overflow-hidden rounded-2xl bg-gray-100 mb-4 relative">
                                        <Image
                                            src={art.firebase_image_url}
                                            alt={art.title}
                                            fill
                                            className="object-cover group-hover:scale-105 transition-transform duration-500"
                                        />
                                    </div>
                                    <h3 className="font-serif italic text-lg">{art.title}</h3>
                                    <p className="text-xs font-bold text-gray-600 uppercase tracking-widest">
                                        {art.artist_id?.name || '작가 미상'}
                                    </p>
                                </Link>
                            ))}
                        </div>
                    )}
                </section>

                {/* Partner Application */}
                {user.role === 'user' && (user.status === 'none' || user.status === 'rejected') && (
                    <section className="bg-gray-900 rounded-[40px] p-10 lg:p-16 text-center text-white relative overflow-hidden">
                        <div className="absolute top-0 left-0 w-full h-full opacity-20 pointer-events-none">
                            <div className="absolute top-[-50%] left-[-20%] w-[80%] h-[80%] rounded-full bg-accent blur-[120px]" />
                        </div>
                        <div className="relative z-10 max-w-2xl mx-auto space-y-8">
                            <div>
                                <span className="text-accent font-black tracking-[0.4em] text-xs uppercase block mb-4">For Artists</span>
                                <h2 className="text-3xl sm:text-4xl font-serif italic mb-4">
                                    {user.status === 'rejected'
                                        ? '파트너 신청 내용을 보완해 다시 지원해 보세요'
                                        : '작가로 활동하고 싶으신가요?'}
                                </h2>
                                <p className="text-gray-300 leading-relaxed">
                                    아트팩토리의 파트너가 되어 당신의 작품을 세상에 알리세요.<br />
                                    전시, 판매, 렌탈 등 다양한 기회가 기다리고 있습니다.
                                </p>
                            </div>
                            <Link
                                href="/partner/join"
                                className="inline-flex items-center gap-3 px-8 py-4 bg-white text-black rounded-full font-bold text-sm tracking-widest uppercase hover:bg-accent hover:text-white transition-all duration-300"
                            >
                                {user.status === 'rejected' ? '작가(파트너) 다시 신청하기' : '작가(파트너) 신청하기'}
                            </Link>
                        </div>
                    </section>
                )}

                {user.status === 'pending' && (
                    <section className="bg-gray-50 rounded-[40px] p-12 text-center border border-gray-100">
                        <h2 className="text-2xl font-serif italic mb-4 text-gray-800">심사 진행 중</h2>
                        <p className="text-gray-700">
                            현재 파트너 신청이 접수되어 심사가 진행 중입니다.<br />
                            승인 완료 시 사이트 알림을 통해 안내해 드립니다.
                        </p>
                    </section>
                )}

                {/* Account Management */}
                <MyAccountControls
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
        </main>
    );
}
