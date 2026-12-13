import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '작가 입점 신청',
    robots: { index: false, follow: false },
};

export default function PartnerJoinLayout({ children }: { children: React.ReactNode }) {
    return children;
}
