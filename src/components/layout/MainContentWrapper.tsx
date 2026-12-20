'use client';

import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import React from 'react';

export default function MainContentWrapper({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const { data: session } = useSession();

    const isPartnerDashboard =
        pathname === '/partner' &&
        (session?.user?.role === 'admin' ||
            (session?.user?.role === 'partner' && session?.user?.status === 'approved'));
    const isDashboardRoute =
        (pathname?.startsWith('/admin') && pathname !== '/admin/login') ||
        isPartnerDashboard;

    return <div id="main-content" className={isDashboardRoute ? '' : 'pt-20 print:pt-0'}>{children}</div>;
}
