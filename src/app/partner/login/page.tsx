'use client';

import { useState, Suspense } from 'react';
import { signIn, getSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import Link from 'next/link';
import { Eye, EyeOff, HelpCircle, Phone } from 'lucide-react';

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
    const [showPassword, setShowPassword] = useState(false);
    const [showHelp, setShowHelp] = useState(false);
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
                setLoading(false);
                return;
            }

            // 로그인 직후 실제 권한 확인 — 일반 회원의 무한 리다이렉트 루프 방지
            const session = await getSession();
            const callbackParam = searchParams.get('callbackUrl');
            if (callbackParam) {
                router.push(getSafeCallbackUrl(callbackParam, '/partner'));
                router.refresh();
                return;
            }

            if (session?.user?.role === 'admin' || (session?.user?.role === 'partner' && session?.user?.status === 'approved')) {
                if (session?.user?.role === 'partner' && session?.user?.partnerType === 'logistics') {
                    router.push('/partner/logistics');
                } else {
                    router.push('/partner');
                }
                router.refresh();
            } else if (session?.user?.status === 'pending') {
                router.refresh();
                setError('현재 파트너 입점 심사 대기 중인 계정입니다. 승인 완료 후 대시보드 이용이 가능합니다. (/mypage에서 진행 상태를 확인하실 수 있습니다)');
            } else if (session?.user?.status === 'rejected') {
                router.refresh();
                setError('이전 파트너 입점 신청이 반려되었습니다. 하단 [작가 입점 신청]에서 내용을 보완해 재신청해 주세요.');
            } else {
                router.refresh();
                setError('일반 회원 계정으로 로그인되었습니다. 하단 [작가 입점 신청]에서 파트너 신청을 먼저 진행해 주세요.');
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
            transition={{ duration: 0.5 }}
            className="max-w-md w-full bg-white rounded-[32px] border border-gray-100 p-8 sm:p-10 shadow-2xl"
        >
            <div className="text-center mb-8">
                <span className="text-xs font-black tracking-[0.25em] text-accent uppercase block mb-2.5">
                    파트너 포털
                </span>
                <h1 className="text-3xl sm:text-4xl font-serif font-light text-charcoal mb-2">파트너 로그인</h1>
                <p className="text-gray-600 text-xs font-bold">
                    아트팩토리 승인 작가 전용 관리 포털
                </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-6">
                {error && (
                    <div className="p-4 bg-red-50 text-red-700 text-xs sm:text-sm font-semibold rounded-2xl border border-red-100 space-y-2">
                        <p>{error}</p>
                        {(error.includes('일반 회원') || error.includes('반려')) && (
                            <Link href="/partner/join" className="inline-block underline font-black text-charcoal">
                                작가 입점 신청하러 가기 →
                            </Link>
                        )}
                        {error.includes('심사 대기') && (
                            <Link href="/mypage" className="inline-block underline font-black text-charcoal">
                                마이페이지에서 진행 상태 확인 →
                            </Link>
                        )}
                    </div>
                )}

                <div className="space-y-5">
                    <div>
                        <label
                            htmlFor="partner-email"
                            className="text-xs font-bold text-gray-600 mb-2 block"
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

                    <div>
                        <label
                            htmlFor="partner-password"
                            className="text-xs font-bold text-gray-600 mb-2 block"
                        >
                            비밀번호
                        </label>
                        <div className="relative">
                            <input
                                id="partner-password"
                                required
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                className="w-full bg-transparent border-b border-gray-200 py-3 pr-10 text-base focus:outline-none focus:border-black transition-all"
                                placeholder="••••••••"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((v) => !v)}
                                aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 보기'}
                                className="absolute right-1 top-1/2 -translate-y-1/2 p-2 text-gray-400 hover:text-black"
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
                        className="w-full py-4 bg-charcoal text-white rounded-full text-sm font-black hover:bg-accent hover:text-charcoal transition-colors shadow-xl disabled:opacity-50"
                    >
                        {loading ? '인증 중...' : '파트너 로그인'}
                    </button>
                </div>

                <div className="text-center">
                    <button
                        type="button"
                        onClick={() => setShowHelp((v) => !v)}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-black transition-colors"
                    >
                        <HelpCircle className="w-3.5 h-3.5" />
                        이메일·비밀번호를 잊으셨나요?
                    </button>
                    {showHelp && (
                        <div className="mt-3 p-4 rounded-2xl bg-gray-50 border border-gray-100 text-xs text-gray-600 text-left space-y-2">
                            <p>보안을 위해 비밀번호 초기화는 본인 확인 후 관리자가 즉시 처리해 드립니다.</p>
                            <div className="flex flex-wrap gap-3 pt-1 font-bold text-charcoal">
                                <a href="tel:062-224-0801" className="inline-flex items-center gap-1 hover:text-accent">
                                    <Phone className="w-3.5 h-3.5 text-accent" /> 062-224-0801
                                </a>
                                <Link
                                    href={`/inquiry?subject=${encodeURIComponent('[파트너 비밀번호 초기화 요청] 가입 이메일: ')}`}
                                    className="underline hover:text-accent"
                                >
                                    비밀번호 초기화 요청하기
                                </Link>
                            </div>
                        </div>
                    )}
                </div>

                <div className="text-center space-y-3 pt-5 border-t border-gray-100">
                    <p className="text-xs text-gray-600 font-medium">
                        아직 파트너 작가가 아니신가요?
                    </p>
                    <div className="flex flex-col gap-2.5">
                        <Link
                            href="/partner/join"
                            className="inline-block text-xs sm:text-sm font-black text-accent hover:underline underline-offset-4 transition-all"
                        >
                            작가(파트너) 입점 신청하기
                        </Link>
                        <Link
                            href="/signup?callbackUrl=/partner/join"
                            className="inline-block text-xs font-bold text-gray-600 hover:text-black transition-colors"
                        >
                            계정이 없다면 일반 회원가입 먼저 하기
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
