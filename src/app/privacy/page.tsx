import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '개인정보처리방침',
    description: '(주)아츠팩토리(예술공장)의 개인정보처리방침 안내입니다.',
    alternates: {
        canonical: '/privacy',
    },
};

export default function PrivacyPage() {
    return (
        <main className="min-h-screen bg-white pt-8 sm:pt-12 pb-24 px-6 lg:px-12">
            <div className="max-w-4xl mx-auto">
                <header className="mb-14 border-b border-gray-200 pb-10 text-center space-y-3">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase block">개인정보 보호</span>
                    <h1 className="text-3xl sm:text-5xl font-serif font-light tracking-tight text-charcoal">개인정보처리방침</h1>
                    <p className="text-sm text-gray-600">
                        (주)아츠팩토리(예술공장) · 시행일: 2026년 12월 15일
                    </p>
                </header>

                <div className="space-y-10 text-sm sm:text-base text-gray-700 leading-relaxed">
                    <p className="p-5 rounded-2xl bg-surface text-charcoal">
                        (주)아츠팩토리(예술공장, 이하 &ldquo;회사&rdquo;)는 「개인정보 보호법」 등 관계 법령을 준수하여 이용자의 개인정보를 안전하게 보호하고 있으며, 본 방침을 통해 수집하는 개인정보의 항목, 이용 목적, 보유 기간 및 보호 조치를 투명하게 안내합니다.
                    </p>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">1. 수집하는 개인정보 항목 및 수집 방법</h2>
                        <ul className="list-disc pl-5 space-y-2">
                            <li><strong>회원가입:</strong> 이름, 이메일(로그인 ID), 암호화된 비밀번호, 휴대전화번호(선택)</li>
                            <li><strong>파트너(작가) 입점 신청 및 프로필·정산 관리:</strong> 활동명, 전문 분야, 활동 지역, 작가 소개, 프로필·서명 이미지, 포트폴리오/SNS 주소(선택), 정산 입금 계좌정보(은행명·계좌번호·예금주), 세무 구분 및 사업자등록번호(선택)</li>
                            <li><strong>작품 구매 · 렌탈 주문 (회원·비회원):</strong> 수령인 성명, 연락처, 배송지 주소(우편번호 포함), 입금자명, 비회원 주문 확인용 이메일(선택)</li>
                            <li><strong>1:1 상담 및 아트물류 견적·전자계약:</strong> 담당자명, 소속(기업·기관명), 연락처, 이메일, 출발지·도착지 정보, 고객이 첨부한 작품·현장 사진, 전자계약 자필 서명 이미지</li>
                            <li><strong>서비스 이용 과정 자동 수집:</strong> 접속 IP, 쿠키, 서비스 이용 기록, 접속 로그</li>
                        </ul>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">2. 개인정보의 수집 및 이용 목적</h2>
                        <ul className="list-disc pl-5 space-y-2">
                            <li>작품 구매·렌탈 계약 이행, 대금 정산, 세금계산서 발급 및 배송·설치 진행</li>
                            <li>아트물류 견적 산출, 배차·현장 실사, 전자계약 체결 및 사후 컨디션 관리</li>
                            <li>회원 식별, 부정 이용 방지, 상담·민원 처리 및 주요 공지사항 전달</li>
                        </ul>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">3. 개인정보의 보유 및 이용 기간</h2>
                        <p>
                            원칙적으로 수집·이용 목적이 달성되면 지체 없이 파기합니다. 단, 관계 법령에 따라 보존이 필요한 경우 아래 기간 동안 안전하게 보관합니다.
                        </p>
                        <ul className="list-disc pl-5 space-y-1.5 text-gray-600">
                            <li>계약 또는 청약철회 등에 관한 기록: <strong>5년</strong> (전자상거래법)</li>
                            <li>대금 결제 및 재화 등의 공급에 관한 기록: <strong>5년</strong> (전자상거래법)</li>
                            <li>소비자 불만 또는 분쟁 처리에 관한 기록: <strong>3년</strong> (전자상거래법)</li>
                            <li>웹사이트 접속 로그 기록: <strong>3개월</strong> (통신비밀보호법)</li>
                        </ul>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">4. 개인정보의 제3자 제공 및 처리 위탁</h2>
                        <p>
                            회사는 이용자의 사전 동의나 법령상 근거 없이 개인정보를 외부에 제공하지 않습니다. 원활한 서비스 이행을 위해 아래와 같이 일부 업무를 위탁 운영합니다.
                        </p>
                        <ul className="list-disc pl-5 space-y-1.5 text-gray-600">
                            <li><strong>작품 운송 및 현장 설치:</strong> 자사 전담 아트물류팀 및 권역별 제휴 미술품 전문 운송사</li>
                            <li><strong>인프라 및 데이터 보관:</strong> 웹 호스팅(Vercel Inc.), 데이터베이스(MongoDB Atlas), 자사 이미지 스토리지 및 CDN(Cloudflare Inc.)</li>
                        </ul>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">4의2. 개인정보의 국외 이전 (개인정보 보호법 제28조의8)</h2>
                        <p>
                            회사는 안정적인 글로벌 웹 서비스 및 클라우드 데이터베이스 운영을 위해 아래와 같이 개인정보 처리를 국외 클라우드 사업자에 위탁·보관합니다. 이용자는 개인정보 국외 이전을 거부할 수 있으나, 거부 시 회원가입·온라인 주문·물류 견적 접수 등 서비스 이용이 제한될 수 있습니다.
                        </p>
                        <ul className="list-disc pl-5 space-y-1.5 text-gray-600">
                            <li><strong>Vercel Inc. (미국 / 글로벌 엣지):</strong> 웹 애플리케이션 호스팅 및 전송 구간 암호화 처리 (서비스 이용 기간 중 일시 처리, 보안 프로토콜 HTTPS/TLS 전송)</li>
                            <li><strong>MongoDB, Inc. (Atlas 클라우드 / 미국 및 AWS 리전):</strong> 회원·주문·구독·문의·물류 견적 데이터 저장 및 백업 (회원 탈퇴 또는 관계 법령 보존 기간 만료 시까지)</li>
                            <li><strong>Cloudflare, Inc. (미국 / 글로벌 네트워크):</strong> 이미지 CDN 전송·캐싱 및 보안 방화벽(DDoS 방어) 처리 (전송·보안 로그 단기 보관 후 자동 삭제)</li>
                        </ul>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">5. 이용자의 권리와 행사 방법</h2>
                        <p>
                            이용자는 언제든지 마이페이지에서 본인의 개인정보를 조회·수정하거나 회원탈퇴를 통해 수집·이용 동의를 철회할 수 있으며, 개인정보보호책임자에게 전화·이메일로 열람·정정·삭제를 요청할 수 있습니다.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">6. 개인정보 파기 절차 및 방법</h2>
                        <p>
                            보유 기간이 경과하거나 처리 목적이 달성된 전자적 파일은 복구·재생할 수 없는 기술적 방법으로 영구 삭제하며, 출력물은 분쇄 또는 소각 처리합니다.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">7. 쿠키(Cookie)의 운용 및 거부</h2>
                        <p>
                            회사는 로그인 세션 유지 및 맞춤 서비스 제공을 위해 쿠키를 사용합니다. 이용자는 웹 브라우저 설정(Chrome·Safari·Edge 개인정보 메뉴)에서 쿠키 저장을 거부할 수 있으나, 이 경우 로그인 등 일부 기능 이용이 제한될 수 있습니다.
                        </p>
                    </section>

                    <section className="space-y-3">
                        <h2 className="text-lg sm:text-xl font-bold text-charcoal">8. 개인정보보호책임자 및 권익침해 구제 방법</h2>
                        <div className="p-5 rounded-2xl bg-gray-50 border border-gray-200 space-y-1.5 text-sm">
                            <p><strong>소속 / 책임자:</strong> (주)아츠팩토리 (예술공장) · 대표 이효주</p>
                            <p><strong>전화번호:</strong> <a href="tel:062-224-0801" className="underline hover:text-accent">062-224-0801</a></p>
                            <p><strong>이메일:</strong> <a href="mailto:artrental09@naver.com" className="underline hover:text-accent">artrental09@naver.com</a></p>
                        </div>
                        <p className="text-xs text-gray-500 pt-1">
                            기타 개인정보 침해 상담: 개인정보침해신고센터(국번 없이 118 / privacy.kisa.or.kr), 개인정보분쟁조정위원회(1833-6972), 경찰청 사이버수사국(182)
                        </p>
                    </section>
                </div>
            </div>
        </main>
    );
}
