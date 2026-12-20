'use client';

import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

type ToastVariant = 'success' | 'error' | 'info';

interface ToastItem {
    id: string;
    message: string;
    variant: ToastVariant;
}

interface ConfirmOptions {
    title?: string;
    message: string;
    confirmText?: string;
    cancelText?: string;
    danger?: boolean;
}

interface ConfirmState {
    options: ConfirmOptions;
    resolve: (value: boolean) => void;
}

interface UIContextValue {
    toast: {
        success: (message: string) => void;
        error: (message: string) => void;
        info: (message: string) => void;
    };
    confirm: (options: ConfirmOptions | string) => Promise<boolean>;
}

const UIContext = createContext<UIContextValue | null>(null);

export function UIProvider({ children }: { children: React.ReactNode }) {
    const [toasts, setToasts] = useState<ToastItem[]>([]);
    const [confirmState, setConfirmState] = useState<ConfirmState | null>(null);

    const pushToast = useCallback((message: string, variant: ToastVariant) => {
        const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
        setToasts((prev) => [...prev.slice(-3), { id, message, variant }]);
        setTimeout(() => {
            setToasts((prev) => prev.filter((t) => t.id !== id));
        }, 3800);
    }, []);

    const dismissToast = useCallback((id: string) => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
    }, []);

    const confirm = useCallback((input: ConfirmOptions | string) => {
        const options: ConfirmOptions = typeof input === 'string' ? { message: input } : input;
        return new Promise<boolean>((resolve) => {
            setConfirmState((prev) => {
                if (prev) {
                    prev.resolve(false);
                }
                return { options, resolve };
            });
        });
    }, []);

    const handleConfirmClose = useCallback(
        (result: boolean) => {
            if (confirmState) {
                confirmState.resolve(result);
                setConfirmState(null);
            }
        },
        [confirmState]
    );

    const confirmDialogRef = useFocusTrap<HTMLDivElement>(
        Boolean(confirmState),
        useCallback(() => handleConfirmClose(false), [handleConfirmClose])
    );

    const toast = useMemo(
        () => ({
            success: (m: string) => pushToast(m, 'success'),
            error: (m: string) => pushToast(m, 'error'),
            info: (m: string) => pushToast(m, 'info'),
        }),
        [pushToast]
    );

    const value = useMemo<UIContextValue>(
        () => ({
            toast,
            confirm,
        }),
        [toast, confirm]
    );

    return (
        <UIContext.Provider value={value}>
            {children}

            {/* Toast Stack */}
            <div
                aria-live="polite"
                aria-atomic="true"
                className="fixed top-20 right-4 sm:top-auto sm:bottom-6 sm:right-6 z-[120] flex flex-col gap-3 max-w-sm w-[calc(100vw-2rem)] sm:w-[calc(100vw-3rem)] pointer-events-none print:hidden"
            >
                {toasts.map((t) => (
                    <div
                        key={t.id}
                        role="status"
                        className={`pointer-events-auto flex items-start gap-3 px-4 py-3.5 rounded-2xl shadow-2xl border backdrop-blur-md text-sm font-medium transition-all ${
                            t.variant === 'error'
                                ? 'bg-red-950/95 text-white border-red-500/40'
                                : t.variant === 'success'
                                ? 'bg-[#121212]/95 text-white border-[#C5A059]/50'
                                : 'bg-[#121212]/95 text-white border-white/15'
                        }`}
                    >
                        {t.variant === 'success' ? (
                            <CheckCircle2 className="w-4 h-4 text-[#C5A059] shrink-0 mt-0.5" />
                        ) : t.variant === 'error' ? (
                            <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
                        ) : (
                            <Info className="w-4 h-4 text-blue-300 shrink-0 mt-0.5" />
                        )}
                        <span className="flex-1 leading-snug">{t.message}</span>
                        <button
                            type="button"
                            onClick={() => dismissToast(t.id)}
                            aria-label="알림 닫기"
                            className="p-2 -m-1.5 text-white/70 hover:text-white transition-colors shrink-0"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>
                ))}
            </div>

            {/* Confirm Dialog */}
            {confirmState && (
                <div
                    className="fixed inset-0 z-[130] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm print:hidden"
                    onClick={() => handleConfirmClose(false)}
                >
                    <div
                        ref={confirmDialogRef}
                        tabIndex={-1}
                        role="alertdialog"
                        aria-modal="true"
                        aria-labelledby="ui-confirm-title"
                        aria-describedby="ui-confirm-desc"
                        onClick={(e) => e.stopPropagation()}
                        className="w-full max-w-md bg-white rounded-3xl p-7 shadow-2xl border border-gray-100 space-y-5"
                    >
                        <h3 id="ui-confirm-title" className="text-lg font-bold text-gray-900">
                            {confirmState.options.title || '확인'}
                        </h3>
                        <p id="ui-confirm-desc" className="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                            {confirmState.options.message}
                        </p>
                        <div className="flex items-center justify-end gap-2.5 pt-2">
                            <button
                                type="button"
                                onClick={() => handleConfirmClose(false)}
                                className="px-5 py-2.5 rounded-xl text-xs font-bold text-gray-700 bg-gray-100 hover:bg-gray-200 transition-colors"
                            >
                                {confirmState.options.cancelText || '취소'}
                            </button>
                            <button
                                type="button"
                                onClick={() => handleConfirmClose(true)}
                                className={`px-5 py-2.5 rounded-xl text-xs font-bold text-white transition-colors ${
                                    confirmState.options.danger
                                        ? 'bg-red-600 hover:bg-red-700'
                                        : 'bg-black hover:bg-gray-800'
                                }`}
                            >
                                {confirmState.options.confirmText || '확인'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </UIContext.Provider>
    );
}

export function useToast() {
    const ctx = useContext(UIContext);
    if (!ctx) {
        return {
            success: (m: string) => console.log(m),
            error: (m: string) => console.error(m),
            info: (m: string) => console.info(m),
        };
    }
    return ctx.toast;
}

export function useConfirm() {
    const ctx = useContext(UIContext);
    if (!ctx) {
        return async (options: ConfirmOptions | string) =>
            typeof window !== 'undefined'
                ? window.confirm(typeof options === 'string' ? options : options.message)
                : false;
    }
    return ctx.confirm;
}
