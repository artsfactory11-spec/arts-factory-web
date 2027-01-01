'use client';

import React, { useEffect, useState } from 'react';
import { getProviders, signIn } from 'next-auth/react';
import { Loader2 } from 'lucide-react';

interface SocialLoginButtonsProps {
    callbackUrl: string;
    mode?: 'login' | 'signup';
}

const PROVIDER_ORDER = ['kakao', 'naver', 'google'] as const;
type SocialId = (typeof PROVIDER_ORDER)[number];

function KakaoIcon() {
    return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
            <path
                fill="#191919"
                d="M12 3C6.48 3 2 6.58 2 11c0 2.86 1.88 5.37 4.71 6.79-.21.77-.76 2.8-.87 3.23-.14.54.2.53.42.39.17-.11 2.75-1.87 3.86-2.62.61.09 1.24.13 1.88.13 5.52 0 10-3.58 10-8s-4.48-8-10-8z"
            />
        </svg>
    );
}

function NaverIcon() {
    return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
            <path
                fill="#FFFFFF"
                d="M16.273 12.845L7.376 0H0v24h7.727V11.155L16.624 24H24V0h-7.727z"
            />
        </svg>
    );
}

function GoogleIcon() {
    return (
        <svg viewBox="0 0 24 24" className="w-4 h-4 shrink-0" aria-hidden="true">
            <path
                fill="#4285F4"
                d="M23.49 12.27c0-.79-.07-1.54-.19-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
            />
            <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
            />
            <path
                fill="#FBBC05"
                d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.98-3.09z"
            />
            <path
                fill="#EA4335"
                d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
            />
        </svg>
    );
}

const PROVIDER_META: Record<
    SocialId,
    {
        loginLabel: string;
        signupLabel: string;
        className: string;
        icon: React.ReactNode;
    }
> = {
    kakao: {
        loginLabel: '카카오로 계속하기',
        signupLabel: '카카오로 1초 가입하기',
        className:
            'bg-[#FEE500] hover:bg-[#F5DC00] text-[#191919] border border-[#FEE500]',
        icon: <KakaoIcon />,
    },
    naver: {
        loginLabel: '네이버로 계속하기',
        signupLabel: '네이버로 1초 가입하기',
        className:
            'bg-[#03C75A] hover:bg-[#02B351] text-white border border-[#03C75A]',
        icon: <NaverIcon />,
    },
    google: {
        loginLabel: 'Google로 계속하기',
        signupLabel: 'Google로 간편 가입하기',
        className:
            'bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 hover:border-gray-300',
        icon: <GoogleIcon />,
    },
};

export default function SocialLoginButtons({
    callbackUrl,
    mode = 'login',
}: SocialLoginButtonsProps) {
    const [activeProviders, setActiveProviders] = useState<SocialId[]>([]);
    const [pendingId, setPendingId] = useState<SocialId | null>(null);

    useEffect(() => {
        let active = true;
        getProviders()
            .then((providers) => {
                if (!active || !providers) return;
                const enabled = PROVIDER_ORDER.filter((id) => Boolean(providers[id]));
                setActiveProviders(enabled);
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    if (activeProviders.length === 0) {
        return null;
    }

    const handleSocialClick = async (id: SocialId) => {
        setPendingId(id);
        try {
            // 최초 소셜 가입자가 반드시 /signup/complete 약관 동의를 거치도록 통일
            // (이미 동의한 기존 회원은 /signup/complete에서 즉시 원래 callbackUrl로 이동)
            const wrappedCallback = `/signup/complete?callbackUrl=${encodeURIComponent(callbackUrl)}`;
            await signIn(id, { callbackUrl: wrappedCallback });
        } catch {
            setPendingId(null);
        }
    };

    return (
        <div className="space-y-4 mb-7">
            <div className="space-y-2.5">
                {activeProviders.map((id) => {
                    const meta = PROVIDER_META[id];
                    const isPending = pendingId === id;
                    return (
                        <button
                            key={id}
                            type="button"
                            disabled={pendingId !== null}
                            onClick={() => handleSocialClick(id)}
                            className={`w-full flex items-center justify-center gap-2.5 py-3.5 px-4 min-h-[48px] rounded-full text-sm font-bold transition-all shadow-sm disabled:opacity-60 ${meta.className}`}
                        >
                            {isPending ? (
                                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                            ) : (
                                meta.icon
                            )}
                            <span>{mode === 'signup' ? meta.signupLabel : meta.loginLabel}</span>
                        </button>
                    );
                })}
            </div>

            <div className="relative flex items-center py-1">
                <div className="flex-1 border-t border-gray-100" />
                <span className="px-3 text-[11px] font-bold text-gray-400">
                    또는 이메일로 계속하기
                </span>
                <div className="flex-1 border-t border-gray-100" />
            </div>
        </div>
    );
}
