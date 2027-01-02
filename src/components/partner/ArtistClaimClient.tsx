'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { getProviders, signIn, signOut } from 'next-auth/react';
import {
    CheckCircle2,
    Loader2,
    LogOut,
    Mail,
    Lock,
    Phone,
    ShieldCheck,
    Sparkles,
    User as UserIcon,
} from 'lucide-react';
import {
    claimArtistWithCurrentSession,
    claimArtistWithEmailPassword,
    type ArtistClaimPreview,
} from '@/app/actions/artist-claim';

const PROVIDER_ORDER = ['kakao', 'naver', 'google'] as const;
type SocialId = (typeof PROVIDER_ORDER)[number];

interface SessionInfo {
    id: string;
    name: string;
    email: string;
    role: string;
}

interface ArtistClaimClientProps {
    token: string;
    preview: ArtistClaimPreview;
    sessionUser: SessionInfo | null;
}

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

const SOCIAL_META: Record<SocialId, { label: string; className: string; icon: React.ReactNode }> = {
    kakao: {
        label: '카카오로 간편 연결하기',
        className: 'bg-[#FEE500] hover:bg-[#F5DC00] text-[#191919] border border-[#FEE500]',
        icon: <KakaoIcon />,
    },
    naver: {
        label: '네이버로 간편 연결하기',
        className: 'bg-[#03C75A] hover:bg-[#02B351] text-white border border-[#03C75A]',
        icon: <NaverIcon />,
    },
    google: {
        label: 'Google로 간편 연결하기',
        className: 'bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 hover:border-gray-300',
        icon: <GoogleIcon />,
    },
};

