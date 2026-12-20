"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, CheckCircle2, Building2, User, Phone, Mail, MessageSquare } from 'lucide-react';
import { createInquiry } from '@/app/actions/inquiry';
import { getMyAccountInfo } from '@/app/actions/user';
import { trackGaEvent } from '@/lib/analytics';
import { useFocusTrap } from '@/hooks/useFocusTrap';

interface ArtistInquiryModalProps {
    isOpen: boolean;
    onClose: () => void;
    artistId?: string;
    artistName: string;
}

const ArtistInquiryModal = ({ isOpen, onClose, artistId, artistName }: ArtistInquiryModalProps) => {
    const { data: session, status: authStatus } = useSession();
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        organization: '',
        message: '',
        type: 'general'
    });
    const [agreedPrivacy, setAgreedPrivacy] = useState(false);
    const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
    const [errorMessage, setErrorMessage] = useState('');

    const sessionUserKey = `${session?.user?.name || ''}|${session?.user?.email || ''}`;
    const [syncedUserKey, setSyncedUserKey] = useState('');
    if (session?.user && syncedUserKey !== sessionUserKey) {
        setSyncedUserKey(sessionUserKey);
        setFormData((prev) => ({
            ...prev,
            name: prev.name || session.user?.name || '',
            email: prev.email || session.user?.email || '',
        }));
    }

    const [prevOpen, setPrevOpen] = useState(isOpen);
    if (prevOpen !== isOpen) {
        setPrevOpen(isOpen);
        if (isOpen && (status === 'success' || status === 'error')) {
            setStatus('idle');
            setErrorMessage('');
            if (status === 'success') {
                setAgreedPrivacy(false);
                setFormData((prev) => ({ ...prev, message: '' }));
            }
        }
    }

    useEffect(() => {
        if (!isOpen || authStatus !== 'authenticated') return;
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
    }, [isOpen, authStatus]);

    const handleDismiss = () => {
        if (status === 'success') {
            setStatus('idle');
            setAgreedPrivacy(false);
            setFormData((prev) => ({ ...prev, message: '' }));
        }
        onClose();
    };

    const dialogRef = useFocusTrap<HTMLDivElement>(isOpen, handleDismiss);

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!agreedPrivacy) {
            setStatus('error');
            setErrorMessage('개인정보 수집 및 이용에 동의해 주세요.');
            return;
        }
        setStatus('submitting');
        setErrorMessage('');

        const finalMessage = `[작가 문의: ${artistName}] ${formData.message}`;

        const result = await createInquiry({
            ...formData,
            artist_id: artistId,
            message: finalMessage,
            type: 'general'
        });

        if (result.success) {
            trackGaEvent('generate_lead', {
                lead_source: 'artist_inquiry_modal',
                artist_id: artistId || '',
            });
            setStatus('success');
        } else {
            setStatus('error');
            setErrorMessage(result.error || '문의 접수 중 오류가 발생했습니다. 잠시 후 다시 시도해 주세요.');
        }
    };

    const handleFinishClose = () => {
        onClose();
        setStatus('idle');
        setAgreedPrivacy(false);
        setFormData((prev) => ({ ...prev, message: '' }));
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={handleDismiss}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9998]"
                    />

                    <motion.div
                        ref={dialogRef}
                        tabIndex={-1}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="artist-inquiry-title"
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="fixed left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 w-[calc(100%-2rem)] max-w-xl max-h-[90dvh] overflow-y-auto overscroll-contain bg-white rounded-[32px] sm:rounded-[40px] shadow-2xl z-[9999]"
                    >
                        {status === 'success' ? (
                            <div className="p-10 sm:p-12 text-center flex flex-col items-center space-y-6">
                                <motion.div
                                    initial={{ scale: 0 }}
                                    animate={{ scale: 1 }}
                                    transition={{ type: 'spring', damping: 12 }}
                                    className="w-24 h-24 bg-green-50 text-green-500 rounded-full flex items-center justify-center"
                                >
                                    <CheckCircle2 className="w-12 h-12" />
                                </motion.div>
                                <h3 className="text-2xl sm:text-3xl font-bold tracking-tight">문의가 정상 접수되었습니다</h3>
                                <p className="text-gray-600 text-sm sm:text-base leading-relaxed">
                                    담당 큐레이터가 확인 후 <br />
                                    영업일 기준 24시간 이내에 연락드리겠습니다.
                                </p>
                                <button
                                    type="button"
                                    onClick={handleFinishClose}
                                    className="px-8 py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                                >
                                    확인
                                </button>
                            </div>
                        ) : (
                            <div className="relative">
                                <div className="bg-[#fafafa] px-6 sm:px-10 py-8 sm:py-10 border-b border-gray-100">
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        className="absolute top-6 right-6 sm:top-8 sm:right-8 text-gray-600 hover:text-black transition-colors p-1"
                                        title="닫기"
                                        aria-label="닫기"
                                    >
                                        <X className="w-6 h-6" />
                                    </button>
                                    <span className="text-xs font-black tracking-[0.25em] text-gray-600 uppercase mb-3 block">
                                        작가 문의
                                    </span>
                                    <h2 id="artist-inquiry-title" className="text-3xl sm:text-4xl font-black tracking-tighter text-black mb-2">
                                        작가 협업/섭외 문의
                                    </h2>
                                    <p className="text-gray-600 font-light text-sm">
                                        대상 작가: <span className="text-black font-medium">{artistName}</span>
                                    </p>
                                </div>

                                <form onSubmit={handleSubmit} className="p-6 sm:p-10 space-y-5">
                                    {status === 'error' && errorMessage && (
                                        <div role="alert" className="p-4 bg-red-50 border border-red-100 rounded-2xl text-xs font-semibold text-red-600">
                                            {errorMessage}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <label htmlFor="artist-inq-name" className="text-xs font-black tracking-widest text-gray-600 uppercase ml-2">성함</label>
                                            <div className="relative">
                                                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                                <input
                                                    id="artist-inq-name"
                                                    required
                                                    type="text"
                                                    value={formData.name}
                                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                                    placeholder="홍길동"
                                                    className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-black transition-all"
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <label htmlFor="artist-inq-phone" className="text-xs font-black tracking-widest text-gray-600 uppercase ml-2">연락처</label>
                                            <div className="relative">
                                                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                                <input
                                                    id="artist-inq-phone"
                                                    required
                                                    type="tel"
                                                    value={formData.phone}
                                                    onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                                    placeholder="010-0000-0000"
                                                    className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-black transition-all"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label htmlFor="artist-inq-email" className="text-xs font-black tracking-widest text-gray-600 uppercase ml-2">이메일</label>
                                        <div className="relative">
                                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                            <input
                                                id="artist-inq-email"
                                                required
                                                type="email"
                                                value={formData.email}
                                                onChange={e => setFormData({ ...formData, email: e.target.value })}
                                                placeholder="example@company.com"
                                                className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-black transition-all"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label htmlFor="artist-inq-org" className="text-xs font-black tracking-widest text-gray-600 uppercase ml-2">기업/단체명 (선택)</label>
                                        <div className="relative">
                                            <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                            <input
                                                id="artist-inq-org"
                                                type="text"
                                                value={formData.organization}
                                                onChange={e => setFormData({ ...formData, organization: e.target.value })}
                                                placeholder="소속 기업 또는 기관명"
                                                className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-black transition-all"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label htmlFor="artist-inq-message" className="text-xs font-black tracking-widest text-gray-600 uppercase ml-2">문의 메시지</label>
                                        <div className="relative">
                                            <MessageSquare className="absolute left-4 top-5 w-4 h-4 text-gray-500" />
                                            <textarea
                                                id="artist-inq-message"
                                                required
                                                rows={3}
                                                value={formData.message}
                                                onChange={e => setFormData({ ...formData, message: e.target.value })}
                                                placeholder="전시 제안, 협업 요청 등 구체적인 내용을 적어주세요."
                                                className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-black transition-all resize-none"
                                            />
                                        </div>
                                    </div>

                                    <label className="flex items-start gap-2.5 text-xs text-gray-600 cursor-pointer pt-1">
                                        <input
                                            type="checkbox"
                                            checked={agreedPrivacy}
                                            onChange={(e) => setAgreedPrivacy(e.target.checked)}
                                            className="mt-0.5 w-4 h-4 rounded border-gray-300"
                                        />
                                        <span>
                                            상담 회신을 위해{' '}
                                            <Link href="/privacy" target="_blank" className="underline font-bold text-charcoal">
                                                개인정보처리방침
                                            </Link>
                                            에 따른 개인정보 수집·이용에 동의합니다. (필수)
                                        </span>
                                    </label>

                                    <button
                                        disabled={status === 'submitting' || !agreedPrivacy}
                                        type="submit"
                                        className="w-full py-4 sm:py-5 bg-black text-white rounded-2xl font-black text-sm hover:bg-gray-800 disabled:bg-gray-300 transition-all flex items-center justify-center gap-2"
                                    >
                                        {status === 'submitting' ? (
                                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        ) : (
                                            <>
                                                <Send className="w-4 h-4" /> 문의 보내기
                                            </>
                                        )}
                                    </button>
                                </form>
                            </div>
                        )}
                    </motion.div>
                </>
            )}
        </AnimatePresence>
    );
};

export default ArtistInquiryModal;
