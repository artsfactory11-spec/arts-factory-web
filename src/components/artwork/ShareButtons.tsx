'use client';

import { useState, useRef, useEffect, useSyncExternalStore } from 'react';
import { Share2, Link as LinkIcon, Check, Smartphone } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface ShareButtonsProps {
    title: string;
    url?: string;
}

export default function ShareButtons({ title, url }: ShareButtonsProps) {
    const [copied, setCopied] = useState(false);
    const [isOpen, setIsOpen] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const canNativeShare = useSyncExternalStore(
        () => () => {},
        () => typeof navigator !== 'undefined' && typeof navigator.share === 'function',
        () => false
    );

    useEffect(() => {
        if (!isOpen) return;
        const handleClickOutside = (e: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsOpen(false);
        };
        document.addEventListener('mousedown', handleClickOutside);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    const getShareUrl = () => (typeof window !== 'undefined' ? (url || window.location.href) : '');

    const handleCopy = async () => {
        try {
            await navigator.clipboard.writeText(getShareUrl());
            setCopied(true);
            setTimeout(() => {
                setCopied(false);
                setIsOpen(false);
            }, 1500);
        } catch (err) {
            console.error('Failed to copy:', err);
        }
    };

    const handleNativeShare = async () => {
        try {
            await navigator.share({
                title: `${title} | ARTS FACTORY`,
                url: getShareUrl(),
            });
            setIsOpen(false);
        } catch {
            // user cancelled share sheet
        }
    };

    return (
        <div className="relative" ref={containerRef}>
            <button
                type="button"
                onClick={() => setIsOpen((v) => !v)}
                aria-expanded={isOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 px-4 sm:px-5 py-2.5 bg-white border border-gray-200 hover:border-black rounded-full text-xs sm:text-sm font-bold text-charcoal transition-all"
            >
                <Share2 className="w-3.5 h-3.5" />
                <span>공유</span>
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        role="menu"
                        initial={{ opacity: 0, y: -6, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: -6, scale: 0.96 }}
                        className="absolute top-full right-0 mt-2 p-2.5 bg-white rounded-2xl shadow-2xl border border-gray-100 flex flex-col gap-1 z-50 min-w-[180px]"
                    >
                        <button
                            type="button"
                            role="menuitem"
                            onClick={handleCopy}
                            className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-gray-50 rounded-xl transition-colors text-left text-xs sm:text-sm font-bold text-charcoal"
                        >
                            {copied ? (
                                <Check className="w-4 h-4 text-emerald-600 shrink-0" />
                            ) : (
                                <LinkIcon className="w-4 h-4 text-gray-600 shrink-0" />
                            )}
                            <span>{copied ? '링크 복사됨!' : '링크 복사'}</span>
                        </button>

                        {canNativeShare && (
                            <button
                                type="button"
                                role="menuitem"
                                onClick={handleNativeShare}
                                className="flex items-center gap-3 px-3.5 py-2.5 hover:bg-gray-50 rounded-xl transition-colors text-left text-xs sm:text-sm font-bold text-charcoal"
                            >
                                <Smartphone className="w-4 h-4 text-accent shrink-0" />
                                <span>카카오톡 · 앱 공유</span>
                            </button>
                        )}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
