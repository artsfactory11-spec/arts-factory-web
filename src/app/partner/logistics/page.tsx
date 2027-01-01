export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import LogisticsQuote from '@/models/LogisticsQuote';
import { isValidObjectId } from '@/lib/auth-guards';
import {
    Truck,
    Calendar,
    MapPin,
    Phone,
    ShieldCheck,
    Package,
    Clock,
    ArrowLeft,
} from 'lucide-react';

export const metadata: Metadata = {
    title: '물류차량 파트너 포털',
    description: '아트팩토리 승인 물류차량 파트너 전용 배차 일정 및 작업지시서 포털입니다.',
};

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
    pending: { label: '접수 대기', className: 'bg-gray-100 text-gray-700' },
    reviewing: { label: '검토 중', className: 'bg-blue-50 text-blue-700' },
    quoted: { label: '견적 전달', className: 'bg-indigo-50 text-indigo-700' },
    confirmed: { label: '배차 확정', className: 'bg-amber-50 text-amber-800 border border-amber-200' },
    in_transit: { label: '운송·설치 중', className: 'bg-emerald-50 text-emerald-700 border border-emerald-200' },
    completed: { label: '완료', className: 'bg-charcoal text-white' },
    cancelled: { label: '취소', className: 'bg-red-50 text-red-600' },
};

const REGION_LABEL: Record<string, string> = {
    capital: '수도권',
    chungcheong: '충청·대전',
    jeolla: '전라·광주',
    gyeongsang: '경상',
    gangwon_jeju: '강원·제주',
};

interface AssignedQuoteRow {
    _id: { toString(): string };
    quote_number: string;
    organization: string;
    name: string;
    phone: string;
    status: string;
    origin_region: string;
    dest_region: string;
    total_pieces: number;
    desired_schedule_date?: string;
    artworks?: { title: string; quantity: number; sizeTier?: string }[];
    dispatch?: {
        confirmed_date?: string;
        return_date?: string;
        origin_detail_address?: string;
        dest_detail_address?: string;
        vehicle_info?: string;
        handler_team?: string;
        dispatch_memo?: string;
    };
}

interface PartnerProfileRow {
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
}

