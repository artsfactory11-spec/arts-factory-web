export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import LogisticsQuote, { type LogisticsQuoteStatus } from '@/models/LogisticsQuote';
import { isValidObjectId } from '@/lib/auth-guards';
import type { PartnerAssignedQuote } from '@/app/actions/logistics-partner';
import LogisticsPartnerPortalClient from '@/components/partner/LogisticsPartnerPortalClient';
import { Truck, ShieldCheck, ArrowLeft } from 'lucide-react';

export const metadata: Metadata = {
    title: '물류차량 파트너 포털',
    description: '아트팩토리 승인 물류차량 파트너 전용 배차 일정 및 작업지시서 포털입니다.',
};

interface AssignedQuoteRow {
    _id: { toString(): string };
    quote_number: string;
    organization: string;
    name: string;
    phone: string;
    status: LogisticsQuoteStatus;
    origin_region: string;
    dest_region: string;
    total_pieces: number;
    desired_schedule_date?: string;
    artworks?: { title: string; quantity: number; sizeTier?: string; photos?: string[] }[];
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
        url: string;
        category: 'site_survey' | 'artwork' | 'before_load' | 'after_install';
        caption?: string;
        uploadedBy?: string;
        uploadedAt?: Date;
    }[];
    cost_settlement?: {
        partner_vehicle_cost?: number;
        settled?: boolean;
        settled_at?: Date;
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
    let serializedQuotes: PartnerAssignedQuote[] = [];

    const conn = await dbConnect();
    if (conn && isValidObjectId(session.user.id)) {
        const [userDoc, quoteDocs] = await Promise.all([
            User.findById(session.user.id)
                .select('name phone logistics_profile')
                .lean<PartnerProfileRow | null>(),
            // 보안 격리: 총 견적가(estimated_quote/final_quote)·내부메모(internal_note)·타 원가/법인순수익 완전 제외
            // 본인 배정 건의 용차 정산액(cost_settlement.partner_vehicle_cost, settled, settled_at)만 허용
            LogisticsQuote.find({
                'dispatch.assigned_partner_id': session.user.id,
            })
                .select(
                    'quote_number organization name phone status origin_region dest_region total_pieces desired_schedule_date artworks.title artworks.quantity artworks.sizeTier artworks.photos dispatch.confirmed_date dispatch.return_date dispatch.origin_detail_address dispatch.dest_detail_address dispatch.vehicle_info dispatch.handler_team dispatch.dispatch_memo site_photos cost_settlement.partner_vehicle_cost cost_settlement.settled cost_settlement.settled_at'
                )
                .sort({ 'dispatch.confirmed_date': 1, createdAt: -1 })
                .limit(50)
                .lean<AssignedQuoteRow[]>(),
        ]);

        profile = userDoc;
        serializedQuotes = (quoteDocs || []).map((q) => ({
            _id: q._id.toString(),
            quote_number: q.quote_number,
            organization: q.organization,
            name: q.name,
            phone: q.phone,
            status: q.status,
            origin_region: q.origin_region,
            dest_region: q.dest_region,
            total_pieces: Number(q.total_pieces) || 0,
            desired_schedule_date: q.desired_schedule_date || undefined,
            artworks: Array.isArray(q.artworks)
                ? q.artworks.map((a) => ({
                      title: a.title || '작품',
                      quantity: Number(a.quantity) || 1,
                      sizeTier: a.sizeTier || undefined,
                      photos: Array.isArray(a.photos) ? a.photos.filter(Boolean) : [],
                  }))
                : [],
            dispatch: {
                confirmed_date: q.dispatch?.confirmed_date || undefined,
                return_date: q.dispatch?.return_date || undefined,
                origin_detail_address: q.dispatch?.origin_detail_address || undefined,
                dest_detail_address: q.dispatch?.dest_detail_address || undefined,
                vehicle_info: q.dispatch?.vehicle_info || undefined,
                handler_team: q.dispatch?.handler_team || undefined,
                dispatch_memo: q.dispatch?.dispatch_memo || undefined,
            },
            site_photos: Array.isArray(q.site_photos)
                ? q.site_photos
                      .filter((p): p is NonNullable<typeof p> & { url: string } => Boolean(p?.url))
                      .map((p) => ({
                          url: p.url,
                          category: p.category || 'site_survey',
                          caption: p.caption || undefined,
                          uploadedBy: p.uploadedBy || undefined,
                          uploadedAt:
                              p.uploadedAt instanceof Date
                                  ? p.uploadedAt.toISOString()
                                  : new Date().toISOString(),
                      }))
                : [],
            partner_settlement: {
                partner_vehicle_cost: Number(q.cost_settlement?.partner_vehicle_cost) || 0,
                settled: Boolean(q.cost_settlement?.settled),
                settled_at:
                    q.cost_settlement?.settled_at instanceof Date
                        ? q.cost_settlement.settled_at.toISOString()
                        : undefined,
            },
        }));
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

                {/* 대화형 배차 · 상태 변경 · 현장 사진 · 본인 용차 정산 포털 */}
                <LogisticsPartnerPortalClient initialQuotes={serializedQuotes} />
            </div>
        </main>
    );
}
