import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: '파트너 로그인',
    robots: { index: false, follow: false },
};

export default function PartnerLoginLayout({ children }: { children: React.ReactNode }) {
    return children;
}
