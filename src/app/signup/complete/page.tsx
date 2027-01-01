'use client';

import React, { useState, useEffect, Suspense } from 'react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { motion } from 'framer-motion';
import { Phone, ArrowRight, CheckCircle2, Loader2 } from 'lucide-react';
import { completeSocialSignupTerms } from '@/app/actions/user';

function getSafeCallbackUrl(raw: string | null, fallback: string): string {
    if (!raw) return fallback;
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
    return fallback;
}

function CompleteSocialSignupForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { data: session, status: authStatus, update } = useSession();

    const [agreedTerms, setAgreedTerms] = useState(false);
    const [agreedPrivacy, setAgreedPrivacy] = useState(false);
    const [phone, setPhone] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);
    const [done, setDone] = useState(false);

    const safeCallback = getSafeCallbackUrl(searchParams.get('callbackUrl'), '/mypage');

    useEffect(() => {
        if (authStatus === 'unauthenticated') {
            router.replace(`/login?callbackUrl=${encodeURIComponent(safeCallback)}`);
        } else if (
            !done &&
            authStatus === 'authenticated' &&
            session?.user?.id &&
            session.user.needsTermsAgreement === false
        ) {
            router.replace(safeCallback);
        }
    }, [authStatus, session?.user?.id, session?.user?.needsTermsAgreement, done, safeCallback, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!agreedTerms || !agreedPrivacy) {
            setError('필수 이용약관 및 개인정보 수집·이용에 모두 동의해 주세요.');
            return;
        }

        setLoading(true);
        try {
            const res = await completeSocialSignupTerms({
                agreedTerms,
                agreedPrivacy,
                phone: phone.trim() || undefined,
            });

            if (res.success) {
                setDone(true);
                await update();
                setTimeout(() => {
                    router.replace(safeCallback);
                    router.refresh();
                }, 800);
            } else {
                setError(res.error || '동의 처리 중 오류가 발생했습니다.');
            }
        } catch {
            setError('서버와 통신 중 오류가 발생했습니다.');
        } finally {
            setLoading(false);
        }
    };

    if (authStatus === 'loading') {
        return (
            <div className="min-h-screen bg-surface grain flex items-center justify-center">
                <Loader2 className="w-6 h-6 animate-spin text-gray-500" />
            </div>
        );
    }

    if (done) {
        return (
            <main className="min-h-screen bg-surface grain flex items-center justify-center p-6 text-center">
                <motion.div
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="max-w-md w-full bg-white rounded-[36px] p-10 shadow-xl space-y-5"
                >
                    <div className="w-16 h-16 bg-charcoal text-accent rounded-full flex items-center justify-center mx-auto shadow-lg">
                        <CheckCircle2 className="w-8 h-8" />
                    </div>
                    <h1 className="text-2xl font-serif text-charcoal">가입 동의가 완료되었습니다</h1>
                    <p className="text-sm text-gray-600">잠시 후 요청하신 페이지로 이동합니다.</p>
                </motion.div>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-surface grain flex items-center justify-center py-16 px-6">
            <div className="max-w-md w-full">
                <div className="text-center mb-10">
                    <span className="text-xs sm:text-sm font-black tracking-[0.25em] text-accent uppercase mb-3 block">
                        환영합니다
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-serif font-light tracking-tighter text-charcoal">
                        약관 동의 완료
                    </h1>
                    <p className="text-xs sm:text-sm text-gray-600 mt-3 leading-relaxed">
                        {session?.user?.name ? `${session.user.name}님, ` : ''}
                        원활한 서비스 이용을 위해 마지막으로 아래 필수 약관에 동의해 주세요.
                    </p>
                </div>

                <motion.div
                    initial={{ opacity: 0, y: 16 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="bg-white rounded-[36px] p-8 sm:p-10 shadow-2xl shadow-charcoal/5"
                >
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {error && (
                            <div
                                role="alert"
                                className="p-4 bg-red-50 text-red-600 text-xs sm:text-sm font-semibold rounded-2xl border border-red-100"
                            >
                                {error}
                            </div>
                        )}

                        <div className="space-y-3">
                            <label className="flex items-start gap-3 text-xs sm:text-sm text-gray-700 cursor-pointer p-3 rounded-2xl bg-gray-50 hover:bg-gray-100/70 transition-colors">
                                <input
                                    type="checkbox"
                                    checked={agreedTerms}
                                    onChange={(e) => setAgreedTerms(e.target.checked)}
                                    className="mt-0.5 rounded border-gray-300"
                                />
                                <span>
                                    <Link
                                        href="/terms"
                                        target="_blank"
                                        className="underline text-charcoal font-bold"
                                    >
                                        서비스 이용약관
                                    </Link>
                                    에 동의합니다. <strong className="text-accent">(필수)</strong>
                                </span>
                            </label>
                            <label className="flex items-start gap-3 text-xs sm:text-sm text-gray-700 cursor-pointer p-3 rounded-2xl bg-gray-50 hover:bg-gray-100/70 transition-colors">
                                <input
                                    type="checkbox"
                                    checked={agreedPrivacy}
                                    onChange={(e) => setAgreedPrivacy(e.target.checked)}
                                    className="mt-0.5 rounded border-gray-300"
                                />
                                <span>
                                    <Link
                                        href="/privacy"
                                        target="_blank"
                                        className="underline text-charcoal font-bold"
                                    >
                                        개인정보 수집·이용 및 국외 이전(개인정보처리방침)
                                    </Link>
                                    에 동의합니다. <strong className="text-accent">(필수)</strong>
                                </span>
                            </label>
                        </div>

                        <div className="group relative pt-1">
                            <label
                                htmlFor="social-complete-phone"
                                className="text-xs font-bold text-gray-600 mb-2 block ml-1"
                            >
                                연락처 (선택 — 주문·배송 알림용)
                            </label>
                            <div className="relative">
                                <Phone className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                <input
                                    id="social-complete-phone"
                                    type="tel"
                                    inputMode="tel"
                                    autoComplete="tel"
                                    value={phone}
                                    onChange={(e) => setPhone(e.target.value)}
                                    className="w-full bg-transparent border-b border-gray-200 py-3 pl-8 text-base focus:outline-none focus:border-charcoal transition-all"
                                    placeholder="010-0000-0000"
                                />
                            </div>
                        </div>

                        <button
                            type="submit"
                            disabled={loading || !agreedTerms || !agreedPrivacy}
                            className="w-full flex items-center justify-center gap-2 py-4.5 bg-charcoal text-white rounded-full text-sm font-black hover:bg-accent hover:text-charcoal transition-colors shadow-xl shadow-charcoal/10 disabled:bg-gray-300 disabled:text-gray-500"
                        >
                            {loading ? (
                                <Loader2 className="w-4 h-4 animate-spin" />
                            ) : (
                                <>
                                    동의하고 시작하기 <ArrowRight className="w-4 h-4" />
                                </>
                            )}
                        </button>
                    </form>
                </motion.div>
            </div>
        </main>
    );
}

export default function CompleteSocialSignupPage() {
    return (
        <Suspense
            fallback={
                <div className="min-h-screen flex items-center justify-center text-sm text-gray-500">
                    로딩 중...
                </div>
            }
        >
            <CompleteSocialSignupForm />
        </Suspense>
    );
}
