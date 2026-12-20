'use client';

import { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import Link from 'next/link';
import { motion } from 'framer-motion';
import { Send, CheckCircle2, User, Phone, Mail, MessageSquare, ChevronDown, Building2, Clock } from 'lucide-react';
import { createInquiry } from '@/app/actions/inquiry';
import { trackGaEvent } from '@/lib/analytics';
import { getMyAccountInfo } from '@/app/actions/user';
import { RevealSection } from '@/components/home/AnimatedHome';

type InquiryUiType = 'purchase' | 'rental' | 'logistics' | 'general';

interface IInquiryForm {
    name: string;
    email: string;
    phone: string;
    organization: string;
    type: InquiryUiType;
    message: string;
}

function InquiryFormContent() {
    const searchParams = useSearchParams();
    const { data: session } = useSession();

    const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
    const [errorMessage, setErrorMessage] = useState('');
    const [agreedPrivacy, setAgreedPrivacy] = useState(false);

    const [formData, setFormData] = useState<IInquiryForm>(() => {
        const rawType = searchParams.get('type');
        const initialType: InquiryUiType =
            rawType === 'purchase' || rawType === 'rental' || rawType === 'logistics'
                ? rawType
                : 'general';
        const items = searchParams.get('items');
        const subject = searchParams.get('subject');
        let initialMessage = '';
        if (items) {
            initialMessage = `[관심 작품 일괄 상담 요청]\n대상 작품: ${items}\n\n원하시는 이용 방식(렌탈/구매), 설치 공간 및 희망 일정을 적어주시면 맞춤 안내해 드립니다.\n`;
        } else if (subject) {
            initialMessage = `${subject}\n\n`;
        }
        return {
            name: '',
            email: '',
            phone: '',
            organization: '',
            type: initialType,
            message: initialMessage,
        };
    });

    // 로그인 회원 저장된 연락처·성함·이메일 자동 채움
    useEffect(() => {
        if (!session?.user?.id) return;
        let active = true;
        getMyAccountInfo()
            .then((res) => {
                if (!active || !res.success || !res.user) return;
                const u = res.user;
                setFormData((prev) => ({
                    ...prev,
                    name: prev.name || u.name || '',
                    email: prev.email || u.email || '',
                    phone: prev.phone || u.phone || '',
                }));
            })
            .catch(() => {});
        return () => {
            active = false;
        };
    }, [session?.user?.id]);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setErrorMessage('');
        if (!agreedPrivacy) {
            setErrorMessage('개인정보 수집 및 이용에 동의해 주세요.');
            setStatus('error');
            return;
        }
        setStatus('submitting');

        const apiType: 'purchase' | 'rental' | 'general' =
            formData.type === 'logistics' ? 'general' : formData.type;
        const finalMessage =
            formData.type === 'logistics'
                ? `[아트물류 문의] ${formData.message}`
                : formData.message;

        const result = await createInquiry({
            name: formData.name,
            email: formData.email,
            phone: formData.phone,
            organization: formData.organization,
            type: apiType,
            message: finalMessage,
        });

        if (result.success) {
            trackGaEvent('generate_lead', {
                lead_source: 'inquiry_page',
                inquiry_type: formData.type,
            });
            setStatus('success');
        } else {
            setStatus('error');
            setErrorMessage(result.error || '신청 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
        }
    };

    const handleNewInquiry = () => {
        setStatus('idle');
        setErrorMessage('');
        setAgreedPrivacy(false);
        setFormData((prev) => ({
            ...prev,
            type: 'general',
            message: '',
        }));
    };

    if (status === 'success') {
        return (
            <main className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 text-center grain">
                <motion.div
                    initial={{ opacity: 0, scale: 0.94 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="max-w-md w-full bg-white rounded-[36px] p-10 border border-gray-100 shadow-xl space-y-6"
                >
                    <div className="w-20 h-20 bg-charcoal text-accent rounded-full flex items-center justify-center mx-auto shadow-lg">
                        <CheckCircle2 className="w-9 h-9" />
                    </div>
                    <h1 className="text-3xl font-serif text-charcoal">
                        문의가 정상 접수되었습니다
                    </h1>
                    <p className="text-gray-600 text-sm sm:text-base leading-relaxed">
                        보내주신 소중한 문의 내용을 담당 큐레이터가 확인 후<br />
                        영업일 기준 24시간 이내에 연락드리겠습니다.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                        {session?.user?.id ? (
                            <Link
                                href="/mypage#inquiries"
                                className="flex-1 py-3.5 bg-charcoal text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                            >
                                마이페이지 문의 내역 보기
                            </Link>
                        ) : (
                            <Link
                                href="/"
                                className="flex-1 py-3.5 bg-charcoal text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                            >
                                홈으로 돌아가기
                            </Link>
                        )}
                        <button
                            type="button"
                            onClick={handleNewInquiry}
                            className="flex-1 py-3.5 border border-gray-200 text-charcoal rounded-full text-sm font-bold hover:border-black transition-colors"
                        >
                            추가 문의 작성
                        </button>
                    </div>
                </motion.div>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-surface grain">
            {/* Header Section */}
            <header className="pt-10 lg:pt-14 pb-12 px-6 lg:px-12 relative overflow-hidden">
                <div className="max-w-5xl mx-auto text-center relative z-10">
                    <RevealSection>
                        <span className="text-xs sm:text-sm font-black tracking-[0.25em] text-accent uppercase mb-3 block">
                            1:1 맞춤 상담
                        </span>
                    </RevealSection>
                    <RevealSection delay={0.15}>
                        <h1 className="text-4xl sm:text-6xl font-serif font-light tracking-tight text-charcoal mb-5">
                            문의하기
                        </h1>
                    </RevealSection>
                    <RevealSection delay={0.3}>
                        <p className="max-w-2xl mx-auto text-base sm:text-lg text-gray-600 leading-relaxed">
                            작품 구매·렌탈, 기업 공간 큐레이션, 아트물류 및 전시 협업까지<br className="hidden sm:block" />
                            무엇이든 편하게 남겨주시면 전담 담당자가 빠르게 안내해 드립니다.
                        </p>
                    </RevealSection>

                    {/* 직접 연락처 요약 바 */}
                    <div className="mt-8 inline-flex flex-wrap items-center justify-center gap-x-6 gap-y-2 px-6 py-3 rounded-2xl bg-white/90 border border-black/5 shadow-sm text-xs sm:text-sm text-gray-700">
                        <a href="tel:062-224-0801" className="inline-flex items-center gap-1.5 font-bold text-charcoal hover:text-accent transition-colors">
                            <Phone className="w-4 h-4 text-accent" />
                            대표 전화 062-224-0801
                        </a>
                        <span className="hidden sm:inline text-gray-300">|</span>
                        <span className="inline-flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-accent" />
                            평일 10:00 ~ 18:00 (점심 12:00 ~ 13:00)
                        </span>
                        <span className="hidden sm:inline text-gray-300">|</span>
                        <a href="mailto:artrental09@naver.com" className="inline-flex items-center gap-1.5 hover:text-accent transition-colors">
                            <Mail className="w-4 h-4 text-accent" />
                            artrental09@naver.com
                        </a>
                    </div>
                </div>
            </header>

            {/* Form Section */}
            <section className="px-6 lg:px-12 py-14 sm:py-20 bg-white">
                <div className="max-w-3xl mx-auto">
                    <form onSubmit={handleSubmit} className="space-y-8">
                        {status === 'error' && errorMessage && (
                            <div role="alert" className="p-4 bg-red-50 text-red-600 text-sm font-semibold rounded-2xl border border-red-100">
                                {errorMessage}
                            </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label htmlFor="name" className="text-xs font-bold text-gray-700 mb-2 block">
                                    성함 <span className="text-accent">*</span>
                                </label>
                                <div className="relative">
                                    <User className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        id="name"
                                        required
                                        type="text"
                                        autoComplete="name"
                                        value={formData.name}
                                        onChange={e => setFormData({ ...formData, name: e.target.value })}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-3.5 pl-10 pr-4 text-sm focus:bg-white focus:outline-none focus:border-charcoal transition-all"
                                        placeholder="홍길동"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="phone" className="text-xs font-bold text-gray-700 mb-2 block">
                                    연락처 <span className="text-accent">*</span>
                                </label>
                                <div className="relative">
                                    <Phone className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        id="phone"
                                        required
                                        type="tel"
                                        autoComplete="tel"
                                        inputMode="tel"
                                        value={formData.phone}
                                        onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-3.5 pl-10 pr-4 text-sm focus:bg-white focus:outline-none focus:border-charcoal transition-all"
                                        placeholder="010-0000-0000"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="email" className="text-xs font-bold text-gray-700 mb-2 block">
                                    이메일 <span className="text-accent">*</span>
                                </label>
                                <div className="relative">
                                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        id="email"
                                        required
                                        type="email"
                                        autoComplete="email"
                                        inputMode="email"
                                        value={formData.email}
                                        onChange={e => setFormData({ ...formData, email: e.target.value })}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-3.5 pl-10 pr-4 text-sm focus:bg-white focus:outline-none focus:border-charcoal transition-all"
                                        placeholder="email@example.com"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="organization" className="text-xs font-bold text-gray-700 mb-2 block">
                                    기업 · 기관명 (선택)
                                </label>
                                <div className="relative">
                                    <Building2 className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                                    <input
                                        id="organization"
                                        type="text"
                                        autoComplete="organization"
                                        value={formData.organization}
                                        onChange={e => setFormData({ ...formData, organization: e.target.value })}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-3.5 pl-10 pr-4 text-sm focus:bg-white focus:outline-none focus:border-charcoal transition-all"
                                        placeholder="소속 기업, 병원, 관공서, 갤러리 등"
                                    />
                                </div>
                            </div>
                        </div>

                        <div>
                            <label htmlFor="type" className="text-xs font-bold text-gray-700 mb-2 block">
                                문의 유형 <span className="text-accent">*</span>
                            </label>
                            <div className="relative">
                                <ChevronDown className="absolute right-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 pointer-events-none" />
                                <select
                                    id="type"
                                    title="문의 유형 선택"
                                    value={formData.type}
                                    onChange={e => setFormData({ ...formData, type: e.target.value as InquiryUiType })}
                                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-3.5 px-4 pr-10 text-sm font-bold focus:bg-white focus:outline-none focus:border-charcoal transition-all appearance-none cursor-pointer"
                                >
                                    <option value="general">일반 · 전시 협업 문의</option>
                                    <option value="rental">작품 렌탈 문의 (개인 · 기업)</option>
                                    <option value="purchase">작품 소장 · 구매 문의</option>
                                    <option value="logistics">아트물류 · 전시 운송/설치 문의</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label htmlFor="message" className="text-xs font-bold text-gray-700 mb-2 block">
                                상세 문의 내용
                            </label>
                            <div className="relative">
                                <MessageSquare className="absolute left-3.5 top-4 w-4 h-4 text-gray-400" />
                                <textarea
                                    id="message"
                                    rows={6}
                                    value={formData.message}
                                    onChange={e => setFormData({ ...formData, message: e.target.value })}
                                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-3.5 pl-10 pr-4 text-sm focus:bg-white focus:outline-none focus:border-charcoal transition-all resize-y"
                                    placeholder="공간 크기, 원하시는 작품 분위기, 예산, 희망 일정 등을 자유롭게 남겨주세요."
                                />
                            </div>
                        </div>

                        {/* 개인정보 수집·이용 동의 (필수) */}
                        <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200">
                            <label className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={agreedPrivacy}
                                    onChange={(e) => setAgreedPrivacy(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 rounded border-gray-300 text-black focus:ring-black"
                                />
                                <span>
                                    상담 접수 및 회신을 위해{' '}
                                    <Link href="/privacy" target="_blank" className="underline font-bold text-charcoal">
                                        개인정보처리방침
                                    </Link>
                                    에 따라 성함·연락처·이메일 수집 및 이용에 동의합니다. <strong className="text-accent">(필수)</strong>
                                </span>
                            </label>
                        </div>

                        <div className="pt-2 text-center space-y-4">
                            <button
                                type="submit"
                                disabled={status === 'submitting' || !agreedPrivacy}
                                className="w-full sm:w-auto inline-flex items-center justify-center gap-3 px-14 py-4.5 bg-charcoal text-white rounded-full text-sm font-black hover:bg-accent hover:text-charcoal transition-all shadow-xl shadow-charcoal/15 disabled:bg-gray-300 disabled:cursor-not-allowed"
                            >
                                {status === 'submitting' ? '전송 중...' : (
                                    <>
                                        문의 접수하기 <Send className="w-4 h-4" />
                                    </>
                                )}
                            </button>
                            {!agreedPrivacy && status !== 'submitting' && (
                                <p className="text-xs text-gray-600 text-center">
                                    상담 접수를 위해 개인정보 수집 및 이용에 동의해 주세요.
                                </p>
                            )}
                            <p className="text-xs text-gray-500 font-medium">
                                영업일 기준 24시간 이내에 전담 큐레이터가 답변드립니다.
                            </p>
                        </div>
                    </form>
                </div>
            </section>
        </main>
    );
}

export default function InquiryPage() {
    return (
        <Suspense fallback={<div className="min-h-screen flex items-center justify-center text-sm text-gray-500">불러오는 중...</div>}>
            <InquiryFormContent />
        </Suspense>
    );
}
