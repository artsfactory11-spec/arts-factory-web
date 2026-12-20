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

interface InquiryModalProps {
    isOpen: boolean;
    onClose: () => void;
    artwork: {
        id: string;
        title: string;
        artist: string;
    };
    defaultType: 'purchase' | 'rental';
}

const InquiryModal = ({ isOpen, onClose, artwork, defaultType }: InquiryModalProps) => {
    const { data: session, status: authStatus } = useSession();
    const [formData, setFormData] = useState({
        name: '',
        email: '',
        phone: '',
        organization: '',
        message: '',
        type: defaultType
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

    // defaultType 또는 모달 오픈 변경 시 모달 유형 동기화 (구매/대여 전환 및 완료 후 재오픈 버그 수정)
    const syncKey = `${isOpen}-${defaultType}`;
    const [prevSyncKey, setPrevSyncKey] = useState(syncKey);
    if (prevSyncKey !== syncKey) {
        setPrevSyncKey(syncKey);
        if (isOpen) {
            setFormData((prev) => ({
                ...prev,
                type: defaultType,
                message: status === 'success' ? '' : prev.message,
            }));
            setErrorMessage('');
            if (status === 'error' || status === 'success') {
                setStatus('idle');
                setAgreedPrivacy(false);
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
            setFormData((prev) => ({ ...prev, message: '', type: defaultType }));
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

        const result = await createInquiry({
            ...formData,
            artwork_id: artwork.id,
            type: formData.type as 'purchase' | 'rental'
        });

        if (result.success) {
            trackGaEvent('generate_lead', {
                lead_source: 'artwork_inquiry_modal',
                inquiry_type: formData.type,
                artwork_id: artwork.id,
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
        setFormData((prev) => ({ ...prev, message: '', type: defaultType }));
    };

    return (
        <AnimatePresence>
            {isOpen && (
                <>
                    {/* Backdrop */}
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={handleDismiss}
                        className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[9998]"
                    />

                    {/* Modal */}
                    <motion.div
                        ref={dialogRef}
                        tabIndex={-1}
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="artwork-inquiry-title"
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
                                {/* Header */}
                                <div className="bg-[#fafafa] px-6 sm:px-10 py-8 sm:py-10 border-b border-gray-100">
                                    <button
                                        type="button"
                                        onClick={onClose}
                                        title="닫기"
                                        aria-label="닫기"
                                        className="absolute top-6 right-6 sm:top-8 sm:right-8 text-gray-600 hover:text-black transition-colors p-1"
                                    >
                                        <X className="w-6 h-6" />
                                    </button>
                                    <span className="text-xs font-bold tracking-[0.25em] text-gray-600 uppercase mb-3 block">
                                        비즈니스 문의
                                    </span>
                                    <h2 id="artwork-inquiry-title" className="text-3xl sm:text-4xl font-black tracking-tighter text-black mb-2">
                                        {formData.type === 'purchase' ? '작품 구매 문의' : '작품 대여 신청'}
                                    </h2>
                                    <p className="text-gray-600 font-light text-sm">
                                        {artwork.artist} - <span className="text-black font-medium">{artwork.title}</span>
                                    </p>
                                </div>

                                {/* Form */}
                                <form onSubmit={handleSubmit} className="p-6 sm:p-10 space-y-5">
                                    {status === 'error' && errorMessage && (
                                        <div role="alert" className="p-4 bg-red-50 border border-red-100 rounded-2xl text-xs font-semibold text-red-600">
                                            {errorMessage}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div className="space-y-2">
                                            <label htmlFor="inquiry-name" className="text-xs sm:text-sm font-bold tracking-wider text-gray-700 uppercase ml-2">성함</label>
                                            <div className="relative">
                                                <User className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                                <input
                                                    required
                                                    id="inquiry-name"
                                                    type="text"
                                                    value={formData.name}
                                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                                    placeholder="홍길동"
                                                    className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-black transition-all"
                                                />
                                            </div>
                                        </div>
                                        <div className="space-y-2">
                                            <label htmlFor="inquiry-phone" className="text-xs sm:text-sm font-bold tracking-wider text-gray-700 uppercase ml-2">연락처</label>
                                            <div className="relative">
                                                <Phone className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                                <input
                                                    required
                                                    id="inquiry-phone"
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
                                        <label htmlFor="inquiry-email" className="text-xs sm:text-sm font-bold tracking-wider text-gray-700 uppercase ml-2">이메일</label>
                                        <div className="relative">
                                            <Mail className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                            <input
                                                required
                                                id="inquiry-email"
                                                type="email"
                                                value={formData.email}
                                                onChange={e => setFormData({ ...formData, email: e.target.value })}
                                                placeholder="example@company.com"
                                                className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-black transition-all"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label htmlFor="inquiry-organization" className="text-xs sm:text-sm font-bold tracking-wider text-gray-700 uppercase ml-2">기업/단체명 (선택)</label>
                                        <div className="relative">
                                            <Building2 className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500" />
                                            <input
                                                id="inquiry-organization"
                                                type="text"
                                                value={formData.organization}
                                                onChange={e => setFormData({ ...formData, organization: e.target.value })}
                                                placeholder="소속 기업 또는 기관명"
                                                className="w-full pl-12 pr-4 py-3.5 bg-gray-50 border-none rounded-2xl text-sm focus:ring-2 focus:ring-black transition-all"
                                            />
                                        </div>
                                    </div>

                                    <div className="space-y-2">
                                        <label htmlFor="inquiry-message" className="text-xs sm:text-sm font-bold tracking-wider text-gray-700 uppercase ml-2">문의 메시지 (선택)</label>
                                        <div className="relative">
                                            <MessageSquare className="absolute left-4 top-5 w-4 h-4 text-gray-500" />
                                            <textarea
                                                id="inquiry-message"
                                                rows={3}
                                                value={formData.message}
                                                onChange={e => setFormData({ ...formData, message: e.target.value })}
                                                placeholder="상세 문의사항이 있으시면 적어주세요."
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

export default InquiryModal;