export default function ArtistClaimClient({
    token,
    preview,
    sessionUser,
}: ArtistClaimClientProps) {
    const router = useRouter();
    const [tab, setTab] = useState<'social' | 'email'>('social');
    const [activeProviders, setActiveProviders] = useState<SocialId[]>([]);
    const [socialPending, setSocialPending] = useState<SocialId | null>(null);

    const [agreedTerms, setAgreedTerms] = useState(true);
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [passwordConfirm, setPasswordConfirm] = useState('');
    const [phone, setPhone] = useState('');

    const [submitting, setSubmitting] = useState(false);
    const [error, setError] = useState('');
    const [doneInfo, setDoneInfo] = useState<{
        artistName: string;
        email: string;
        via: 'social' | 'email';
    } | null>(null);

    useEffect(() => {
        let active = true;
        getProviders()
            .then((providers) => {
                if (!active || !providers) return;
                const enabled = PROVIDER_ORDER.filter((id) => Boolean(providers[id]));
                setActiveProviders(enabled);
                if (enabled.length === 0) {
                    setTab('email');
                }
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, []);

    const handleSocialStart = async (provider: SocialId) => {
        setError('');
        setSocialPending(provider);
        try {
            await signIn(provider, { callbackUrl: `/partner/claim/${token}` });
        } catch {
            setSocialPending(null);
            setError('소셜 로그인 연결 중 오류가 발생했습니다. 다시 시도해 주세요.');
        }
    };

    const handleClaimWithSession = async () => {
        setError('');
        if (!agreedTerms) {
            setError('서비스 이용약관 및 개인정보처리방침에 동의해 주세요.');
            return;
        }
        setSubmitting(true);
        const res = await claimArtistWithCurrentSession(token, agreedTerms);
        setSubmitting(false);

        if (!res.success) {
            setError(res.error || '계정 연결에 실패했습니다.');
            return;
        }

        if (!res.alreadyLinked) {
            await signOut({ redirect: false });
        }
        setDoneInfo({
            artistName: res.artistName || preview.name,
            email: res.email || sessionUser?.email || '',
            via: 'social',
        });
    };

    const handleClaimWithEmail = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!agreedTerms) {
            setError('서비스 이용약관 및 개인정보처리방침에 동의해 주세요.');
            return;
        }
        if (password.length < 8) {
            setError('비밀번호는 최소 8자 이상으로 입력해 주세요.');
            return;
        }
        if (password !== passwordConfirm) {
            setError('비밀번호 확인이 일치하지 않습니다.');
            return;
        }

        setSubmitting(true);
        const res = await claimArtistWithEmailPassword(token, {
            email,
            password,
            phone,
            agreedTerms,
        });

        if (!res.success) {
            setSubmitting(false);
            setError(res.error || '계정 설정에 실패했습니다.');
            return;
        }

        const loginRes = await signIn('credentials', {
            email: res.email || email,
            password,
            redirect: false,
        });
        setSubmitting(false);

        if (loginRes?.ok) {
            router.push('/partner');
            router.refresh();
            return;
        }

        setDoneInfo({
            artistName: res.artistName || preview.name,
            email: res.email || email,
            via: 'email',
        });
    };

    if (doneInfo) {
        return (
            <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-8 sm:p-10 text-center space-y-6">
                <div className="w-16 h-16 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                    <CheckCircle2 className="w-9 h-9" />
                </div>
                <div className="space-y-2">
                    <h2 className="text-2xl font-serif text-charcoal">
                        작가 계정 연결이 완료되었습니다
                    </h2>
                    <p className="text-sm text-gray-600 leading-relaxed">
                        <strong>{doneInfo.artistName}</strong> 작가님의 등록 작품{' '}
                        <strong>{preview.artworkCount}점</strong>과 프로필이{' '}
                        <span className="font-bold text-charcoal">{doneInfo.email}</span> 계정으로
                        안전하게 연결되었습니다.
                    </p>
                </div>
                <Link
                    href="/partner/login?callbackUrl=/partner"
                    className="inline-flex items-center justify-center w-full py-3.5 rounded-2xl bg-charcoal hover:bg-black text-white text-sm font-bold transition-colors"
                >
                    방금 연결한 계정으로 작가 포털 로그인
                </Link>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* 작가 프로필 & 작품 미리보기 */}
            <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-6 sm:p-8 space-y-5">
                <div className="flex items-center gap-4">
                    <div className="w-16 h-16 rounded-2xl overflow-hidden bg-gray-100 border border-gray-200 shrink-0 flex items-center justify-center">
                        {preview.avatar_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                                src={preview.avatar_url}
                                alt={`${preview.name} 작가 프로필`}
                                className="w-full h-full object-cover"
                            />
                        ) : (
                            <UserIcon className="w-7 h-7 text-gray-400" />
                        )}
                    </div>
                    <div className="min-w-0">
                        <span className="inline-flex items-center gap-1 text-[11px] font-black tracking-[0.15em] text-[#9e7c38] uppercase">
                            <Sparkles className="w-3.5 h-3.5" />
                            작가 전용 계정 연결 초대
                        </span>
                        <h1 className="text-xl sm:text-2xl font-serif text-charcoal mt-0.5 truncate">
                            {preview.name} 작가님
                        </h1>
                        <p className="text-xs sm:text-sm text-gray-600 mt-0.5">
                            {preview.artist_specialty || '아트팩토리 등록 작가'} · 등록 작품{' '}
                            <strong className="text-charcoal">{preview.artworkCount}점</strong>
                        </p>
                    </div>
                </div>

                {preview.sampleArtworks.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                        {preview.sampleArtworks.map((art) => (
                            <div
                                key={art._id}
                                className="rounded-2xl overflow-hidden border border-gray-100 bg-gray-50 aspect-square relative group"
                            >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                    src={art.imageUrl}
                                    alt={art.title}
                                    className="w-full h-full object-cover"
                                />
                                <p className="absolute inset-x-0 bottom-0 px-2 py-1 bg-black/55 text-white text-[10px] truncate">
                                    {art.title}
                                </p>
                            </div>
                        ))}
                    </div>
                )}

                <p className="text-xs text-gray-500 bg-[#F7F6F3] rounded-2xl px-4 py-3 leading-relaxed">
                    본인 계정으로 연결하시면 기존 등록 작품 <strong>{preview.artworkCount}점</strong>과
                    작가 페이지 URL이 100% 그대로 유지되며, 직접 작품 등록·수정·정산 확인을 하실 수 있습니다.
                </p>
            </section>

            {/* 연결 진행 카드 */}
            <section className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-6 sm:p-8 space-y-5">
                {error && (
                    <div className="rounded-2xl bg-red-50 border border-red-200 px-4 py-3 text-xs sm:text-sm text-red-700 font-medium">
                        {error}
                    </div>
                )}

                {sessionUser ? (
                    sessionUser.role === 'admin' ? (
                        <div className="space-y-4 text-center py-2">
                            <p className="text-sm text-gray-700 leading-relaxed">
                                현재 관리자 계정(<strong>{sessionUser.email}</strong>)으로 로그인되어
                                있습니다. 작가님 본인 계정으로 연결하려면 먼저 로그아웃해 주세요.
                            </p>
                            <button
                                type="button"
                                onClick={() => signOut({ callbackUrl: `/partner/claim/${token}` })}
                                className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-2xl bg-charcoal text-white text-sm font-bold hover:bg-black transition-colors"
                            >
                                <LogOut className="w-4 h-4" />
                                로그아웃하고 다시 진행
                            </button>
                        </div>
                    ) : (
                        <div className="space-y-5">
                            <div className="rounded-2xl bg-[#FBF9F5] border border-[#C5A059]/30 p-4 space-y-1 text-sm">
                                <p className="text-xs font-bold text-[#9e7c38]">현재 로그인된 계정</p>
                                <p className="font-bold text-charcoal">
                                    {sessionUser.name} · {sessionUser.email}
                                </p>
                                <p className="text-xs text-gray-600 pt-1">
                                    아래 버튼을 누르면 이 계정이{' '}
                                    <strong>{preview.name} 작가님</strong>의 작품{' '}
                                    <strong>{preview.artworkCount}점</strong>과 안전하게 통합·연결됩니다.
                                </p>
                            </div>

                            <label className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={agreedTerms}
                                    onChange={(e) => setAgreedTerms(e.target.checked)}
                                    className="mt-0.5 rounded border-gray-300"
                                />
                                <span>
                                    <Link href="/terms" target="_blank" className="underline font-bold">
                                        서비스 이용약관
                                    </Link>{' '}
                                    및{' '}
                                    <Link href="/privacy" target="_blank" className="underline font-bold">
                                        개인정보처리방침
                                    </Link>
                                    에 동의합니다. (필수)
                                </span>
                            </label>

                            <button
                                type="button"
                                disabled={submitting}
                                onClick={handleClaimWithSession}
                                className="w-full py-3.5 rounded-2xl bg-charcoal hover:bg-black text-white text-sm font-bold transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
                            >
                                {submitting ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <ShieldCheck className="w-4 h-4" />
                                )}
                                내 작가 계정으로 연결 완료하기
                            </button>

                            <button
                                type="button"
                                onClick={() => signOut({ callbackUrl: `/partner/claim/${token}` })}
                                className="w-full py-2 text-xs text-gray-500 hover:text-charcoal underline"
                            >
                                다른 계정으로 연결하기 (로그아웃)
                            </button>
                        </div>
                    )
                ) : (
                    <>
                        <div className="grid grid-cols-2 gap-1.5 bg-gray-100 rounded-2xl p-1 text-xs font-bold">
                            <button
                                type="button"
                                onClick={() => {
                                    setTab('social');
                                    setError('');
                                }}
                                className={`py-2.5 rounded-xl transition-colors ${
                                    tab === 'social'
                                        ? 'bg-white text-charcoal shadow-sm'
                                        : 'text-gray-600 hover:text-charcoal'
                                }`}
                            >
                                소셜 원클릭 연결 (추천)
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setTab('email');
                                    setError('');
                                }}
                                className={`py-2.5 rounded-xl transition-colors ${
                                    tab === 'email'
                                        ? 'bg-white text-charcoal shadow-sm'
                                        : 'text-gray-600 hover:text-charcoal'
                                }`}
                            >
                                이메일·비밀번호 설정
                            </button>
                        </div>

                        {tab === 'social' ? (
                            <div className="space-y-3">
                                <p className="text-xs sm:text-sm text-gray-600 text-center">
                                    평소 사용하시는 계정으로 로그인하시면 한 번의 클릭으로 연결됩니다.
                                </p>
                                {activeProviders.length > 0 ? (
                                    <div className="space-y-2.5">
                                        {activeProviders.map((id) => {
                                            const meta = SOCIAL_META[id];
                                            return (
                                                <button
                                                    key={id}
                                                    type="button"
                                                    disabled={socialPending !== null}
                                                    onClick={() => handleSocialStart(id)}
                                                    className={`w-full py-3.5 px-4 rounded-2xl text-sm font-bold flex items-center justify-center gap-2.5 transition-colors disabled:opacity-60 ${meta.className}`}
                                                >
                                                    {socialPending === id ? (
                                                        <Loader2 className="w-4 h-4 animate-spin" />
                                                    ) : (
                                                        meta.icon
                                                    )}
                                                    {meta.label}
                                                </button>
                                            );
                                        })}
                                    </div>
                                ) : (
                                    <p className="text-xs text-gray-500 text-center py-4">
                                        현재 소셜 로그인이 비활성화되어 있습니다. ‘이메일·비밀번호 설정’ 탭을 이용해 주세요.
                                    </p>
                                )}
                            </div>
                        ) : (
                            <form onSubmit={handleClaimWithEmail} className="space-y-4">
                                <div>
                                    <label htmlFor="claim-email" className="block text-xs font-bold text-gray-700 mb-1.5">
                                        사용할 이메일 주소 (로그인 아이디)
                                    </label>
                                    <div className="relative">
                                        <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            id="claim-email"
                                            type="email"
                                            required
                                            value={email}
                                            onChange={(e) => setEmail(e.target.value)}
                                            placeholder="name@example.com"
                                            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-black"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="claim-pw" className="block text-xs font-bold text-gray-700 mb-1.5">
                                        새 비밀번호 (8자 이상)
                                    </label>
                                    <div className="relative">
                                        <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            id="claim-pw"
                                            type="password"
                                            required
                                            minLength={8}
                                            value={password}
                                            onChange={(e) => setPassword(e.target.value)}
                                            placeholder="최소 8자 이상 입력"
                                            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-black"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="claim-pw2" className="block text-xs font-bold text-gray-700 mb-1.5">
                                        비밀번호 확인
                                    </label>
                                    <div className="relative">
                                        <Lock className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            id="claim-pw2"
                                            type="password"
                                            required
                                            minLength={8}
                                            value={passwordConfirm}
                                            onChange={(e) => setPasswordConfirm(e.target.value)}
                                            placeholder="비밀번호를 한 번 더 입력"
                                            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-black"
                                        />
                                    </div>
                                </div>
                                <div>
                                    <label htmlFor="claim-phone" className="block text-xs font-bold text-gray-700 mb-1.5">
                                        연락처 (선택)
                                    </label>
                                    <div className="relative">
                                        <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                        <input
                                            id="claim-phone"
                                            type="tel"
                                            value={phone}
                                            onChange={(e) => setPhone(e.target.value)}
                                            placeholder="010-0000-0000"
                                            className="w-full pl-10 pr-4 py-3 rounded-xl border border-gray-200 text-sm focus:outline-none focus:border-black"
                                        />
                                    </div>
                                </div>

                                <label className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-700 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={agreedTerms}
                                        onChange={(e) => setAgreedTerms(e.target.checked)}
                                        className="mt-0.5 rounded border-gray-300"
                                    />
                                    <span>
                                        <Link href="/terms" target="_blank" className="underline font-bold">
                                            서비스 이용약관
                                        </Link>{' '}
                                        및{' '}
                                        <Link href="/privacy" target="_blank" className="underline font-bold">
                                            개인정보처리방침
                                        </Link>
                                        에 동의합니다. (필수)
                                    </span>
                                </label>

                                <button
                                    type="submit"
                                    disabled={submitting}
                                    className="w-full py-3.5 rounded-2xl bg-charcoal hover:bg-black text-white text-sm font-bold transition-colors disabled:opacity-50 inline-flex items-center justify-center gap-2"
                                >
                                    {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                                    계정 설정 완료하고 작가 포털 이동
                                </button>
                            </form>
                        )}
                    </>
                )}
            </section>
        </div>
    );
}
