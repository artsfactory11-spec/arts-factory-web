'use client';

import { useState, useEffect, Suspense } from 'react';
import { signIn, useSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';

function AdminLoginForm() {
    const router = useRouter();
    const { data: session } = useSession();
    const searchParams = useSearchParams();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        if (session?.user?.role === 'admin') {
            router.replace('/admin');
        }
    }, [session, router]);

    useEffect(() => {
        const urlError = searchParams.get('error');
        if (urlError === 'AccessDenied') {
            setError('접근 거부: 관리자 권한이 필요합니다.');
        }
    }, [searchParams]);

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
                router.push('/admin');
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
                    Administrator
                </span>
                <h1 className="text-4xl font-serif font-light italic text-charcoal mb-2">Admin Login</h1>
                <p className="text-gray-600 text-xs font-bold tracking-widest uppercase">
                    Arts Factory Management Console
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
                            htmlFor="admin-email"
                            className="text-xs font-black tracking-widest text-gray-600 uppercase mb-2 block group-focus-within:text-black"
                        >
                            ID or Email
                        </label>
                        <input
                            id="admin-email"
                            required
                            type="text"
                            value={email}
                            onChange={(e) => setEmail(e.target.value)}
                            className="w-full bg-transparent border-b border-gray-200 py-3 text-base focus:outline-none focus:border-black transition-all"
                            placeholder="artrental 또는 관리자 이메일"
                        />
                    </div>

                    <div className="group relative">
                        <label
                            htmlFor="admin-password"
                            className="text-xs font-black tracking-widest text-gray-600 uppercase mb-2 block group-focus-within:text-black"
                        >
                            Password
                        </label>
                        <input
                            id="admin-password"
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
                        {loading ? '인증 중...' : '관리자 로그인'}
                    </button>
                </div>
            </form>
        </motion.div>
    );
}

export default function AdminLoginPage() {
    return (
        <main className="min-h-screen bg-surface grain flex items-center justify-center p-6">
            <Suspense fallback={<div className="text-sm text-gray-500">로딩 중...</div>}>
                <AdminLoginForm />
            </Suspense>
        </main>
    );
}
