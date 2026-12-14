'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Bell, BellDot, Check, ExternalLink } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { getNotifications, markAsRead, markAllAsRead } from '@/app/actions/notifications';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { formatDistanceToNow } from 'date-fns';
import { ko } from 'date-fns/locale';

interface INotification {
    _id: string;
    title: string;
    message: string;
    isRead: boolean;
    link?: string;
    createdAt: string;
}

export default function NotificationBell() {
    const { data: session } = useSession();
    const [notifications, setNotifications] = useState<INotification[]>([]);
    const [isOpen, setIsOpen] = useState(false);
    const dropdownRef = useRef<HTMLDivElement>(null);

    const unreadCount = notifications.filter(n => !n.isRead).length;

    const fetchNotifications = useCallback(async () => {
        const res = await getNotifications();
        if (res.success && Array.isArray(res.notifications)) {
            setNotifications(res.notifications);
        }
    }, []);

    const handleMarkAsRead = async (id: string) => {
        const res = await markAsRead(id);
        if (res.success) {
            setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
        }
    };

    const handleMarkAllAsRead = async () => {
        const res = await markAllAsRead();
        if (res.success) {
            setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
        }
    };

    const isValidSession = Boolean(session?.user?.id);

    useEffect(() => {
        let isActive = true;

        if (isValidSession) {
            const load = async () => {
                if (isActive) await fetchNotifications();
            };
            load();

            const interval = setInterval(() => {
                if (isActive) fetchNotifications();
            }, 180000);

            return () => {
                isActive = false;
                clearInterval(interval);
            };
        }
    }, [isValidSession, fetchNotifications]);

    // 외부 클릭 및 Escape 키로 드롭다운 닫기
    useEffect(() => {
        if (!isOpen) return;
        const handleOutsideClick = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setIsOpen(false);
            }
        };
        const handleKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setIsOpen(false);
        };
        document.addEventListener('mousedown', handleOutsideClick);
        window.addEventListener('keydown', handleKeyDown);
        return () => {
            document.removeEventListener('mousedown', handleOutsideClick);
            window.removeEventListener('keydown', handleKeyDown);
        };
    }, [isOpen]);

    if (!isValidSession) return null;

    return (
        <div className="relative" ref={dropdownRef}>
            <button
                type="button"
                onClick={() => {
                    const next = !isOpen;
                    setIsOpen(next);
                    if (next) fetchNotifications();
                }}
                title="알림 확인"
                aria-label={`알림 확인${unreadCount > 0 ? ` (읽지 않은 알림 ${unreadCount}건)` : ''}`}
                aria-expanded={isOpen}
                className="relative p-2.5 rounded-full hover:bg-gray-100 transition-colors"
            >
                {unreadCount > 0 ? (
                    <BellDot className="w-5 h-5 text-accent" />
                ) : (
                    <Bell className="w-5 h-5 text-gray-600" />
                )}
                {unreadCount > 0 && (
                    <span className="absolute top-2 right-2 w-2 h-2 bg-accent rounded-full border-2 border-white" />
                )}
            </button>

            <AnimatePresence>
                {isOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: 10, scale: 0.96 }}
                        animate={{ opacity: 1, y: 0, scale: 1 }}
                        exit={{ opacity: 0, y: 10, scale: 0.96 }}
                        className="fixed sm:absolute right-4 sm:right-0 top-20 sm:top-auto sm:mt-3 w-[calc(100vw-2rem)] sm:w-[380px] bg-white rounded-3xl shadow-2xl border border-gray-100 overflow-hidden z-[100]"
                    >
                        {/* Header */}
                        <div className="px-6 py-4 bg-gray-50/70 border-b border-gray-100 flex items-center justify-between">
                            <h3 className="text-xs sm:text-sm font-black uppercase tracking-widest text-black">알림</h3>
                            {unreadCount > 0 && (
                                <button
                                    type="button"
                                    onClick={handleMarkAllAsRead}
                                    className="text-xs font-bold text-accent hover:text-black transition-colors"
                                >
                                    모두 읽음
                                </button>
                            )}
                        </div>

                        {/* List */}
                        <div className="max-h-[420px] overflow-y-auto no-scrollbar">
                            {notifications.length > 0 ? (
                                <div className="flex flex-col">
                                    {notifications.map((n) => (
                                        <div
                                            key={n._id}
                                            className={`p-5 border-b border-gray-50 hover:bg-gray-50/80 transition-all group ${!n.isRead ? 'bg-accent/[0.04]' : ''}`}
                                        >
                                            <div className="flex gap-3">
                                                <div className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${!n.isRead ? 'bg-accent' : 'bg-transparent'}`} />
                                                <div className="flex-grow space-y-1 min-w-0">
                                                    <p className="text-xs font-bold text-black leading-snug">{n.title}</p>
                                                    <p className="text-sm text-gray-700 leading-relaxed">{n.message}</p>
                                                    <p className="text-xs text-gray-500 font-semibold pt-1">
                                                        {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true, locale: ko })}
                                                    </p>
                                                </div>
                                                {!n.isRead && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleMarkAsRead(n._id)}
                                                        title="읽음으로 표시"
                                                        aria-label="읽음으로 표시"
                                                        className="shrink-0 p-2 rounded-full hover:bg-white transition-colors opacity-100 md:opacity-0 md:group-hover:opacity-100 focus:opacity-100"
                                                    >
                                                        <Check className="w-3.5 h-3.5 text-accent" />
                                                    </button>
                                                )}
                                            </div>
                                            {n.link && (
                                                <Link
                                                    href={n.link}
                                                    onClick={() => {
                                                        handleMarkAsRead(n._id);
                                                        setIsOpen(false);
                                                    }}
                                                    className="mt-3 ml-5 inline-flex items-center gap-1.5 text-xs font-bold text-gray-600 hover:text-black transition-colors"
                                                >
                                                    상세 보기 <ExternalLink size={11} />
                                                </Link>
                                            )}
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="py-16 flex flex-col items-center justify-center text-center px-10">
                                    <div className="w-12 h-12 bg-gray-50 rounded-full flex items-center justify-center mb-4">
                                        <Bell className="w-5 h-5 text-gray-400" />
                                    </div>
                                    <p className="text-xs sm:text-sm font-bold text-gray-500">새로운 알림이 없습니다.</p>
                                </div>
                            )}
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>
        </div>
    );
}
