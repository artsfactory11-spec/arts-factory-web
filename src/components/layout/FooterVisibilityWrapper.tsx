'use client';

import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import React from 'react';

export default function FooterVisibilityWrapper({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const { data: session } = useSession();

    const isPartnerDashboard =
        pathname === '/partner' &&
        (session?.user?.role === 'admin' ||
            (session?.user?.role === 'partner' && session?.user?.status === 'approved'));
    const isDashboardRoute =
        (pathname?.startsWith('/admin') && pathname !== '/admin/login') ||
        isPartnerDashboard;

    if (isDashboardRoute) return null;
    const hasMobileFixedBar = pathname === '/logistics/calculator' || pathname === '/cart';
    if (hasMobileFixedBar) {
        return <div className="pb-24 lg:pb-0 bg-charcoal">{children}</div>;
    }
    return <>{children}</>;
}
