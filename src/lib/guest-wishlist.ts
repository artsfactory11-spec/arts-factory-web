'use client';

import { useSyncExternalStore } from 'react';

const GUEST_WISHLIST_KEY = 'artsfactory_guest_wishlist_v1';
const EMPTY_IDS: string[] = [];

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedIds: string[] = EMPTY_IDS;

function emitChange() {
    listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
        if (e.key === GUEST_WISHLIST_KEY) emitChange();
    };
    if (typeof window !== 'undefined') {
        window.addEventListener('storage', onStorage);
    }
    return () => {
        listeners.delete(listener);
        if (typeof window !== 'undefined') {
            window.removeEventListener('storage', onStorage);
        }
    };
}

export function getGuestWishlistIds(): string[] {
    if (typeof window === 'undefined') return EMPTY_IDS;
    try {
        const raw = window.localStorage.getItem(GUEST_WISHLIST_KEY);
        if (raw === cachedRaw) return cachedIds;
        cachedRaw = raw;
        if (!raw) {
            cachedIds = EMPTY_IDS;
            return cachedIds;
        }
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            cachedIds = EMPTY_IDS;
            return cachedIds;
        }
        cachedIds = parsed.filter((id): id is string => typeof id === 'string' && id.length > 0);
        return cachedIds;
    } catch {
        return EMPTY_IDS;
    }
}

function getServerSnapshot(): string[] {
    return EMPTY_IDS;
}

function writeGuestWishlist(ids: string[]) {
    if (typeof window === 'undefined') return;
    try {
        const unique = Array.from(new Set(ids)).slice(0, 50);
        const raw = JSON.stringify(unique);
        window.localStorage.setItem(GUEST_WISHLIST_KEY, raw);
        cachedRaw = raw;
        cachedIds = unique;
        emitChange();
    } catch {
        // ignore quota errors
    }
}

export function toggleGuestWishlistId(artworkId: string): boolean {
    const current = getGuestWishlistIds();
    const exists = current.includes(artworkId);
    if (exists) {
        writeGuestWishlist(current.filter((id) => id !== artworkId));
        return false;
    }
    writeGuestWishlist([...current, artworkId]);
    return true;
}

export function removeGuestWishlistId(artworkId: string) {
    const current = getGuestWishlistIds();
    writeGuestWishlist(current.filter((id) => id !== artworkId));
}

export function clearGuestWishlist() {
    writeGuestWishlist([]);
}

export function useGuestWishlistIds(): string[] {
    return useSyncExternalStore(subscribe, getGuestWishlistIds, getServerSnapshot);
}
