'use client';

import { useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { clearGuestWishlist, getGuestWishlistIds } from '@/lib/guest-wishlist';
import { mergeGuestWishlist } from '@/app/actions/wishlist';

export default function WishlistSync() {
    const { data: session, status } = useSession();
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
                }
            })
            .catch(() => {
                // ignore network error; retry next session
            });
    }, [status, session?.user?.id]);

    return null;
}
