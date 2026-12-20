'use client';

import { useState, useEffect, Suspense } from 'react';
import { motion } from 'framer-motion';
import { registerUser } from '@/app/actions/user';
import { signIn, useSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { User, Mail, Lock, ArrowRight, CheckCircle2, Eye, EyeOff } from 'lucide-react';

function getSafeCallbackUrl(raw: string | null, fallback: string): string {
    if (!raw) return fallback;
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
    return fallback;
}

function SignUpForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { data: session, status: authStatus } = useSession();
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [agreedTerms, setAgreedTerms] = useState(false);
    const [agreedPrivacy, setAgreedPrivacy] = useState(false);

    const rawCallback = searchParams.get('callbackUrl');
    const safeCallback = getSafeCallbackUrl(rawCallback, '/');
    const loginHref = rawCallback
        ? `/login?callbackUrl=${encodeURIComponent(safeCallback)}`
        : '/login';

    useEffect(() => {
        if (!success && authStatus === 'authenticated' && session?.user?.id) {
            router.replace(getSafeCallbackUrl(rawCallback, '/mypage'));
        }
    }, [success, authStatus, session?.user?.id, rawCallback, router]);

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError('');

        const formData = new FormData(e.currentTarget);
        const name = (formData.get('name') as string) || '';
        const email = (formData.get('email') as string) || '';
        const password = (formData.get('password') as string) || '';
        const confirmPassword = (formData.get('confirmPassword') as string) || '';

        if (password.length < 8) {
            setError('비밀번호는 최소 8자 이상 입력해 주세요.');
            return;
        }
        if (password !== confirmPassword) {
            setError('비밀번호와 비밀번호 확인이 일치하지 않습니다.');
            return;
        }
        if (!agreedTerms || !agreedPrivacy) {
            setError('필수 이용약관 및 개인정보 수집·이용에 모두 동의해 주세요.');
            return;
        }

        setLoading(true);
        const res = await registerUser({ name, email, password, agreedTerms, agreedPrivacy });
        if (res.success) {
            // 가입 즉시 자동 로그인 후 원래 가려던 페이지(callbackUrl)로 이동
            const signInRes = await signIn('credentials', {
                email,
                password,
                redirect: false,
            });
            setSuccess(true);
            setTimeout(() => {
                if (signInRes && !signInRes.error) {
                    router.push(safeCallback);
                    router.refresh();
                } else {
                    router.push(loginHref);
                }
            }, 1200);
        } else {
            setError(res.error || '가입 중 오류가 발생했습니다.');
        }
        setLoading(false);
    };

    if (success) {
        return (
            <main className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 text-center grain">
                <motion.div
                    initial={{ opacity: 0, scale: 0.92 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="max-w-md w-full bg-white rounded-[36px] p-10 shadow-xl space-y-6"
                >
                    <div className="w-20 h-20 bg-charcoal text-accent rounded-full flex items-center justify-center mx-auto shadow-lg">
                        <CheckCircle2 className="w-9 h-9" />
                    </div>
                    <h1 className="text-3xl font-serif text-charcoal">
                        회원가입이 완료되었습니다
                    </h1>
                    <p className="text-gray-600 text-sm sm:text-base leading-relaxed">
                        자동 로그인되어 요청하신 페이지로 바로 이동합니다.
                    </p>
                </motion.div>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-surface grain flex items-center justify-center py-16 px-6">
            <div className="max-w-md w-full">
                <div className="text-center mb-10">
                    <span className="text-xs sm:text-sm font-black tracking-[0.25em] text-accent uppercase mb-3 block">
                        회원가입
                    </span>
                    <h1 className="text-4xl sm:text-5xl font-serif font-light tracking-tighter text-charcoal">
                        계정 만들기
                    </h1>
                </div>

                <div className="bg-white rounded-[36px] p-8 sm:p-10 shadow-2xl shadow-charcoal/5">
                    <form onSubmit={handleSubmit} className="space-y-6">
                        {error && (
                            <div role="alert" className="p-4 bg-red-50 text-red-600 text-xs sm:text-sm font-medium rounded-2xl border border-red-100">
                                {error}
                            </div>
                        )}

                        <div className="space-y-5">
                            <div className="group relative">
                                <label
                                    htmlFor="signup-name"
                                    className="text-xs font-bold text-gray-600 mb-2 block ml-1"
                                >
                                    성함
                                </label>
                                <div className="relative">
                                    <User className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                    <input
                                        id="signup-name"
                                        required
                                        name="name"
                                        type="text"
                                        autoComplete="name"
                                        className="w-full bg-transparent border-b border-gray-200 py-3 pl-8 text-base focus:outline-none focus:border-charcoal transition-all"
                                        placeholder="홍길동"
                                    />
                                </div>
                            </div>

                            <div className="group relative">
                                <label
                                    htmlFor="signup-email"
                                    className="text-xs font-bold text-gray-600 mb-2 block ml-1"
                                >
                                    이메일 주소
                                </label>
                                <div className="relative">
                                    <Mail className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                    <input
                                        id="signup-email"
                                        required
                                        name="email"
                                        type="email"
                                        autoComplete="email"
                                        inputMode="email"
                                        className="w-full bg-transparent border-b border-gray-200 py-3 pl-8 text-base focus:outline-none focus:border-charcoal transition-all"
                                        placeholder="email@example.com"
                                    />
                                </div>
                            </div>

                            <div className="group relative">
                                <label
                                    htmlFor="signup-password"
                                    className="text-xs font-bold text-gray-600 mb-2 block ml-1"
                                >
                                    비밀번호 (8자 이상)
                                </label>
                                <div className="relative">
                                    <Lock className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                    <input
                                        id="signup-password"
                                        required
                                        minLength={8}
                                        name="password"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        className="w-full bg-transparent border-b border-gray-200 py-3 pl-8 pr-12 text-base focus:outline-none focus:border-charcoal transition-all"
                                        placeholder="최소 8자 이상 입력"
                                    />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                                        className="absolute right-0 top-1/2 -translate-y-1/2 p-2 text-gray-500 hover:text-charcoal transition-colors"
                                    >
                                        {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                                    </button>
                                </div>
                            </div>

                            <div className="group relative">
                                <label
                                    htmlFor="signup-password-confirm"
                                    className="text-xs font-bold text-gray-600 mb-2 block ml-1"
                                >
                                    비밀번호 확인
                                </label>
                                <div className="relative">
                                    <Lock className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                    <input
                                        id="signup-password-confirm"
                                        required
                                        minLength={8}
                                        name="confirmPassword"
                                        type={showPassword ? 'text' : 'password'}
                                        autoComplete="new-password"
                                        className="w-full bg-transparent border-b border-gray-200 py-3 pl-8 text-base focus:outline-none focus:border-charcoal transition-all"
                                        placeholder="비밀번호를 한 번 더 입력해 주세요"
                                    />
                                </div>
                            </div>

                            <div className="space-y-2.5 pt-2 border-t border-gray-100">
                                <label className="flex items-start gap-3 text-xs text-gray-600 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={agreedTerms}
                                        onChange={(e) => setAgreedTerms(e.target.checked)}
                                        className="mt-0.5 rounded border-gray-300"
                                    />
                                    <span>
                                        <Link href="/terms" target="_blank" className="underline text-charcoal font-bold">
                                            서비스 이용약관
                                        </Link>
                                        에 동의합니다. <strong className="text-accent">(필수)</strong>
                                    </span>
                                </label>
                                <label className="flex items-start gap-3 text-xs text-gray-600 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={agreedPrivacy}
                                        onChange={(e) => setAgreedPrivacy(e.target.checked)}
                                        className="mt-0.5 rounded border-gray-300"
                                    />
                                    <span>
                                        <Link href="/privacy" target="_blank" className="underline text-charcoal font-bold">
                                            개인정보 수집·이용 및 국외 이전(개인정보처리방침)
                                        </Link>
                                        에 동의합니다. <strong className="text-accent">(필수)</strong>
                                    </span>
                                </label>
                            </div>
                        </div>

                        <div className="pt-2">
                            <button
                                type="submit"
                                disabled={loading}
                                className="w-full flex items-center justify-center gap-2 py-4.5 bg-charcoal text-white rounded-full text-sm font-black hover:bg-accent hover:text-charcoal transition-colors shadow-xl shadow-charcoal/10 disabled:bg-gray-300"
                            >
                                {loading ? '계정 생성 중...' : (
                                    <>계정 생성하고 시작하기 <ArrowRight className="w-4 h-4" /></>
                                )}
                            </button>
                        </div>
                    </form>

                    <div className="mt-8 pt-6 border-t border-gray-100 text-center text-xs sm:text-sm text-gray-600 font-medium">
                        이미 계정이 있으신가요?{' '}
                        <Link href={loginHref} className="text-charcoal font-bold underline underline-offset-4 hover:text-accent transition-colors ml-1">
                            로그인
                        </Link>
                    </div>
                </div>
            </div>
        </main>
    );
}

export default function SignUpPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-sm text-gray-500">로딩 중...</div>}>
            <SignUpForm />
        </Suspense>
    );
}
