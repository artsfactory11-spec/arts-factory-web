'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';

function getSavedGalleryUrl() {
    try {
        const saved = sessionStorage.getItem('artsfactory_last_gallery_url');
        if (saved && saved.startsWith('/gallery')) return saved;
    } catch {
        // ignore
    }
    return '/gallery';
}

export default function BackToGalleryButton() {
    const href = useSyncExternalStore(
        () => () => {},
        getSavedGalleryUrl,
        () => '/gallery'
    );

    return (
        <Link
            href={href}
            className="inline-flex items-center gap-1.5 text-gray-700 hover:text-black transition-all font-bold text-xs sm:text-sm group py-1.5"
        >
            <ChevronLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
            <span>갤러리 목록으로</span>
        </Link>
    );
}
