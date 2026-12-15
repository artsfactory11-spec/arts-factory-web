import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '1:1 · B2B 큐레이션 및 렌탈 문의',
    description: '기업·공공기관·개인 공간을 위한 원화 구매, 그림 렌탈 및 맞춤형 큐레이션 상담을 접수하세요.',
    alternates: {
        canonical: '/inquiry',
    },
};

export default function InquiryLayout({ children }: { children: React.ReactNode }) {
    return children;
}
