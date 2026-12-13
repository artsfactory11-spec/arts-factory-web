import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '비회원 주문 조회',
    description: '주문번호와 연락처로 아트팩토리 주문 및 배송 현황을 조회할 수 있습니다.',
    robots: { index: false, follow: false },
};

export default function OrderTrackLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
