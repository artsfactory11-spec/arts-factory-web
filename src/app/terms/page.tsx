import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '이용약관',
    description: '(주)아츠팩토리(예술공장) 미술품 구매·렌탈 및 아트물류 서비스 이용약관입니다.',
    alternates: {
        canonical: '/terms',
    },
};

export default function TermsPage() {
    return (
        <main className="min-h-screen bg-white pt-8 sm:pt-12 pb-24 px-6 lg:px-12">
            <div className="max-w-4xl mx-auto">
                <header className="mb-14 border-b border-gray-200 pb-10 text-center space-y-3">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase block">약관 안내</span>
                    <h1 className="text-3xl sm:text-5xl font-serif font-light tracking-tight text-charcoal">서비스 이용약관</h1>
                    <p className="text-sm text-gray-600">
                        (주)아츠팩토리(예술공장) 미술품 구매 · 렌탈 · 아트물류 통합 이용약관 · 시행일: 2026년 12월 15일
                    </p>
                </header>

                <div className="space-y-10 text-sm sm:text-base text-gray-700 leading-relaxed">
                    <p className="p-5 rounded-2xl bg-surface text-charcoal">
                        본 약관은 회원 및 고객(이하 &ldquo;회원&rdquo;)이 (주)아츠팩토리(예술공장, 이하 &ldquo;회사&rdquo;)가 운영하는 웹사이트를 통해 제공하는 미술품 구매, 미술품 렌탈 및 아트물류(운송·설치) 서비스를 이용함에 있어 회사와 회원 간의 권리, 의무 및 책임 사항을 규정함을 목적으로 합니다.
                    </p>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">제1조 (렌탈 계약의 성립 및 최소 약정기간)</h2>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>회사가 회원에게 미술품을 인도(설치 완료)한 날로부터 렌탈 기간이 개시됩니다.</li>
                            <li>미술품 렌탈의 최소 약정기간은 3개월(90일)이며, 약정 기간 선택(3개월/6개월/12개월)에 따라 교체 및 반납 주기를 협의할 수 있습니다.</li>
                        </ol>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">제2조 (대금 및 렌탈료 지급)</h2>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>회원은 사이트에서 구매 또는 렌탈을 신청한 뒤 안내된 공식 계좌 이체 등 회사가 정한 수단으로 대금(렌탈의 경우 첫 달 선납금)을 지급합니다.</li>
                            <li>렌탈 개시 후 발생하는 월 렌탈료는 매 30일 단위로 발생하며, 세금계산서 또는 현금영수증 발급을 지원합니다.</li>
                            <li>모든 표기 작품 가격에는 부가가치세(VAT)가 포함되어 있으며, 운송비 및 현장 설치비는 작품 규격과 거리에 따라 별도 협의됩니다.</li>
                        </ol>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">제3조 (교환, 청약철회 및 환불)</h2>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>구매 또는 렌탈한 미술품의 교환·환불은 인도일 기준 7일 이내 가능합니다. 단, 원작의 특성상 회원의 귀책으로 훼손되지 않고 재판매가 가능한 상태여야 합니다.</li>
                            <li>미술품의 하자가 아닌 단순 변심에 의한 교환·환불 시 왕복 운송비 및 실출장비(설치 완료 시 설치비 포함)는 회원이 부담합니다.</li>
                            <li>그 밖의 청약철회 및 환불에 관한 사항은 「전자상거래 등에서의 소비자보호에 관한 법률」 제17조를 따릅니다.</li>
                        </ol>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">제4조 (소유권 및 렌탈 중 구매 전환 혜택)</h2>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>렌탈 기간 중 미술품의 소유권은 회사(또는 원작자)에 있으며, 회원은 계약에 따른 점유·이용 권리를 가집니다.</li>
                            <li>회원이 렌탈 계약 의무를 정상 이행하면서 계약 기간 내 해당 작품의 구매 전환을 요청하는 경우, 매매계약 체결 시 기납부한 렌탈료에 대해 아래 기준의 할인(환불) 혜택을 적용합니다.
                                <ul className="list-disc pl-5 mt-1.5 space-y-1 text-gray-600">
                                    <li><strong>1개월차(30일 이내) 구매 전환:</strong> 첫 달 렌탈료 <strong>100% 전액</strong> 매매가 할인</li>
                                    <li><strong>2~3개월차 구매 전환:</strong> 2~3개월차 납부 렌탈료의 <strong>50%</strong> 추가 할인</li>
                                    <li>3개월(90일) 초과 이후 구매 전환 시에는 회사와 별도 협의된 할인율을 적용합니다.</li>
                                </ul>
                            </li>
                        </ol>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">제5조 (미술품 관리 및 저작권 보호)</h2>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>회원은 작품 보존을 위해 직사광선과 극심한 온·습도 변화를 피하고(권장 온도 18~25°C, 습도 45~55%), 타 장소로 이동 시 사전에 회사와 협의해야 합니다.</li>
                            <li>회원의 사전 서면 허가 없는 2차 저작물 제작·복제 등 저작권 침해 행위는 금지되며, 이로 인한 손해 발생 시 전액 배상 책임을 부담합니다.</li>
                        </ol>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">제6조 (교체, 반납 및 중도해지)</h2>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>렌탈 약정 만료 시 교체·연장·반납 일정은 예정일 전후 3일 이내에서 상호 협의하여 조정합니다.</li>
                            <li>인도일로부터 7일 경과 후 약정 기간 중 중도해지 시 잔여 약정기간 렌탈료의 50% 및 회수 출장비가 위약금으로 발생하며, 당월 렌탈료는 반환되지 않습니다.</li>
                        </ol>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">제7조 (아트물류 운송 · 설치 서비스 특칙)</h2>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>웹사이트의 온라인 자동 견적 계산기 금액은 참고용 예상 금액이며, 최종 계약 금액은 담당자 검토 및 현장 실사를 거친 확정 견적서와 전자계약 서명을 통해 확정됩니다.</li>
                            <li>유리 액자, 대형·입체 조각, 계단 작업 등 현장 조건이 사전 고지와 상이한 경우 작업 전 고객 협의를 거쳐 비용이 조정될 수 있습니다.</li>
                            <li>적하보험 가입을 선택한 경우 보험 약관 한도 내에서 운송 중 사고를 보상합니다.</li>
                        </ol>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">제8조 (손해배상 책임)</h2>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>렌탈 설치 후 회원의 귀책으로 작품(액자 포함)이 파손된 경우 복구 가능 시 복구비의 50%, 복구 불가 또는 도난·분실 시 판매가액의 100%를 배상합니다.</li>
                            <li>파손 여부 및 복구 가능성은 사진 대조와 원작자(또는 전문 복원가)의 판단을 기준으로 합니다.</li>
                        </ol>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">제9조 (불가항력 및 관할법원)</h2>
                        <ol className="list-decimal pl-5 space-y-2">
                            <li>천재지변, 전쟁, 법령 개폐 등 회사의 귀책사유가 아닌 불가항력으로 인한 이행 지연·불능에 대하여 회사는 책임을 부담하지 않습니다.</li>
                            <li>본 약관과 관련된 분쟁은 대한민국 법률에 따르며, 「민사소송법」상 관할법원(소비자 주소지 관할 법원 포함)을 관할법원으로 합니다.</li>
                        </ol>
                    </section>
                </div>
            </div>
        </main>
    );
}
