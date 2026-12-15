import { Metadata } from 'next';
import LogisticsHero from '@/components/logistics/LogisticsHero';
import QuickConsultSection from '@/components/logistics/QuickConsultSection';
import ServiceLineup from '@/components/logistics/ServiceLineup';
import TrustBadges from '@/components/logistics/TrustBadges';
import LogisticsSOP from '@/components/logistics/LogisticsSOP';
import LogisticsFAQ from '@/components/logistics/LogisticsFAQ';
import { fetchLogisticsPageConfig } from '@/lib/queries';
import { safeJsonLd } from '@/lib/jsonld';

export const revalidate = 60;

const LOGISTICS_FAQ_SCHEMA = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: [
        {
            '@type': 'Question',
            name: '단순 운송(베이직)과 전시장 설치(DP) 옵션은 어떻게 다른가요?',
            acceptedAnswer: {
                '@type': 'Answer',
                text: '베이직 아트 운송은 미술품 전용 탑차와 핸들러 2인이 지정 장소까지 안전하게 하차·인계해 드리는 운송 단독 상품입니다. 전시장 벽면 설치(DP)까지 포함하시는 경우, 작품 고정 2인 + 수평·큐레이션 조율 1인으로 구성된 3인 1조가 투입되어 레이저 레벨 시공까지 완료합니다.',
            },
        },
        {
            '@type': 'Question',
            name: '작품 1점 소량이나 작가협회·미술연합회 단체전도 지방 합적(혼적) 셔틀 이용이 가능한가요?',
            acceptedAnswer: {
                '@type': 'Answer',
                text: '네, 광주·호남 거점을 중심으로 수도권·영남·충청권을 잇는 지방 정기 혼적 셔틀을 운영하고 있습니다. 개인 작가님의 작품 1점 소량 발송부터 협회 단체전·미대 졸업전시회·아트페어 참가까지 단독 배차 대비 운임을 절감하며 이용하실 수 있습니다.',
            },
        },
        {
            '@type': 'Question',
            name: '국공립 미술관이나 지자체·경찰서·법원 등 관공서 비교견적서 발급이 가능한가요?',
            acceptedAnswer: {
                '@type': 'Answer',
                text: '네, 가능합니다. 공공기관 예산 집행에 필요한 제출용 비교견적서, 사업자등록증, 법인 통장사본, 적하특약보험 증권, 차량·인원 사전등록 서류와 전자세금계산서를 원스톱으로 발급해 드립니다.',
            },
        },
        {
            '@type': 'Question',
            name: '차량 보험과 대형(2.5톤 이상) 무진동 차량 배차는 어떻게 운영되나요?',
            acceptedAnswer: {
                '@type': 'Answer',
                text: '1톤 미술품 전용 탑차는 대인 무제한·대물 최대 5억 원 업무용 종합보험 및 적재물 배상책임보험으로 안전하게 운영합니다. 대형 작품·다량 물량 또는 무진동 특수차량이 필요한 프로젝트는 권역별 검증된 무진동 전문 협력 차량을 연계 배차해 드립니다.',
            },
        },
        {
            '@type': 'Question',
            name: '작품 규격이나 액자 재질(유리·아크릴·무유리 등)을 정확히 몰라도 상담 가능한가요?',
            acceptedAnswer: {
                '@type': 'Answer',
                text: '물론입니다. 간편 상담 요청에 연락처, 대략적인 작품 수량, 일정과 휴대폰으로 촬영한 작품·출입구 사진만 첨부해 주시면 담당 실무자가 유선 확인 또는 현장 실사 후 상세 견적서를 보내드립니다.',
            },
        },
    ],
};

export const metadata: Metadata = {
    title: '미술품 전문 물류 & 설치 (Art Logistics)',
    description:
        '작품의 가치까지 안전하게 이동합니다. 미술품 전용 탑차(안전 결박·완충 설비), 권역별 무진동 협력 용차 연계, 운송 단독·전시장 설치(DP 3인 1조) 분리 운영 및 간편 상담·자동 견적 제공.',
    alternates: {
        canonical: '/logistics',
    },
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
            <script
                type="application/ld+json"
                dangerouslySetInnerHTML={{ __html: safeJsonLd(LOGISTICS_FAQ_SCHEMA) }}
            />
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
