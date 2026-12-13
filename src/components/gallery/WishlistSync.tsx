'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { clearGuestWishlist, getGuestWishlistIds } from '@/lib/guest-wishlist';
import { mergeGuestWishlist } from '@/app/actions/wishlist';

export default function WishlistSync() {
    const { data: session, status } = useSession();
    const router = useRouter();
    const syncedUserIdRef = useRef<string | null>(null);

    useEffect(() => {
        if (status !== 'authenticated' || !session?.user?.id) return;
        if (syncedUserIdRef.current === session.user.id) return;

        const guestIds = getGuestWishlistIds();
        if (guestIds.length === 0) {
            syncedUserIdRef.current = session.user.id;
            return;
        }

        syncedUserIdRef.current = session.user.id;
        mergeGuestWishlist(guestIds)
            .then((res) => {
                if (res.success) {
                    clearGuestWishlist();
                    if ((res.merged ?? 0) > 0) {
                        router.refresh();
                    }
                }
            })
            .catch(() => {
                // ignore network error; retry next session
            });
    }, [status, session?.user?.id, router]);

    return null;
}
