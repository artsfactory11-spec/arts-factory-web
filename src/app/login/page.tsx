'use client';

import { useState, useEffect, Suspense } from 'react';
import { signIn, useSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import { motion } from 'framer-motion';
import Link from 'next/link';
import {
    Mail,
    Lock,
    ArrowRight,
    Eye,
    EyeOff,
    HelpCircle,
    Phone,
    Loader2,
    CheckCircle2,
} from 'lucide-react';
import {
    sendPasswordResetCode,
    resetPasswordWithCode,
} from '@/app/actions/email-auth';
import SocialLoginButtons from '@/components/auth/SocialLoginButtons';

const OAUTH_ERROR_MESSAGES: Record<string, string> = {
    AdminOAuthBlocked:
        '보안을 위해 관리자 계정은 소셜 로그인을 지원하지 않습니다. 관리자 로그인 페이지(/admin/login)에서 이메일과 비밀번호로 로그인해 주세요.',
    PartnerPending:
        '관리자의 입점 승인이 대기 중이거나 반려된 파트너 계정입니다.',
    AccountDeleted:
        '탈퇴 처리된 계정입니다. 고객센터로 문의해 주세요.',
    OAuthEmailRequired:
        '소셜 계정에서 이메일 정보를 받아오지 못했습니다. 이메일 제공 동의 후 다시 시도해 주세요.',
    OAuthEmailUnverified:
        '이메일 인증이 완료되지 않은 소셜 계정입니다. 인증 후 다시 시도해 주세요.',
    OAuthSignInFailed:
        '소셜 로그인 처리 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.',
    OAuthAccountNotLinked:
        '이미 다른 방식으로 가입된 이메일입니다. 기존 방식으로 로그인해 주세요.',
    DatabaseError:
        '일시적인 서버 연결 오류입니다. 잠시 후 다시 시도해 주세요.',
};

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

    // 셀프서비스 비밀번호 재설정 상태
    const [resetEmail, setResetEmail] = useState('');
    const [resetCode, setResetCode] = useState('');
    const [resetNewPassword, setResetNewPassword] = useState('');
    const [resetConfirmPassword, setResetConfirmPassword] = useState('');
    const [resetStep, setResetStep] = useState<'request' | 'verify' | 'done'>('request');
    const [resetLoading, setResetLoading] = useState(false);
    const [resetMessage, setResetMessage] = useState('');
    const [resetError, setResetError] = useState('');
    const [resetCooldown, setResetCooldown] = useState(0);

    const rawCallback = searchParams.get('callbackUrl');
    const urlError = searchParams.get('error');
    const safeCallback = getSafeCallbackUrl(rawCallback, '/mypage');
    const signupHref = rawCallback
        ? `/signup?callbackUrl=${encodeURIComponent(getSafeCallbackUrl(rawCallback, '/'))}`
        : '/signup';

    useEffect(() => {
        if (urlError) {
            setError(OAUTH_ERROR_MESSAGES[urlError] || '로그인 중 오류가 발생했습니다. 다시 시도해 주세요.');
        }
    }, [urlError]);

    useEffect(() => {
        if (authStatus === 'authenticated' && session?.user?.id) {
            if (session.user.needsTermsAgreement) {
                router.replace(`/signup/complete?callbackUrl=${encodeURIComponent(safeCallback)}`);
            } else {
                router.replace(safeCallback);
            }
        }
    }, [authStatus, session?.user?.id, session?.user?.needsTermsAgreement, safeCallback, router]);

    useEffect(() => {
        if (resetCooldown <= 0) return;
        const timer = setInterval(() => {
            setResetCooldown((prev) => (prev > 1 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [resetCooldown]);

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

    const handleSendResetCode = async () => {
        setResetError('');
        setResetMessage('');
        const target = resetEmail.trim();
        if (!target) {
            setResetError('가입하신 이메일 주소를 입력해 주세요.');
            return;
        }
        setResetLoading(true);
        try {
            const res = await sendPasswordResetCode(target);
            if (res.success) {
                setResetStep('verify');
                setResetCooldown(res.cooldownSec ?? 60);
                setResetMessage(
                    res.message || '가입된 이메일이라면 6자리 인증코드가 발송되었습니다.'
                );
            } else {
                setResetError(res.error || '인증코드 발송에 실패했습니다.');
            }
        } catch {
            setResetError('인증코드 발송 중 오류가 발생했습니다.');
        } finally {
            setResetLoading(false);
        }
    };

    const handleResetPassword = async () => {
        setResetError('');
        setResetMessage('');
        if (!/^\d{6}$/.test(resetCode.trim())) {
            setResetError('6자리 숫자 인증코드를 입력해 주세요.');
            return;
        }
        if (resetNewPassword.length < 8) {
            setResetError('새 비밀번호는 최소 8자 이상 입력해 주세요.');
            return;
        }
        if (resetNewPassword !== resetConfirmPassword) {
            setResetError('새 비밀번호와 확인 입력이 일치하지 않습니다.');
            return;
        }

        setResetLoading(true);
        try {
            const res = await resetPasswordWithCode({
                email: resetEmail.trim(),
                code: resetCode.trim(),
                newPassword: resetNewPassword,
            });
            if (res.success) {
                setResetStep('done');
                setEmail(resetEmail.trim());
                setPassword('');
                setResetMessage('비밀번호가 변경되었습니다. 새 비밀번호로 로그인해 주세요.');
                setResetCode('');
                setResetNewPassword('');
                setResetConfirmPassword('');
            } else {
                setResetError(res.error || '비밀번호 변경에 실패했습니다.');
            }
        } catch {
            setResetError('비밀번호 변경 중 오류가 발생했습니다.');
        } finally {
            setResetLoading(false);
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
                <SocialLoginButtons callbackUrl={safeCallback} mode="login" />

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

                {/* 이메일 인증 기반 비밀번호 재설정 셀프서비스 */}
                <div className="mt-6 text-center">
                    <button
                        type="button"
                        onClick={() => {
                            const next = !showRecovery;
                            setShowRecovery(next);
                            if (next && !resetEmail && email) {
                                setResetEmail(email);
                            }
                            if (next && resetStep === 'done') {
                                setResetStep('request');
                                setResetMessage('');
                                setResetError('');
                            }
                        }}
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-gray-500 hover:text-charcoal transition-colors"
                    >
                        <HelpCircle className="w-3.5 h-3.5" />
                        이메일 또는 비밀번호를 잊으셨나요?
                    </button>

                    {showRecovery && (
                        <div className="mt-3 p-4 rounded-2xl bg-gray-50 border border-gray-100 text-xs text-gray-700 text-left space-y-3 leading-relaxed">
                            <p className="font-bold text-charcoal">비밀번호 재설정 (이메일 인증)</p>

                            {resetError && (
                                <div role="alert" className="p-2.5 rounded-xl bg-red-50 border border-red-100 text-red-600 font-semibold">
                                    {resetError}
                                </div>
                            )}

                            {resetMessage && (
                                <div
                                    className={`p-2.5 rounded-xl border font-semibold flex items-start gap-1.5 ${
                                        resetStep === 'done'
                                            ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                                            : 'bg-[#F4F1EE] border-[#C5A059]/30 text-[#9e7c38]'
                                    }`}
                                >
                                    {resetStep === 'done' && <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />}
                                    <span>{resetMessage}</span>
                                </div>
                            )}

                            {resetStep !== 'done' && (
                                <div className="space-y-2.5">
                                    <div className="flex items-center gap-2">
                                        <input
                                            type="email"
                                            inputMode="email"
                                            value={resetEmail}
                                            onChange={(e) => {
                                                setResetEmail(e.target.value);
                                                if (resetStep === 'verify') setResetStep('request');
                                            }}
                                            placeholder="가입한 이메일 주소"
                                            aria-label="재설정할 이메일 주소"
                                            className="flex-1 min-w-0 px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-charcoal"
                                        />
                                        <button
                                            type="button"
                                            disabled={resetLoading || resetCooldown > 0}
                                            onClick={handleSendResetCode}
                                            className="shrink-0 px-3 py-2 rounded-xl bg-charcoal text-white text-xs font-bold hover:bg-accent hover:text-charcoal disabled:opacity-40 whitespace-nowrap inline-flex items-center gap-1"
                                        >
                                            {resetLoading && resetStep === 'request' && (
                                                <Loader2 className="w-3 h-3 animate-spin" />
                                            )}
                                            {resetCooldown > 0
                                                ? `재발송 (${resetCooldown}s)`
                                                : resetStep === 'verify'
                                                  ? '재발송'
                                                  : '인증코드 발송'}
                                        </button>
                                    </div>

                                    {resetStep === 'verify' && (
                                        <div className="space-y-2 pt-1">
                                            <input
                                                type="text"
                                                inputMode="numeric"
                                                autoComplete="one-time-code"
                                                maxLength={6}
                                                value={resetCode}
                                                onChange={(e) =>
                                                    setResetCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                                                }
                                                placeholder="6자리 인증코드"
                                                aria-label="재설정 인증코드 6자리"
                                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm font-bold tracking-[0.2em] text-center tabular-nums focus:outline-none focus:border-charcoal"
                                            />
                                            <input
                                                type="password"
                                                autoComplete="new-password"
                                                value={resetNewPassword}
                                                onChange={(e) => setResetNewPassword(e.target.value)}
                                                placeholder="새 비밀번호 (8자 이상)"
                                                aria-label="새 비밀번호"
                                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-charcoal"
                                            />
                                            <input
                                                type="password"
                                                autoComplete="new-password"
                                                value={resetConfirmPassword}
                                                onChange={(e) => setResetConfirmPassword(e.target.value)}
                                                placeholder="새 비밀번호 확인"
                                                aria-label="새 비밀번호 확인"
                                                className="w-full px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm focus:outline-none focus:border-charcoal"
                                            />
                                            <button
                                                type="button"
                                                disabled={resetLoading}
                                                onClick={handleResetPassword}
                                                className="w-full py-2.5 rounded-xl bg-black text-white text-xs font-bold hover:bg-gray-800 disabled:opacity-40 inline-flex items-center justify-center gap-1.5"
                                            >
                                                {resetLoading && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                                비밀번호 변경하기
                                            </button>
                                        </div>
                                    )}
                                </div>
                            )}

                            <div className="pt-2 border-t border-gray-200/70 text-[11px] text-gray-500 flex flex-wrap items-center gap-x-3 gap-y-1">
                                <span>가입 이메일을 잊으셨나요?</span>
                                <a href="tel:062-224-0801" className="inline-flex items-center gap-1 font-bold text-charcoal hover:text-accent">
                                    <Phone className="w-3 h-3 text-accent" /> 고객센터 062-224-0801
                                </a>
                                <Link
                                    href={`/inquiry?subject=${encodeURIComponent('[계정 확인 요청] 성함/연락처: ')}`}
                                    className="underline font-bold text-charcoal hover:text-accent"
                                >
                                    1:1 문의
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
