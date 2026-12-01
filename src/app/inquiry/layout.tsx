import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '문의 및 큐레이션 상담',
    description: '작품 구매, 기업·개인 그림 렌탈, 전시 기획 및 아트 물류 협업 문의를 남겨주시면 전담 큐레이터가 24시간 내 회신드립니다.',
};

export default function InquiryLayout({ children }: { children: React.ReactNode }) {
    return children;
}
