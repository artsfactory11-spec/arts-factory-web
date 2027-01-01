export const dynamic = 'force-dynamic';

import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import PartnerDashboard from "@/components/partner/PartnerDashboard";
import { getServerSession } from "next-auth";
import { fetchPartnerDashboardStats } from "@/lib/queries";
import { authOptions } from "@/lib/auth";
import dbConnect from "@/lib/mongodb";
import User from "@/models/User";
import { isValidObjectId } from "@/lib/auth-guards";
import { Palette, Upload, TrendingUp, Truck, Clock, ArrowRight, LogIn } from "lucide-react";

export const metadata: Metadata = {
    title: "파트너(작가) 포털",
    description: "아트팩토리 파트너 작가 입점 안내 및 전용 대시보드입니다.",
    alternates: {
        canonical: "/partner",
    },
};

export default async function PartnerPage() {
    const session = await getServerSession(authOptions);

    const isApprovedPartner =
        session?.user?.role === 'admin' ||
        (session?.user?.role === 'partner' && session?.user?.status === 'approved');

    if (
        session?.user?.role === 'partner' &&
        session?.user?.status === 'approved' &&
        session?.user?.partnerType === 'logistics'
    ) {
        redirect('/partner/logistics');
    }

    if (isApprovedPartner && session?.user) {
        const stats = await fetchPartnerDashboardStats(session.user.id);
        return (
            <PartnerDashboard
                partnerName={session.user.name || '작가'}
                partnerId={session.user.id}
                stats={stats}
            />
        );
    }

    const isPending = session?.user?.status === 'pending';
    const isRejected = session?.user?.status === 'rejected';
    let rejectionReason = '';
    if (isRejected && session?.user?.id && isValidObjectId(session.user.id)) {
        const conn = await dbConnect();
        if (conn) {
            const u = await User.findById(session.user.id)
                .select('partner_rejection_reason')
                .lean<{ partner_rejection_reason?: string } | null>();
            rejectionReason = u?.partner_rejection_reason || '';
        }
    }

    return (
        <main className="min-h-screen bg-surface pt-8 sm:pt-12 pb-24 px-6 lg:px-12">
            <div className="max-w-5xl mx-auto space-y-12">
                {/* 헤더 */}
                <div className="text-center space-y-5">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase block">
                        파트너 작가 포털
                    </span>
                    <h1 className="text-4xl sm:text-6xl font-serif font-light text-charcoal tracking-tight">
                        아트팩토리 파트너 작가 안내
                    </h1>
                    <p className="text-gray-600 text-base sm:text-lg max-w-2xl mx-auto leading-relaxed">
                        작품 등록부터 기업·개인 렌탈, 원화 판매, 전용 탑차 운송 및 전시 설치(DP)까지<br className="hidden sm:block" />
                        작가님이 창작에 집중할 수 있도록 전담 큐레이터와 물류팀이 함께합니다.
                    </p>
                </div>

                {/* 심사 대기 배너 */}
                {isPending && (
                    <div className="bg-amber-50 border border-amber-200 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                        <div className="w-12 h-12 rounded-2xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
                            <Clock className="w-6 h-6" />
                        </div>
                        <div className="flex-1">
                            <h2 className="text-base sm:text-lg font-black text-amber-900">
                                {session?.user?.name}님의 파트너 입점 신청이 심사 중입니다.
                            </h2>
                            <p className="text-sm text-amber-800 mt-1">
                                관리자 승인 완료 시 이 페이지에서 바로 작품 등록 및 정산 관리 대시보드를 이용하실 수 있습니다.
                            </p>
                        </div>
                        <Link
                            href="/mypage"
                            className="px-5 py-2.5 rounded-full bg-amber-900 text-white text-xs font-bold shrink-0"
                        >
                            마이페이지 확인
                        </Link>
                    </div>
                )}

                {/* 반려 안내 배너 */}
                {isRejected && (
                    <div className="bg-red-50 border border-red-200 rounded-3xl p-6 sm:p-8 flex flex-col sm:flex-row items-center gap-4 text-center sm:text-left">
                        <div className="flex-1">
                            <h2 className="text-base sm:text-lg font-black text-red-900">
                                이전 파트너 입점 신청이 보완 요청(반려)되었습니다.
                            </h2>
                            <p className="text-sm text-red-800 mt-1">
                                {rejectionReason ? (
                                    <>
                                        <strong>보완 요청 사유:</strong> {rejectionReason}
                                    </>
                                ) : (
                                    '작가 소개, 포트폴리오 링크 및 대표 이미지를 보완하여 다시 입점 신청하실 수 있습니다.'
                                )}
                            </p>
                        </div>
                        <Link
                            href="/partner/join"
                            className="px-5 py-2.5 rounded-full bg-red-700 text-white text-xs font-bold shrink-0 hover:bg-red-800"
                        >
                            내용 보완 후 다시 신청
                        </Link>
                    </div>
                )}

                {/* 핵심 혜택 4종 */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                    {[
                        { icon: Upload, title: '간편 작품 등록', desc: '모바일·PC에서 원화 사진과 사양을 올리면 자동으로 최적화 전시됩니다.' },
                        { icon: Palette, title: '전용 포트폴리오', desc: '작가님만의 독립 프로필·전시 이력·QR 네임택을 무료 제공합니다.' },
                        { icon: TrendingUp, title: '투명한 렌탈·판매 정산', desc: '작품 판매 및 월 렌탈 수익 현황을 파트너 대시보드에서 실시간 확인합니다.' },
                        { icon: Truck, title: '전문 아트물류 지원', desc: '미술품 전용 탑차 운송 및 3인 1조 전시 설치(DP)를 연계해 드립니다.' },
                    ].map((b) => (
                        <div key={b.title} className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm space-y-3">
                            <div className="w-11 h-11 rounded-2xl bg-surface text-accent flex items-center justify-center">
                                <b.icon className="w-5 h-5" />
                            </div>
                            <h3 className="text-base font-black text-charcoal">{b.title}</h3>
                            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed">{b.desc}</p>
                        </div>
                    ))}
                </div>

                {/* 행동 CTA */}
                <div className="bg-white rounded-[36px] p-8 sm:p-12 border border-gray-100 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-6">
                    <div className="space-y-2 text-center sm:text-left">
                        <h2 className="text-xl sm:text-2xl font-serif text-charcoal">
                            {session?.user
                                ? `${session.user.name}님, 파트너 입점을 신청해 보세요`
                                : '이미 승인된 파트너 작가님이신가요?'}
                        </h2>
                        <p className="text-sm text-gray-600">
                            일반 회원 가입 후 간단한 작가 정보와 포트폴리오를 제출하시면 심사 후 파트너 권한이 부여됩니다.
                        </p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-3 shrink-0">
                        {!isPending && (
                            <>
                                <Link
                                    href="/partner/join"
                                    className="inline-flex items-center gap-2 px-7 py-3.5 bg-charcoal text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                                >
                                    <span>작가 입점 신청</span>
                                    <ArrowRight className="w-4 h-4" />
                                </Link>
                                <Link
                                    href="/partner/join?type=logistics"
                                    className="inline-flex items-center gap-2 px-7 py-3.5 bg-[#F4F1EE] text-charcoal border border-[#C5A059]/40 rounded-full text-sm font-bold hover:border-black transition-colors"
                                >
                                    <Truck className="w-4 h-4 text-[#9e7c38]" />
                                    <span>물류차량 파트너 신청</span>
                                </Link>
                            </>
                        )}
                        {!session?.user && (
                            <Link
                                href="/partner/login"
                                className="inline-flex items-center gap-2 px-7 py-3.5 bg-surface text-charcoal border border-gray-200 rounded-full text-sm font-bold hover:border-black transition-colors"
                            >
                                <LogIn className="w-4 h-4" />
                                <span>파트너 로그인</span>
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        </main>
    );
}
