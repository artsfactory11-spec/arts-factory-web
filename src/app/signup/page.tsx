'use client';

import { useState, useEffect, Suspense } from 'react';
import { motion } from 'framer-motion';
import { registerUser } from '@/app/actions/user';
import {
    sendSignupVerificationCode,
    verifySignupVerificationCode,
} from '@/app/actions/email-auth';
import { signIn, useSession } from 'next-auth/react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
    User,
    Mail,
    Lock,
    ArrowRight,
    CheckCircle2,
    Eye,
    EyeOff,
    ShieldCheck,
    Loader2,
} from 'lucide-react';
import SocialLoginButtons from '@/components/auth/SocialLoginButtons';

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

    // 이메일 인증 상태
    const [email, setEmail] = useState('');
    const [otpCode, setOtpCode] = useState('');
    const [codeSent, setCodeSent] = useState(false);
    const [emailVerified, setEmailVerified] = useState(false);
    const [sendingCode, setSendingCode] = useState(false);
    const [verifyingCode, setVerifyingCode] = useState(false);
    const [otpNotice, setOtpNotice] = useState('');
    const [cooldown, setCooldown] = useState(0);

    const rawCallback = searchParams.get('callbackUrl');
    const safeCallback = getSafeCallbackUrl(rawCallback, '/');
    const loginHref = rawCallback
        ? `/login?callbackUrl=${encodeURIComponent(safeCallback)}`
        : '/login';

    useEffect(() => {
        if (!success && authStatus === 'authenticated' && session?.user?.id) {
            const target = getSafeCallbackUrl(rawCallback, '/mypage');
            if (session.user.needsTermsAgreement) {
                router.replace(`/signup/complete?callbackUrl=${encodeURIComponent(target)}`);
            } else {
                router.replace(target);
            }
        }
    }, [success, authStatus, session?.user?.id, session?.user?.needsTermsAgreement, rawCallback, router]);

    useEffect(() => {
        if (cooldown <= 0) return;
        const timer = setInterval(() => {
            setCooldown((prev) => (prev > 1 ? prev - 1 : 0));
        }, 1000);
        return () => clearInterval(timer);
    }, [cooldown]);

    const handleEmailChange = (value: string) => {
        setEmail(value);
        if (emailVerified || codeSent) {
            setEmailVerified(false);
            setCodeSent(false);
            setOtpCode('');
            setOtpNotice('');
        }
    };

    const handleSendCode = async () => {
        setError('');
        setOtpNotice('');
        const trimmed = email.trim();
        if (!trimmed) {
            setError('먼저 이메일 주소를 입력해 주세요.');
            return;
        }

        setSendingCode(true);
        try {
            const res = await sendSignupVerificationCode(trimmed);
            if (res.success) {
                setCodeSent(true);
                setEmailVerified(false);
                setOtpCode('');
                setCooldown(res.cooldownSec ?? 60);
                setOtpNotice('6자리 인증코드가 발송되었습니다. 메일함(스팸함 포함)을 확인해 주세요.');
            } else {
                setError(res.error || '인증코드 발송에 실패했습니다.');
            }
        } catch {
            setError('인증코드 발송 중 오류가 발생했습니다.');
        } finally {
            setSendingCode(false);
        }
    };

    const handleVerifyCode = async () => {
        setError('');
        setOtpNotice('');
        const cleanCode = otpCode.trim();
        if (!/^\d{6}$/.test(cleanCode)) {
            setError('6자리 숫자 인증코드를 입력해 주세요.');
            return;
        }

        setVerifyingCode(true);
        try {
            const res = await verifySignupVerificationCode(email.trim(), cleanCode);
            if (res.success) {
                setEmailVerified(true);
                setOtpNotice('이메일 인증이 완료되었습니다.');
            } else {
                setError(res.error || '인증코드가 일치하지 않습니다.');
            }
        } catch {
            setError('인증코드 확인 중 오류가 발생했습니다.');
        } finally {
            setVerifyingCode(false);
        }
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        setError('');

        const formData = new FormData(e.currentTarget);
        const name = (formData.get('name') as string) || '';
        const password = (formData.get('password') as string) || '';
        const confirmPassword = (formData.get('confirmPassword') as string) || '';

        if (!emailVerified) {
            setError('이메일 인증을 먼저 완료해 주세요.');
            return;
        }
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
        const res = await registerUser({
            name,
            email: email.trim(),
            password,
            agreedTerms,
            agreedPrivacy,
        });
        if (res.success) {
            const signInRes = await signIn('credentials', {
                email: email.trim(),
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
                    <SocialLoginButtons callbackUrl={safeCallback} mode="signup" />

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

                            {/* 이메일 + 6자리 인증코드 발송 */}
                            <div className="group relative space-y-3">
                                <div className="flex items-center justify-between ml-1">
                                    <label
                                        htmlFor="signup-email"
                                        className="text-xs font-bold text-gray-600"
                                    >
                                        이메일 주소
                                    </label>
                                    {emailVerified && (
                                        <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full border border-emerald-200">
                                            <ShieldCheck className="w-3.5 h-3.5" /> 인증 완료
                                        </span>
                                    )}
                                </div>
                                <div className="flex items-end gap-2">
                                    <div className="relative flex-1 min-w-0">
                                        <Mail className="absolute left-0 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                        <input
                                            id="signup-email"
                                            required
                                            name="email"
                                            type="email"
                                            autoComplete="email"
                                            inputMode="email"
                                            value={email}
                                            onChange={(e) => handleEmailChange(e.target.value)}
                                            className="w-full bg-transparent border-b border-gray-200 py-3 pl-8 text-base focus:outline-none focus:border-charcoal transition-all"
                                            placeholder="email@example.com"
                                        />
                                    </div>
                                    <button
                                        type="button"
                                        disabled={sendingCode || cooldown > 0 || emailVerified}
                                        onClick={handleSendCode}
                                        className="shrink-0 px-3.5 py-2.5 rounded-xl bg-charcoal text-white text-xs font-bold hover:bg-accent hover:text-charcoal transition-colors disabled:opacity-40 whitespace-nowrap inline-flex items-center gap-1.5"
                                    >
                                        {sendingCode && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                        {emailVerified
                                            ? '인증됨'
                                            : cooldown > 0
                                              ? `재발송 (${cooldown}s)`
                                              : codeSent
                                                ? '재발송'
                                                : '인증코드 발송'}
                                    </button>
                                </div>

                                {otpNotice && (
                                    <p
                                        className={`text-xs font-medium px-3 py-2 rounded-xl ${
                                            emailVerified
                                                ? 'bg-emerald-50 text-emerald-700 border border-emerald-100'
                                                : 'bg-[#F4F1EE] text-[#9e7c38] border border-[#C5A059]/30'
                                        }`}
                                    >
                                        {otpNotice}
                                    </p>
                                )}

                                {codeSent && !emailVerified && (
                                    <div className="flex items-center gap-2 p-3 rounded-2xl bg-gray-50 border border-gray-100">
                                        <input
                                            id="signup-otp"
                                            type="text"
                                            inputMode="numeric"
                                            autoComplete="one-time-code"
                                            maxLength={6}
                                            value={otpCode}
                                            onChange={(e) =>
                                                setOtpCode(e.target.value.replace(/\D/g, '').slice(0, 6))
                                            }
                                            placeholder="6자리 숫자 입력"
                                            aria-label="이메일 인증코드 6자리"
                                            className="flex-1 min-w-0 bg-white border border-gray-200 rounded-xl px-3.5 py-2.5 text-base font-bold tracking-[0.25em] text-center tabular-nums focus:outline-none focus:border-charcoal"
                                        />
                                        <button
                                            type="button"
                                            disabled={verifyingCode || otpCode.length !== 6}
                                            onClick={handleVerifyCode}
                                            className="shrink-0 px-4 py-2.5 rounded-xl bg-black text-white text-xs font-bold hover:bg-gray-800 transition-colors disabled:opacity-40 whitespace-nowrap inline-flex items-center gap-1.5"
                                        >
                                            {verifyingCode && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                            인증 확인
                                        </button>
                                    </div>
                                )}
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
                                disabled={loading || !emailVerified}
                                className="w-full flex items-center justify-center gap-2 py-4.5 bg-charcoal text-white rounded-full text-sm font-black hover:bg-accent hover:text-charcoal transition-colors shadow-xl shadow-charcoal/10 disabled:bg-gray-300 disabled:text-gray-500"
                            >
                                {loading ? '계정 생성 중...' : (
                                    <>계정 생성하고 시작하기 <ArrowRight className="w-4 h-4" /></>
                                )}
                            </button>
                            {!emailVerified && (
                                <p className="text-[11px] text-center text-gray-500 mt-2.5">
                                    이메일 주소 옆 [인증코드 발송]을 눌러 인증을 완료하시면 가입 버튼이 활성화됩니다.
                                </p>
                            )}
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
