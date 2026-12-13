import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '장바구니',
    description: '담은 작품을 한 번에 구매·렌탈 신청할 수 있습니다.',
    robots: { index: false, follow: false },
};

export default function CartLayout({ children }: { children: React.ReactNode }) {
    return <>{children}</>;
}
