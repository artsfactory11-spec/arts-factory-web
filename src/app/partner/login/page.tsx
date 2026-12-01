'use client';

import { useState, Suspense } from 'react';
import { signIn } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import Link from 'next/link';

function getSafeCallbackUrl(raw: string | null, fallback: string): string {
    if (!raw) return fallback;
    if (raw.startsWith('/') && !raw.startsWith('//')) return raw;
    return fallback;
}

function PartnerLoginForm() {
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
                const nextUrl = getSafeCallbackUrl(searchParams.get('callbackUrl'), '/partner');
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
        <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="max-w-md w-full bg-white rounded-[32px] border border-gray-100 p-10 sm:p-12 shadow-2xl"
        >
            <div className="text-center mb-10">
                <span className="text-xs font-black tracking-[0.25em] text-accent uppercase block mb-3">
                    Partner Portal
                </span>
                <h1 className="text-4xl font-serif font-light italic text-charcoal mb-2">Partner Login</h1>
                <p className="text-gray-600 text-xs font-bold tracking-widest uppercase">
                    Arts Factory Artist Management
                </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-8">
                {error && (
                    <div className="p-4 bg-red-50 text-red-600 text-xs font-semibold rounded-xl border border-red-100">
                        {error}
                    </div>
                )}

                <div className="space-y-6">
                    <div className="group relative">
                        <label
                            htmlFor="partner-email"
                            className="text-xs font-black tracking-widest text-gray-600 uppercase mb-2 block group-focus-within:text-black"
                        >
                            이메일
                        </label>
                        <input
                            id="partner-email"
                            required
                            type="email"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full bg-transparent border-b border-gray-200 py-3 text-base focus:outline-none focus:border-black transition-all"
                            placeholder="artist@example.com"
                        />
                    </div>

                    <div className="group relative">
                        <label
                            htmlFor="partner-password"
                            className="text-xs font-black tracking-widest text-gray-600 uppercase mb-2 block group-focus-within:text-black"
                        >
                            비밀번호
                        </label>
                        <input
                            id="partner-password"
                            required
                            type="password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-transparent border-b border-gray-200 py-3 text-base focus:outline-none focus:border-black transition-all"
                            placeholder="••••••••"
                        />
                    </div>
                </div>

                <div className="pt-4">
                    <button
                        disabled={loading}
                        type="submit"
                        className="w-full py-5 bg-charcoal text-white rounded-full text-xs sm:text-sm font-black tracking-[0.25em] uppercase hover:bg-accent transition-colors shadow-xl disabled:opacity-50"
                    >
                        {loading ? '인증 중...' : '파트너 로그인'}
                    </button>
                </div>

                <div className="text-center space-y-4 pt-6 border-t border-gray-100">
                    <p className="text-xs text-gray-600 font-medium">
                        아직 계정이 없으신가요?
                    </p>
                    <div className="flex flex-col gap-3">
                        <Link
                            href="/signup"
                            className="inline-block text-xs font-black tracking-[0.2em] text-charcoal uppercase hover:text-accent transition-colors"
                        >
                            일반 회원가입
                        </Link>
                        <Link
                            href="/partner/join"
                            className="inline-block text-xs font-black tracking-[0.2em] text-accent uppercase hover:underline underline-offset-4 transition-all"
                        >
                            작가(파트너) 신청하기
                        </Link>
                    </div>
                </div>
            </form>
        </motion.div>
    );
}

export default function PartnerLoginPage() {
    return (
        <main className="min-h-screen bg-surface grain flex items-center justify-center p-6">
            <Suspense fallback={<div className="text-sm text-gray-500">로딩 중...</div>}>
                <PartnerLoginForm />
            </Suspense>
        </main>
    );
}