export default async function LogisticsPartnerPortalPage() {
    const session = await getServerSession(authOptions);

    if (!session?.user?.id) {
        redirect('/partner/login?callbackUrl=/partner/logistics');
    }

    const isAllowed =
        session.user.role === 'admin' ||
        (session.user.role === 'partner' &&
            session.user.status === 'approved' &&
            session.user.partnerType === 'logistics');

    if (!isAllowed) {
        redirect('/partner');
    }

    let profile: PartnerProfileRow | null = null;
    let assignedQuotes: AssignedQuoteRow[] = [];

    const conn = await dbConnect();
    if (conn && isValidObjectId(session.user.id)) {
        const [userDoc, quoteDocs] = await Promise.all([
            User.findById(session.user.id)
                .select('name phone logistics_profile')
                .lean<PartnerProfileRow | null>(),
            // 보안 격리: 원가정산(cost_settlement)·내부메모(internal_note)·마진 제외, 본인 배차 건만 조회
            LogisticsQuote.find({
                'dispatch.assigned_partner_id': session.user.id,
            })
                .select(
                    'quote_number organization name phone status origin_region dest_region total_pieces desired_schedule_date artworks.title artworks.quantity artworks.sizeTier dispatch.confirmed_date dispatch.return_date dispatch.origin_detail_address dispatch.dest_detail_address dispatch.vehicle_info dispatch.handler_team dispatch.dispatch_memo'
                )
                .sort({ 'dispatch.confirmed_date': 1, createdAt: -1 })
                .limit(50)
                .lean<AssignedQuoteRow[]>(),
        ]);

        profile = userDoc;
        assignedQuotes = quoteDocs || [];
    }

    const lp = profile?.logistics_profile;

    return (
        <main className="min-h-screen bg-surface pt-8 sm:pt-12 pb-24 px-4 sm:px-6 lg:px-12">
            <div className="max-w-5xl mx-auto space-y-8">
                {/* 헤더 */}
                <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="space-y-1.5">
                        <span className="text-xs font-black tracking-[0.2em] text-[#9e7c38] uppercase inline-flex items-center gap-1.5">
                            <Truck className="w-3.5 h-3.5" />
                            물류차량 파트너 포털
                        </span>
                        <h1 className="text-2xl sm:text-4xl font-serif text-charcoal">
                            {lp?.companyName || session.user.name}님, 배차 현황
                        </h1>
                    </div>
                    <Link
                        href="/mypage"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-gray-200 text-xs font-bold text-charcoal hover:border-black transition-colors"
                    >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        마이페이지
                    </Link>
                </div>

                {/* 본인 차량 프로필 요약 */}
                <section className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 sm:p-7">
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-sm">
                        <div>
                            <p className="text-[11px] font-bold text-gray-500 mb-1">차량 종류</p>
                            <p className="font-bold text-charcoal">{lp?.vehicleType || '미등록'}</p>
                        </div>
                        <div>
                            <p className="text-[11px] font-bold text-gray-500 mb-1">차량번호</p>
                            <p className="font-bold text-charcoal">{lp?.vehicleNumber || '미등록'}</p>
                        </div>
                        <div>
                            <p className="text-[11px] font-bold text-gray-500 mb-1">활동 권역</p>
                            <p className="font-bold text-charcoal">
                                {(lp?.serviceRegions || []).join(', ') || '미등록'}
                            </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                            {lp?.hasLiftGate && (
                                <span className="px-2.5 py-1 rounded-full bg-[#F4F1EE] text-[#9e7c38] text-[11px] font-bold">
                                    파워 리프트
                                </span>
                            )}
                            {lp?.hasCargoInsurance && (
                                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 text-[11px] font-bold">
                                    <ShieldCheck className="w-3.5 h-3.5" /> 적재물보험
                                </span>
                            )}
                            {!lp?.hasLiftGate && !lp?.hasCargoInsurance && (
                                <span className="text-xs text-gray-400">특수 장비 정보 없음</span>
                            )}
                        </div>
                    </div>
                </section>

                {/* 배차 일정 목록 */}
                <section className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-bold text-charcoal">
                            배정된 운송·설치 일정{' '}
                            <span className="text-[#9e7c38] tabular-nums">{assignedQuotes.length}</span>
                        </h2>
                    </div>

                    {assignedQuotes.length === 0 ? (
                        <div className="bg-white rounded-3xl border border-dashed border-gray-200 p-12 text-center space-y-3">
                            <Clock className="w-8 h-8 text-gray-400 mx-auto" />
                            <p className="font-bold text-charcoal text-sm sm:text-base">
                                현재 배정된 운송 일정이 없습니다.
                            </p>
                            <p className="text-xs sm:text-sm text-gray-500">
                                관리자가 배차를 확정하면 이곳에 출발·도착 주소와 작품 정보가 즉시 표시됩니다.
                            </p>
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {assignedQuotes.map((q) => {
                                const badge = STATUS_LABEL[q.status] || STATUS_LABEL.pending;
                                const workDate = q.dispatch?.confirmed_date || q.desired_schedule_date || '일정 협의';
                                return (
                                    <article
                                        key={q._id.toString()}
                                        className="bg-white rounded-3xl border border-gray-100 shadow-sm p-6 space-y-4"
                                    >
                                        <div className="flex flex-wrap items-start justify-between gap-3">
                                            <div>
                                                <div className="flex items-center gap-2 flex-wrap">
                                                    <span className="text-xs font-black text-gray-500 tabular-nums">
                                                        {q.quote_number}
                                                    </span>
                                                    <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}>
                                                        {badge.label}
                                                    </span>
                                                </div>
                                                <h3 className="text-base sm:text-lg font-bold text-charcoal mt-1">
                                                    {q.organization} · {q.name}
                                                </h3>
                                            </div>
                                            <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-charcoal bg-[#F7F6F3] px-3.5 py-2 rounded-xl">
                                                <Calendar className="w-4 h-4 text-[#9e7c38]" />
                                                <span>{workDate}</span>
                                                {q.dispatch?.return_date && (
                                                    <span className="text-gray-500 font-medium">
                                                        ~ {q.dispatch.return_date}
                                                    </span>
                                                )}
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm text-gray-700">
                                            <div className="flex items-start gap-2 bg-gray-50 rounded-2xl p-3.5">
                                                <MapPin className="w-4 h-4 text-[#9e7c38] shrink-0 mt-0.5" />
                                                <div>
                                                    <p className="font-bold text-charcoal">
                                                        {REGION_LABEL[q.origin_region] || q.origin_region} →{' '}
                                                        {REGION_LABEL[q.dest_region] || q.dest_region}
                                                    </p>
                                                    <p className="text-xs text-gray-600 mt-1">
                                                        출발: {q.dispatch?.origin_detail_address || '관리자 확인 필요'}
                                                    </p>
                                                    <p className="text-xs text-gray-600 mt-0.5">
                                                        도착: {q.dispatch?.dest_detail_address || '관리자 확인 필요'}
                                                    </p>
                                                </div>
                                            </div>

                                            <div className="space-y-2 bg-gray-50 rounded-2xl p-3.5">
                                                <div className="flex items-center gap-2">
                                                    <Package className="w-4 h-4 text-[#9e7c38] shrink-0" />
                                                    <span className="font-bold text-charcoal">
                                                        총 {q.total_pieces || 0}점
                                                    </span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <Phone className="w-4 h-4 text-[#9e7c38] shrink-0" />
                                                    <a
                                                        href={`tel:${q.phone}`}
                                                        className="font-bold text-charcoal underline underline-offset-4 hover:text-[#9e7c38]"
                                                    >
                                                        {q.phone}
                                                    </a>
                                                </div>
                                                {q.dispatch?.handler_team && (
                                                    <p className="text-xs text-gray-600">
                                                        투입팀: {q.dispatch.handler_team}
                                                    </p>
                                                )}
                                            </div>
                                        </div>

                                        {q.dispatch?.dispatch_memo && (
                                            <p className="text-xs sm:text-sm text-gray-700 bg-[#F4F1EE]/70 border border-[#C5A059]/25 rounded-2xl px-4 py-3 leading-relaxed">
                                                <strong className="text-[#9e7c38] mr-1.5">배차 전달사항:</strong>
                                                {q.dispatch.dispatch_memo}
                                            </p>
                                        )}
                                    </article>
                                );
                            })}
                        </div>
                    )}
                </section>
            </div>
        </main>
    );
}
