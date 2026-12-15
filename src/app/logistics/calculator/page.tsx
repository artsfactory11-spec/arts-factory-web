import { Suspense } from 'react';
import { Metadata } from 'next';
import Link from 'next/link';
import { ArrowLeft, MessageSquareText } from 'lucide-react';
import LogisticsCalculator from '@/components/logistics/LogisticsCalculator';
import { fetchLogisticsPageConfig } from '@/lib/queries';

export const revalidate = 60;

export const metadata: Metadata = {
    title: '실시간 아트물류 자동 견적 계산기',
    description:
        '작품 규격, 액자 재질(유리·아크릴·무유리·프레임만), 운송 단독(2인) 및 전시장 설치 DP(3인 1조) 옵션을 선택해 실시간 예상 견적과 항목별 예상 견적서를 즉시 산출해 보세요.',
    alternates: {
        canonical: '/logistics/calculator',
    },
};

export default async function LogisticsCalculatorPage() {
    const { config: pricingConfig, consultPhone } = await fetchLogisticsPageConfig();

    return (
        <main className="min-h-screen bg-[#F4F1EE] text-[#121212] selection:bg-[#C5A059] selection:text-white">
            {/* Top Utility Bar */}
            <div className="bg-[#121212] text-white border-b border-white/10">
                <div className="max-w-7xl mx-auto px-6 lg:px-12 py-4 flex flex-wrap items-center justify-between gap-3">
                    <Link
                        href="/logistics"
                        className="inline-flex items-center gap-2 text-xs sm:text-sm font-bold text-gray-200 hover:text-[#C5A059] transition-colors"
                    >
                        <ArrowLeft className="w-4 h-4" />
                        아트물류 안내 · 간편 상담으로 돌아가기
                    </Link>
                    <Link
                        href="/logistics#quick-consult"
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#C5A059] text-[#121212] hover:bg-[#b58e44] text-xs font-black transition-colors"
                    >
                        <MessageSquareText className="w-3.5 h-3.5" />
                        입력이 번거로우신가요? 30초 간편 상담 요청
                    </Link>
                </div>
            </div>

            <Suspense
                fallback={
                    <div className="py-24 text-center text-sm font-medium text-gray-600">
                        실시간 자동 견적 계산기를 불러오는 중...
                    </div>
                }
            >
                <LogisticsCalculator pricingConfig={pricingConfig} consultPhone={consultPhone} />
            </Suspense>
        </main>
    );
}
