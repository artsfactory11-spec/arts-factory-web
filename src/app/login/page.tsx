'use client';

import { useState, Suspense } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Mail, Lock, ArrowRight } from 'lucide-react';

function getSafeCallbackUrl(raw: string | null, fallback: string): string {
    if (!raw) return fallback;
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
    return fallback;
}

function LoginForm() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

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
                const nextUrl = getSafeCallbackUrl(searchParams.get('callbackUrl'), '/');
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
            <div className="text-center mb-12">
                <span className="text-xs sm:text-sm font-black tracking-[0.25em] text-accent uppercase mb-4 block">
                    Welcome Back
                </span>
                <h1 className="text-5xl font-serif font-light tracking-tighter text-charcoal italic">
                    로그인
                </h1>
            </div>

            <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.6 }}
                className="bg-white rounded-[40px] p-10 lg:p-12 shadow-2xl shadow-charcoal/5"
            >
                <form onSubmit={handleSubmit} className="space-y-8">
                    {error && (
                        <div className="p-4 bg-red-50 text-red-600 text-xs font-semibold rounded-2xl border border-red-100">
                            {error}
                        </div>
                    )}

                    <div className="space-y-6">
                        <div className="group relative">
                            <label
                                htmlFor="login-email"
                                className="text-xs font-black tracking-widest text-gray-600 uppercase mb-2 block ml-1 transition-colors group-focus-within:text-charcoal"
                            >
                                이메일 주소
                            </label>
                            <div className="relative">
                                <Mail className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-charcoal transition-colors" />
                                <input
                                    id="login-email"
                                    required
                                    type="email"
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
                                className="text-xs font-black tracking-widest text-gray-600 uppercase mb-2 block ml-1 transition-colors group-focus-within:text-charcoal"
                            >
                                비밀번호
                            </label>
                            <div className="relative">
                                <Lock className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-charcoal transition-colors" />
                                <input
                                    id="login-password"
                                    required
                                    type="password"
                                    value={password}
                                    onChange={(e) => setPassword(e.target.value)}
                                    className="w-full bg-transparent border-b border-gray-200 py-3 pl-8 text-base focus:outline-none focus:border-charcoal transition-all"
                                    placeholder="••••••••"
                                />
                            </div>
                        </div>
                    </div>

                    <div className="pt-4">
                        <button
                            disabled={loading}
                            type="submit"
                            className="w-full group relative flex items-center justify-center gap-3 py-5 bg-charcoal text-white rounded-full overflow-hidden shadow-xl shadow-charcoal/10 transition-transform hover:-translate-y-0.5 active:scale-95 disabled:opacity-50"
                        >
                            <span className="relative z-10 text-xs font-black tracking-[0.25em] uppercase flex items-center gap-2">
                                {loading ? '로그인 중...' : (
                                    <>로그인하기 <ArrowRight className="w-4 h-4 group-hover:translate-x-1 transition-transform" /></>
                                )}
                            </span>
                            <div className="absolute inset-0 bg-accent translate-y-full group-hover:translate-y-0 transition-transform duration-500 ease-out" />
                        </button>
                    </div>
                </form>

                <div className="mt-10 text-center space-y-3 text-xs sm:text-sm text-gray-600 font-medium">
                    <div>
                        아직 회원이 아니신가요?{' '}
                        <Link href="/signup" className="text-charcoal font-bold underline underline-offset-4 hover:text-accent transition-colors ml-1">
                            회원가입하기
                        </Link>
                    </div>
                    <div>
                        작가님이신가요?{' '}
                        <Link href="/partner/login" className="text-accent font-bold underline underline-offset-4 hover:text-charcoal transition-colors ml-1">
                            파트너 로그인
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
