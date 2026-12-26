"use client";

import React, { useState, useRef, useEffect, useCallback } from 'react';
import {
    Share2,
    CheckCircle2,
    Link2,
    ExternalLink,
    X,
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { copyText } from '@/lib/clipboard';
import { useToast } from '@/components/common/UIProvider';

export interface ShareButtonProps {
    title: string;
    summary?: string;
    path?: string;
    variant?: 'hero' | 'header' | 'card';
}

interface ShareChannel {
    id: string;
    label: string;
    badge: string;
    badgeClassName: string;
    buildUrl: (url: string, title: string) => string;
}

const SHARE_CHANNELS: ShareChannel[] = [
    {
        id: 'naver-blog',
        label: '네이버 블로그',
        badge: 'B',
        badgeClassName: 'bg-[#03C75A] text-white',
        buildUrl: (url, title) =>
            `https://share.naver.com/web/shareView?url=${encodeURIComponent(url)}&title=${encodeURIComponent(title)}`,
    },
    {
        id: 'band',
        label: '네이버 밴드',
        badge: 'b',
        badgeClassName: 'bg-[#00C73C] text-white',
        buildUrl: (url, title) =>
            `https://band.us/plugin/share?body=${encodeURIComponent(`${title}\n${url}`)}&route=${encodeURIComponent(url)}`,
    },
    {
        id: 'x',
        label: 'X (트위터)',
        badge: '𝕏',
        badgeClassName: 'bg-black text-white',
        buildUrl: (url, title) =>
            `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
    },
    {
        id: 'facebook',
        label: '페이스북',
        badge: 'f',
        badgeClassName: 'bg-[#1877F2] text-white',
        buildUrl: (url) =>
            `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    },
];

export default function ShareButton({
    title,
    summary,
    path,
    variant = 'hero',
}: ShareButtonProps) {
    const toast = useToast();
    const [open, setOpen] = useState(false);
    const [copied, setCopied] = useState(false);
    const containerRef = useRef<HTMLDivElement>(null);

    const resolveShareUrl = useCallback(() => {
        if (typeof window === 'undefined') return '';
        if (path) {
            const normalizedPath = path.startsWith('/') ? path : `/${path}`;
            return `${window.location.origin}${normalizedPath}`;
        }
        return window.location.href;
    }, [path]);

    const handleCopyLink = useCallback(async () => {
        const url = resolveShareUrl();
        if (!url) return;
        const ok = await copyText(url);
        if (ok) {
            setCopied(true);
            toast.success('매거진 링크가 복사되었습니다.');
            setTimeout(() => setCopied(false), 2000);
        } else {
            toast.error('링크 복사에 실패했습니다. 주소창 링크를 직접 복사해 주세요.');
        }
        setOpen(false);
    }, [resolveShareUrl, toast]);

    const handlePrimaryClick = async () => {
        const url = resolveShareUrl();
        if (!url) return;

        const isTouchDevice =
            typeof window.matchMedia === 'function' &&
            window.matchMedia('(pointer: coarse)').matches;

        if (isTouchDevice && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
            try {
                await navigator.share({
                    title,
                    text: summary || title,
                    url,
                });
                return;
            } catch (err) {
                if (err instanceof DOMException && err.name === 'AbortError') {
                    return;
                }
                // 공유 시트 호출 실패 시 안전한 링크 복사로 폴백
                await handleCopyLink();
                return;
            }
        }

        setOpen((prev) => !prev);
    };

    const handleChannelShare = (channel: ShareChannel) => {
        const url = resolveShareUrl();
        if (!url) return;
        const shareTarget = channel.buildUrl(url, title);
        window.open(shareTarget, '_blank', 'noopener,noreferrer');
        setOpen(false);
    };

    // 팝오버 외부 클릭 및 Escape 닫기
    useEffect(() => {
        if (!open) return;

        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setOpen(false);
            }
        };

        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === 'Escape') {
                setOpen(false);
            }
        };

        document.addEventListener('mousedown', handleClickOutside);
        document.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleClickOutside);
            document.removeEventListener('keydown', handleKeyDown);
        };
    }, [open]);

    const buttonClassName =
        variant === 'header'
            ? 'inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[38px] rounded-full bg-[#F7F6F3] hover:bg-black hover:text-white text-gray-800 border border-black/10 text-xs font-bold transition-colors whitespace-nowrap'
            : variant === 'card'
              ? 'inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[36px] rounded-full bg-gray-50 hover:bg-black hover:text-white text-gray-700 border border-gray-200 hover:border-black text-xs font-bold transition-colors whitespace-nowrap'
              : 'inline-flex items-center gap-3 px-10 py-5 bg-black text-white rounded-full text-xs font-black uppercase tracking-[0.2em] hover:bg-gray-800 transition-all active:scale-95 shadow-2xl shadow-black/10 group';

    const popoverPositionClass =
        variant === 'hero'
            ? 'left-1/2 -translate-x-1/2 bottom-full mb-3'
            : variant === 'card'
              ? 'right-0 bottom-full mb-2'
              : 'right-0 top-full mt-2';

    return (
        <div ref={containerRef} className="relative inline-block">
            <button
                type="button"
                onClick={handlePrimaryClick}
                aria-haspopup="menu"
                aria-expanded={open}
                aria-label={`${title} 공유하기`}
                className={buttonClassName}
            >
                {copied ? (
                    <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                ) : (
                    <Share2
                        className={`shrink-0 ${
                            variant === 'hero'
                                ? 'w-4 h-4 group-hover:scale-110 transition-transform'
                                : 'w-3.5 h-3.5'
                        }`}
                    />
                )}
                <span>
                    {copied
                        ? '복사됨'
                        : variant === 'hero'
                          ? '매거진 공유하기'
                          : '공유'}
                </span>
            </button>

            <AnimatePresence>
                {open && (
                    <motion.div
                        role="menu"
                        aria-label="공유 옵션"
                        initial={{ opacity: 0, y: variant === 'header' ? -6 : 6, scale: 0.97 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: variant === 'header' ? -6 : 6, scale: 0.97 }}
                        transition={{ duration: 0.16, ease: 'easeOut' }}
                        className={`absolute ${popoverPositionClass} z-[120] w-56 rounded-2xl bg-white border border-black/10 shadow-2xl shadow-black/15 p-2 text-left`}
                    >
                        <div className="flex items-center justify-between px-2.5 py-1.5 mb-1 border-b border-gray-100">
                            <span className="text-[11px] font-bold text-gray-500">공유하기</span>
                            <button
                                type="button"
                                onClick={() => setOpen(false)}
                                aria-label="공유 메뉴 닫기"
                                className="p-0.5 text-gray-400 hover:text-black rounded"
                            >
                                <X className="w-3.5 h-3.5" />
                            </button>
                        </div>

                        <button
                            type="button"
                            role="menuitem"
                            onClick={handleCopyLink}
                            className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-gray-50 text-gray-900 text-xs font-bold transition-colors"
                        >
                            <span className="w-6 h-6 rounded-lg bg-[#F4F1EE] text-[#9e7c38] flex items-center justify-center shrink-0">
                                <Link2 className="w-3.5 h-3.5" />
                            </span>
                            <span className="flex-1 text-left">링크 복사</span>
                        </button>

                        <div className="my-1 border-t border-gray-100" />

                        {SHARE_CHANNELS.map((channel) => (
                            <button
                                key={channel.id}
                                type="button"
                                role="menuitem"
                                onClick={() => handleChannelShare(channel)}
                                className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-gray-50 text-gray-800 text-xs font-semibold transition-colors"
                            >
                                <span
                                    className={`w-6 h-6 rounded-lg text-[11px] font-black flex items-center justify-center shrink-0 ${channel.badgeClassName}`}
                                >
                                    {channel.badge}
                                </span>
                                <span className="flex-1 text-left">{channel.label}</span>
                                <ExternalLink className="w-3 h-3 text-gray-400 shrink-0" />
                            </button>
                        ))}
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
