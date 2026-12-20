'use client';

import { useState, useEffect, useCallback } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { X, ChevronRight, Bell } from 'lucide-react';
import { getActiveNotices } from '@/app/actions/notice';
import { INotice } from '@/models/Notice';
import { useFocusTrap } from '@/hooks/useFocusTrap';

const DISMISSED_STORAGE_KEY = 'artsfactory_dismissed_notices';

function readDismissedMap(): Record<string, string> {
    try {
        const raw = localStorage.getItem(DISMISSED_STORAGE_KEY);
        if (!raw) return {};
        const parsed = JSON.parse(raw);
        return typeof parsed === 'object' && parsed !== null ? parsed : {};
    } catch {
        return {};
    }
}

interface NoticeModalProps {
    initialNotices?: INotice[];
}

export default function NoticeModal({ initialNotices }: NoticeModalProps) {
    const [notices, setNotices] = useState<INotice[]>([]);
    const [currentIndex, setCurrentIndex] = useState(0);
    const [isVisible, setIsVisible] = useState(false);

    useEffect(() => {
        let active = true;
        const applyNotices = (rawList: INotice[]) => {
            if (!active || rawList.length === 0) return;
            const now = new Date();
            const dismissedMap = readDismissedMap();
            const visibleNotices = rawList.filter((n: INotice) => {
                const id = String(n._id || '');
                const untilStr = dismissedMap[id];
                if (untilStr && new Date(untilStr) > now) return false;
                return true;
            });
            if (visibleNotices.length > 0) {
                setNotices(visibleNotices);
                setIsVisible(true);
            }
        };

        if (Array.isArray(initialNotices)) {
            applyNotices(initialNotices);
        } else {
            getActiveNotices()
                .then((res) => {
                    if (res.success && Array.isArray(res.notices)) {
                        applyNotices(res.notices);
                    }
                })
                .catch(() => {});
        }
        return () => {
            active = false;
        };
    }, [initialNotices]);

    const closeNotice = useCallback(() => setIsVisible(false), []);
    const dialogRef = useFocusTrap<HTMLDivElement>(isVisible, closeNotice);

    const currentNotice = notices[currentIndex];

    const hideForToday = () => {
        if (currentNotice?._id) {
            const until = new Date();
            until.setHours(until.getHours() + 24);
            const dismissedMap = readDismissedMap();
            dismissedMap[String(currentNotice._id)] = until.toISOString();
            try {
                localStorage.setItem(DISMISSED_STORAGE_KEY, JSON.stringify(dismissedMap));
            } catch {
                // ignore storage quota errors
            }
            const remaining = notices.filter((_, idx) => idx !== currentIndex);
            if (remaining.length > 0) {
                setNotices(remaining);
                setCurrentIndex(0);
                return;
            }
        }
        setIsVisible(false);
    };

    const hasImage = currentNotice?.images && currentNotice.images.length > 0;

    return (
        <AnimatePresence>
            {isVisible && currentNotice && (
                <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="공지사항"
                    onClick={closeNotice}
                    className="fixed inset-0 z-[100] flex items-center justify-center p-6 bg-black/60 backdrop-blur-sm"
                >
                    <motion.div
                        ref={dialogRef}
                        tabIndex={-1}
                        onClick={(e) => e.stopPropagation()}
                        initial={{ opacity: 0, scale: 0.92, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.92, y: 20 }}
                        className="relative w-full max-w-[400px] max-h-[90dvh] overflow-y-auto overscroll-contain bg-white rounded-[36px] shadow-2xl"
                    >
                        <div className="absolute top-5 right-5 z-20">
                            <button
                                type="button"
                                onClick={closeNotice}
                                title="공지사항 닫기"
                                aria-label="공지사항 닫기"
                                className="w-10 h-10 rounded-full bg-black/40 backdrop-blur-md text-white hover:bg-white hover:text-black transition-all flex items-center justify-center border border-white/30"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <Link href={`/magazine?tab=notice&id=${currentNotice._id}`} className="block group">
                            {hasImage ? (
                                <div className="aspect-[4/5] relative bg-gray-100 overflow-hidden">
                                    <Image
                                        src={currentNotice.images[0].url}
                                        alt={currentNotice.title}
                                        fill
                                        sizes="(max-width: 640px) 100vw, 400px"
                                        className="object-cover group-hover:scale-105 transition-transform duration-700"
                                    />
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                                    <div className="absolute bottom-8 left-8 right-8">
                                        <span className="text-xs font-black tracking-[0.2em] text-[#D4B06A] mb-2 block">공지사항</span>
                                        <h2 className="text-2xl font-serif text-white leading-tight">
                                            {currentNotice.title}
                                        </h2>
                                    </div>
                                </div>
                            ) : (
                                <div className="p-10 pb-14 space-y-6 min-h-[360px] flex flex-col justify-center bg-gray-900 text-white relative h-full">
                                    <div className="absolute top-0 left-0 w-full h-full opacity-15 pointer-events-none">
                                        <div className="absolute top-[-20%] right-[-10%] w-[60%] h-[60%] rounded-full bg-accent blur-[80px]" />
                                    </div>
                                    <div className="relative z-10">
                                        <Bell className="w-8 h-8 text-accent mb-5" />
                                        <span className="text-xs font-black tracking-[0.2em] text-accent mb-3 block">공지사항</span>
                                        <h2 className="text-2xl sm:text-3xl font-serif mb-5 leading-snug text-white">
                                            {currentNotice.title}
                                        </h2>
                                        <p className="text-sm text-gray-300 line-clamp-3 leading-relaxed">
                                            {currentNotice.content}
                                        </p>
                                    </div>
                                </div>
                            )}

                            <div className="px-8 py-5 flex items-center justify-between text-black">
                                <span className="text-xs sm:text-sm font-black tracking-wider flex items-center gap-2">
                                    자세히 보기
                                    <ChevronRight className="w-4 h-4 text-accent transition-transform group-hover:translate-x-1" />
                                </span>
                            </div>
                        </Link>

                        <div className="bg-gray-50 px-8 py-4 flex items-center justify-between border-t border-gray-100">
                            <button
                                type="button"
                                onClick={hideForToday}
                                className="text-xs sm:text-sm font-bold text-gray-600 hover:text-black transition-colors"
                            >
                                이 공지 오늘 하루 보지 않기
                            </button>
                            {notices.length > 1 && (
                                <div className="flex gap-1.5">
                                    {notices.map((_, idx) => (
                                        <button
                                            type="button"
                                            key={idx}
                                            onClick={() => setCurrentIndex(idx)}
                                            title={`공지사항 ${idx + 1}로 이동`}
                                            aria-label={`공지사항 ${idx + 1}로 이동`}
                                            className="p-2 -m-1 flex items-center justify-center"
                                        >
                                            <span className={`block h-1.5 rounded-full transition-all ${idx === currentIndex ? 'bg-black w-4' : 'bg-gray-300 w-1.5'}`} />
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );
}
