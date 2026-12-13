import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '아트물류 견적 진행 조회',
    description: '견적번호와 신청자 연락처로 아트물류 상담·견적·배차 진행 상황을 조회할 수 있습니다.',
    robots: { index: false, follow: false },
};

export default function LogisticsTrackLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
