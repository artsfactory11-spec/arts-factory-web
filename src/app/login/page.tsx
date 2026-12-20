'use client';

import { useState, useEffect, Suspense } from 'react';
import { signIn, useSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Mail, Lock, ArrowRight, Eye, EyeOff, HelpCircle, Phone } from 'lucide-react';

function getSafeCallbackUrl(raw: string | null, fallback: string): string {
    if (!raw) return fallback;
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
    return fallback;
}

function LoginForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { data: session, status: authStatus } = useSession();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);
    const [showRecovery, setShowRecovery] = useState(false);
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    const rawCallback = searchParams.get('callbackUrl');
    const safeCallback = getSafeCallbackUrl(rawCallback, '/mypage');
    const signupHref = rawCallback
        ? `/signup?callbackUrl=${encodeURIComponent(getSafeCallbackUrl(rawCallback, '/'))}`
        : '/signup';

    useEffect(() => {
        if (authStatus === 'authenticated' && session?.user?.id) {
            router.replace(safeCallback);
        }
    }, [authStatus, session?.user?.id, safeCallback, router]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const res = await signIn('credentials', {
                email,
                password,
                redirect: false,
            });

            if (res?.error) {
                setError(res.error);
            } else {
                const nextUrl = getSafeCallbackUrl(rawCallback, '/');
                router.push(nextUrl);
                router.refresh();
            }
        } catch {
            setError('로그인 중 오류가 발생했습니다.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="max-w-md w-full">
            <div className="text-center mb-10">
                <span className="text-xs sm:text-sm font-black tracking-[0.25em] text-accent uppercase mb-3 block">
                    아트팩토리 회원
                </span>
                <h1 className="text-4xl sm:text-5xl font-serif font-light tracking-tighter text-charcoal">
                    로그인
                </h1>
            </div>

            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
                className="bg-white rounded-[36px] p-8 sm:p-10 shadow-2xl shadow-charcoal/5"
            >
                <form onSubmit={handleSubmit} className="space-y-7">
                    {error && (
                        <div role="alert" className="p-4 bg-red-50 text-red-600 text-xs sm:text-sm font-semibold rounded-2xl border border-red-100">
                            {error}
                        </div>
                    )}

                    <div className="space-y-5">
                        <div className="group relative">
                            <label
                                htmlFor="login-email"
                                className="text-xs font-bold text-gray-600 mb-2 block ml-1 transition-colors group-focus-within:text-charcoal"
                            >
                                이메일 주소
                            </label>
                            <div className="relative">
                                <Mail className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-charcoal transition-colors" />
                                <input
                                    id="login-email"
                                    required
                                    type="email"
                                    autoComplete="email"
                                    inputMode="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)}
                                    className="w-full bg-transparent border-b border-gray-200 py-3 pl-8 text-base focus:outline-none focus:border-charcoal transition-all"
                                    placeholder="name@example.com"
                                />
                            </div>
                        </div>

                        <div className="group relative">
                            <label
                                htmlFor="login-password"
                                className="text-xs font-bold text-gray-600 mb-2 block ml-1 transition-colors group-focus-within:text-charcoal"
                            >
                                비밀번호
                            </label>
                            <div className="relative">
                                <Lock className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-charcoal transition-colors" />
                                <input
                                    id="login-password"
                                    required
                                    type={showPassword ? 'text' : 'password'}
                                    autoComplete="current-password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full bg-transparent border-b border-gray-200 py-3 pl-8 pr-10 text-base focus:outline-none focus:border-charcoal transition-all"
                                    placeholder="••••••••"
                                />
                                <button
                                    type="button"
                                    onClick={() => setShowPassword((v) => !v)}
                                    aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                                    className="absolute right-0 top-1/2 -translate-y-1/2 p-2 text-gray-500 hover:text-charcoal transition-colors"
                                >
                                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                </button>
                            </div>
                        </div>
                    </div>

                    <div className="pt-2">
                        <button
                            disabled={loading}
                            type="submit"
                            className="w-full flex items-center justify-center gap-2 py-4.5 bg-charcoal text-white rounded-full text-sm font-black hover:bg-accent hover:text-charcoal transition-colors shadow-xl shadow-charcoal/10 disabled:opacity-50"
                        >
                            {loading ? '로그인 중...' : (
                                <>로그인하기 <ArrowRight className="w-4 h-4" /></>
                            )}
                        </button>
                    </div>
                </form>

                {/* 비밀번호 찾기 안내 */}
                <div className="mt-6 text-center">
                    <button
                        type="button"
                        onClick={() => setShowRecovery((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-charcoal transition-colors"
                    >
                        <HelpCircle className="w-3.5 h-3.5" />
                        이메일 또는 비밀번호를 잊으셨나요?
                    </button>
                    {showRecovery && (
                        <div className="mt-3 p-4 rounded-2xl bg-gray-50 border border-gray-100 text-xs text-gray-600 text-left space-y-2 leading-relaxed">
                            <p>현재 비밀번호 재설정은 본인 확인 후 고객센터에서 임시 비밀번호를 안전하게 발급해 드리고 있습니다.</p>
                            <div className="flex flex-wrap gap-4 pt-1 font-bold text-charcoal">
                                <a href="tel:062-224-0801" className="inline-flex items-center gap-1 hover:text-accent">
                                    <Phone className="w-3.5 h-3.5 text-accent" /> 고객센터 062-224-0801
                                </a>
                                <Link
                                    href={`/inquiry?subject=${encodeURIComponent('[비밀번호 초기화 요청] 가입 이메일: ')}`}
                                    className="underline hover:text-accent"
                                >
                                    비밀번호 초기화 문의하기
                                </Link>
                            </div>
                        </div>
                    )}
                </div>

                <div className="mt-8 pt-6 border-t border-gray-100 text-center space-y-3 text-xs sm:text-sm text-gray-600 font-medium">
                    <div>
                        아직 회원이 아니신가요?{' '}
                        <Link href={signupHref} className="text-charcoal font-bold underline underline-offset-4 hover:text-accent transition-colors ml-1">
                            회원가입하기
                        </Link>
                    </div>
                    <div>
                        작가님이신가요?{' '}
                        <Link href="/partner/login" className="text-accent font-bold underline underline-offset-4 hover:text-charcoal transition-colors ml-1">
                            파트너 로그인
                        </Link>
                    </div>
                    <div className="pt-3 border-t border-gray-100 flex flex-wrap justify-center gap-4 text-xs">
                        <Link href="/orders/track" className="text-gray-600 hover:text-charcoal font-bold underline underline-offset-4">
                            비회원 주문 조회
                        </Link>
                        <Link href="/logistics/track" className="text-gray-600 hover:text-charcoal font-bold underline underline-offset-4">
                            물류 견적 진행 조회
                        </Link>
                    </div>
                </div>
            </motion.div>
        </div>
    );
}

export default function LoginPage() {
    return (
        <main className="min-h-screen bg-surface grain flex items-center justify-center py-20 px-6">
            <Suspense fallback={<div className="text-sm text-gray-500">로딩 중...</div>}>
                <LoginForm />
            </Suspense>
        </main>
    );
}
