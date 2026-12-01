'use client';

import { usePathname } from 'next/navigation';
import React from 'react';

export default function FooterVisibilityWrapper({ children }: { children: React.ReactNode }) {
    const pathname = usePathname();
    const isDashboardRoute =
        (pathname?.startsWith('/admin') && pathname !== '/admin/login') ||
        pathname === '/partner';

    if (isDashboardRoute) return null;
    return <>{children}</>;
}
