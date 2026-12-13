'use client';

import React, { createContext, useContext, useCallback, useSyncExternalStore } from 'react';

export interface CartItem {
    artworkId: string;
    title: string;
    artistName: string;
    imageUrl: string;
    price: number;
    rentalPrice: number;
    type: 'purchase' | 'rental';
    rentalMonths: 3 | 6 | 12;
}

const STORAGE_KEY = 'artsfactory_cart_v1';
const EMPTY_CART: CartItem[] = [];

const listeners = new Set<() => void>();
let cachedRaw: string | null = null;
let cachedParsed: CartItem[] = EMPTY_CART;

function emitChange() {
    listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
    listeners.add(listener);
    const onStorage = (e: StorageEvent) => {
        if (e.key === STORAGE_KEY) emitChange();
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

function getSnapshot(): CartItem[] {
    if (typeof window === 'undefined') return EMPTY_CART;
    try {
        const raw = window.localStorage.getItem(STORAGE_KEY);
        if (raw === cachedRaw) return cachedParsed;
        cachedRaw = raw;
        if (!raw) {
            cachedParsed = EMPTY_CART;
            return cachedParsed;
        }
        const parsed = JSON.parse(raw);
        if (!Array.isArray(parsed)) {
            cachedParsed = EMPTY_CART;
            return cachedParsed;
        }
        cachedParsed = parsed.filter(
            (x): x is CartItem => Boolean(x && typeof x.artworkId === 'string' && typeof x.title === 'string')
        );
        return cachedParsed;
    } catch {
        return EMPTY_CART;
    }
}

function getServerSnapshot(): CartItem[] {
    return EMPTY_CART;
}

function writeCart(next: CartItem[]) {
    if (typeof window === 'undefined') return;
    try {
        const raw = JSON.stringify(next);
        window.localStorage.setItem(STORAGE_KEY, raw);
        cachedRaw = raw;
        cachedParsed = next;
        emitChange();
    } catch {
        // ignore storage quota errors
    }
}

interface CartContextValue {
    items: CartItem[];
    addItem: (item: Omit<CartItem, 'rentalMonths'> & { rentalMonths?: 3 | 6 | 12 }) => boolean;
    removeItem: (artworkId: string) => void;
    updateItemType: (artworkId: string, type: 'purchase' | 'rental') => void;
    updateRentalMonths: (artworkId: string, months: 3 | 6 | 12) => void;
    clearCart: () => void;
    isInCart: (artworkId: string) => boolean;
}

const CartContext = createContext<CartContextValue | undefined>(undefined);

export function CartProvider({ children }: { children: React.ReactNode }) {
    const items = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

    const addItem = useCallback(
        (item: Omit<CartItem, 'rentalMonths'> & { rentalMonths?: 3 | 6 | 12 }) => {
            const current = getSnapshot();
            const existingIdx = current.findIndex((x) => x.artworkId === item.artworkId);
            const normalized: CartItem = {
                ...item,
                rentalMonths: item.rentalMonths === 6 || item.rentalMonths === 12 ? item.rentalMonths : 3,
            };
            if (existingIdx >= 0) {
                const next = [...current];
                next[existingIdx] = normalized;
                writeCart(next);
                return false; // updated existing
            }
            writeCart([...current, normalized]);
            return true; // newly added
        },
        []
    );

    const removeItem = useCallback((artworkId: string) => {
        const current = getSnapshot();
        writeCart(current.filter((x) => x.artworkId !== artworkId));
    }, []);

    const updateItemType = useCallback((artworkId: string, type: 'purchase' | 'rental') => {
        const current = getSnapshot();
        writeCart(current.map((x) => (x.artworkId === artworkId ? { ...x, type } : x)));
    }, []);

    const updateRentalMonths = useCallback((artworkId: string, months: 3 | 6 | 12) => {
        const current = getSnapshot();
        writeCart(current.map((x) => (x.artworkId === artworkId ? { ...x, rentalMonths: months } : x)));
    }, []);

    const clearCart = useCallback(() => {
        writeCart([]);
    }, []);

    const isInCart = useCallback(
        (artworkId: string) => items.some((x) => x.artworkId === artworkId),
        [items]
    );

    return (
        <CartContext.Provider
            value={{ items, addItem, removeItem, updateItemType, updateRentalMonths, clearCart, isInCart }}
        >
            {children}
        </CartContext.Provider>
    );
}

export function useCart() {
    const ctx = useContext(CartContext);
    if (!ctx) {
        throw new Error('useCart must be used within a CartProvider');
    }
    return ctx;
}
