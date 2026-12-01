'use client';

import { usePathname } from 'next/navigation';
import React from 'react';

export default function MainContentWrapper({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const isDashboardRoute =
        (pathname?.startsWith('/admin') && pathname !== '/admin/login') ||
        pathname === '/partner';

    return <div className={isDashboardRoute ? '' : 'pt-20'}>{children}</div>;
}
