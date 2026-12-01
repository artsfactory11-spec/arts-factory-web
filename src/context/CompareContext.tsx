'use client';

import React, { createContext, useContext, useState, useEffect } from 'react';

const STORAGE_KEY = 'artsfactory_compare_v1';

export interface CompareArtwork {
    _id: string;
    title: string;
    artist_name: string;
    firebase_image_url: string;
    category: string;
    price: number;
    rental_price?: number;
    size?: string;
    material?: string;
}

interface CompareContextType {
    compareList: CompareArtwork[];
    addToCompare: (artwork: CompareArtwork) => boolean;
    removeFromCompare: (id: string) => void;
    clearCompare: () => void;
    isInCompare: (id: string) => boolean;
}

const CompareContext = createContext<CompareContextType | undefined>(undefined);

export function CompareProvider({ children }: { children: React.ReactNode }) {
    const [compareList, setCompareList] = useState<CompareArtwork[]>([]);
    const [hydrated, setHydrated] = useState(false);

    useEffect(() => {
        try {
            const raw = window.localStorage.getItem(STORAGE_KEY);
            if (raw) {
                const parsed = JSON.parse(raw);
                if (Array.isArray(parsed)) {
                    setCompareList(parsed.slice(0, 4));
                }
            }
        } catch {
            // ignore storage errors
        } finally {
            setHydrated(true);
        }
    }, []);

    useEffect(() => {
        if (!hydrated) return;
        try {
            window.localStorage.setItem(STORAGE_KEY, JSON.stringify(compareList));
        } catch {
            // ignore storage errors
        }
    }, [compareList, hydrated]);

    const addToCompare = (artwork: CompareArtwork): boolean => {
        if (compareList.some((item) => item._id === artwork._id)) {
            return true;
        }
        if (compareList.length >= 4) {
            return false;
        }
        setCompareList((prev) => [...prev, artwork]);
        return true;
    };

    const removeFromCompare = (id: string) => {
        setCompareList((prev) => prev.filter((item) => item._id !== id));
    };

    const clearCompare = () => {
        setCompareList([]);
    };

    const isInCompare = (id: string) => {
        return compareList.some((item) => item._id === id);
    };

    return (
        <CompareContext.Provider value={{ compareList, addToCompare, removeFromCompare, clearCompare, isInCompare }}>
            {children}
        </CompareContext.Provider>
    );
}

export function useCompare() {
    const context = useContext(CompareContext);
    if (context === undefined) {
        throw new Error('useCompare must be used within a CompareProvider');
    }
    return context;
}
