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

const EMPTY_SET = new Set<string>();

export function WishlistProvider({ children }: { children: React.ReactNode }) {
    const { data: session, status } = useSession();
    const router = useRouter();
    const guestIds = useGuestWishlistIds();
    const [memberState, setMemberState] = useState<{ userId: string | null; ids: Set<string> }>({
        userId: null,
        ids: EMPTY_SET,
    });
    const syncedUserIdRef = useRef<string | null>(null);

    const currentUserId = status === 'authenticated' && session?.user?.id ? session.user.id : null;
    const isAuthenticated = Boolean(currentUserId);
    const memberReady = isAuthenticated && memberState.userId === currentUserId;
    const memberIds = memberReady ? memberState.ids : EMPTY_SET;

    const refresh = useCallback(async () => {
        if (!currentUserId) {
            setMemberState({ userId: null, ids: EMPTY_SET });
            return;
        }
        const res = await getMyWishlistIds();
        if (res.success) {
            setMemberState({ userId: currentUserId, ids: new Set(res.ids) });
        }
    }, [currentUserId]);

    useEffect(() => {
        if (status === 'unauthenticated') {
            syncedUserIdRef.current = null;
            return;
        }
        if (!currentUserId) return;
        if (syncedUserIdRef.current === currentUserId) return;

        syncedUserIdRef.current = currentUserId;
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
                    setMemberState({ userId: currentUserId, ids: new Set(idsRes.ids) });
                }
            } catch {
                // ignore network error
            }
        })();

        return () => {
            cancelled = true;
        };
    }, [status, currentUserId, router]);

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
            if (!currentUserId) {
                const added = toggleGuestWishlistId(artworkId);
                return { success: true, isWished: added };
            }

            const prevHad = memberIds.has(artworkId);
            setMemberState((prev) => {
                const base = prev.userId === currentUserId ? prev.ids : EMPTY_SET;
                const next = new Set(base);
                if (prevHad) next.delete(artworkId);
                else next.add(artworkId);
                return { userId: currentUserId, ids: next };
            });

            const res = await toggleWishlist(artworkId);
            if (!res.success) {
                setMemberState((prev) => {
                    const base = prev.userId === currentUserId ? prev.ids : EMPTY_SET;
                    const next = new Set(base);
                    if (prevHad) next.add(artworkId);
                    else next.delete(artworkId);
                    return { userId: currentUserId, ids: next };
                });
                return { success: false, isWished: prevHad, error: res.error || '처리 실패' };
            }

            const authoritative = Boolean(res.isWished);
            setMemberState((prev) => {
                const base = prev.userId === currentUserId ? prev.ids : EMPTY_SET;
                const next = new Set(base);
                if (authoritative) next.add(artworkId);
                else next.delete(artworkId);
                return { userId: currentUserId, ids: next };
            });
            return { success: true, isWished: authoritative };
        },
        [currentUserId, memberIds]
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
