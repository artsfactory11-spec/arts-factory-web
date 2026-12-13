import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '작품 비교하기',
    robots: { index: false, follow: false },
};

export default function CompareLayout({ children }: { children: React.ReactNode }) {
    return children;
}
