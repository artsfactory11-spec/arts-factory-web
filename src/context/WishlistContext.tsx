'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { getMyWishlistIds, mergeGuestWishlist, toggleWishlist } from '@/app/actions/wishlist';
import {
    clearGuestWishlist,
    getGuestWishlistIds,
    toggleGuestWishlistId,
    useGuestWishlistIds,
} from '@/lib/guest-wishlist';

interface WishlistContextValue {
    isAuthenticated: boolean;
    ready: boolean;
    count: number;
    isWished: (artworkId: string, fallback?: boolean) => boolean;
    toggle: (artworkId: string) => Promise<{ success: boolean; isWished: boolean; error?: string }>;
    refresh: () => Promise<void>;
}

const WishlistContext = createContext<WishlistContextValue | null>(null);

export function WishlistProvider({ children }: { children: React.ReactNode }) {
    const { data: session, status } = useSession();
    const router = useRouter();
    const guestIds = useGuestWishlistIds();
    const [memberIds, setMemberIds] = useState<Set<string>>(new Set());
    const [memberReady, setMemberReady] = useState(false);
    const syncedUserIdRef = useRef<string | null>(null);

    const refresh = useCallback(async () => {
        if (status !== 'authenticated' || !session?.user?.id) {
            setMemberIds(new Set());
            setMemberReady(false);
            return;
        }
        const res = await getMyWishlistIds();
        if (res.success) {
            setMemberIds(new Set(res.ids));
            setMemberReady(true);
        }
    }, [status, session?.user?.id]);

    useEffect(() => {
        if (status === 'unauthenticated') {
            syncedUserIdRef.current = null;
            return;
        }
        if (status !== 'authenticated' || !session?.user?.id) return;
        if (syncedUserIdRef.current === session.user.id) return;

        syncedUserIdRef.current = session.user.id;
        let cancelled = false;

        (async () => {
            try {
                const pendingGuestIds = getGuestWishlistIds();
                if (pendingGuestIds.length > 0) {
                    const mergeRes = await mergeGuestWishlist(pendingGuestIds);
                    if (mergeRes.success) {
                        clearGuestWishlist();
                        if ((mergeRes.merged ?? 0) > 0) {
                            router.refresh();
                        }
                    }
                }
                const idsRes = await getMyWishlistIds();
                if (!cancelled && idsRes.success) {
                    setMemberIds(new Set(idsRes.ids));
                    setMemberReady(true);
                }
            } catch {
                // ignore network error
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [status, session?.user?.id, router]);

    const isAuthenticated = status === 'authenticated' && Boolean(session?.user?.id);

    const isWished = useCallback(
        (artworkId: string, fallback?: boolean) => {
            if (!isAuthenticated) {
                return guestIds.includes(artworkId);
            }
            if (!memberReady && typeof fallback === 'boolean') {
                return fallback;
            }
            return memberIds.has(artworkId);
        },
        [isAuthenticated, guestIds, memberReady, memberIds]
    );

    const toggle = useCallback(
        async (artworkId: string) => {
            if (!isAuthenticated) {
                const added = toggleGuestWishlistId(artworkId);
                return { success: true, isWished: added };
            }

            const prevHad = memberIds.has(artworkId);
            setMemberIds((prev) => {
                const next = new Set(prev);
                if (prevHad) next.delete(artworkId);
                else next.add(artworkId);
                return next;
            });
            setMemberReady(true);

            const res = await toggleWishlist(artworkId);
            if (!res.success) {
                setMemberIds((prev) => {
                    const next = new Set(prev);
                    if (prevHad) next.add(artworkId);
                    else next.delete(artworkId);
                    return next;
                });
                return { success: false, isWished: prevHad, error: res.error || '처리 실패' };
            }

            const authoritative = Boolean(res.isWished);
            setMemberIds((prev) => {
                const next = new Set(prev);
                if (authoritative) next.add(artworkId);
                else next.delete(artworkId);
                return next;
            });
            return { success: true, isWished: authoritative };
        },
        [isAuthenticated, memberIds]
    );

    const count = isAuthenticated ? memberIds.size : guestIds.length;

    const value = useMemo<WishlistContextValue>(
        () => ({
            isAuthenticated,
            ready: isAuthenticated ? memberReady : true,
            count,
            isWished,
            toggle,
            refresh,
        }),
        [isAuthenticated, memberReady, count, isWished, toggle, refresh]
    );

    return <WishlistContext.Provider value={value}>{children}</WishlistContext.Provider>;
}

export function useWishlist() {
    const ctx = useContext(WishlistContext);
    if (!ctx) {
        throw new Error('useWishlist must be used inside WishlistProvider');
    }
    return ctx;
}
