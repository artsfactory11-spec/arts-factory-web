import { Metadata } from 'next';
import LogisticsHero from '@/components/logistics/LogisticsHero';
import QuickConsultSection from '@/components/logistics/QuickConsultSection';
import ServiceLineup from '@/components/logistics/ServiceLineup';
import TrustBadges from '@/components/logistics/TrustBadges';
import LogisticsSOP from '@/components/logistics/LogisticsSOP';
import LogisticsFAQ from '@/components/logistics/LogisticsFAQ';
import { fetchLogisticsPageConfig } from '@/lib/queries';

export const revalidate = 60;

export const metadata: Metadata = {
    title: '미술품 전문 물류 & 설치 (Art Logistics) | Arts Factory',
    description:
        '작품의 가치까지 안전하게 이동합니다. 미술품 전용 탑차(안전 결박·완충 설비), 권역별 무진동 협력 용차 연계, 운송 단독·전시장 설치(DP 3인 1조) 분리 운영 및 간편 상담·자동 견적 제공.',
    openGraph: {
        title: 'Arts Factory Fine Art Logistics & Installation',
        description:
            '작가협회·공공기관·갤러리·아트페어를 위한 미술품 전용 탑차 운송 및 3인 1조 전시장 설치(DP) 솔루션',
        type: 'website',
    },
};

export default async function LogisticsPage() {
    const { config: pricingConfig, consultPhone } = await fetchLogisticsPageConfig();

    return (
        <main className="min-h-screen bg-[#F4F1EE] text-[#121212] selection:bg-[#C5A059] selection:text-white">
            {/* 1. 상담 우선(Consultation-First) 히어로 & 2대 대형 선택 버튼 */}
            <LogisticsHero />

            {/* 2. ① 30초 간편 상담 요청 (#quick-consult) */}
            <QuickConsultSection consultPhone={consultPhone} />

            {/* 3. 4대 아트물류 서비스 상품 라인업 & 자동 견적 연결 */}
            <ServiceLineup pricingConfig={pricingConfig} />

            {/* 4. 현실화된 4대 핵심 신뢰 기준 */}
            <TrustBadges />

            {/* 5. 운송 표준 프로세스 (SOP 5단계) */}
            <LogisticsSOP />

            {/* 6. 자주 묻는 질문 (FAQ) */}
            <LogisticsFAQ consultPhone={consultPhone} />
        </main>
    );
}
