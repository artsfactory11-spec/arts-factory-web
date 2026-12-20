'use client';

import React, { useState, useEffect, useSyncExternalStore } from 'react';
import Link from 'next/link';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { X, Send, CheckCircle2, Printer, Building2, User, Phone, Mail, Calendar, Camera, ImagePlus, Trash2, Copy, Check } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { createLogisticsQuote } from '@/app/actions/logistics';
import { trackGaEvent } from '@/lib/analytics';
import { copyText } from '@/lib/clipboard';
import { useToast } from '@/components/common/UIProvider';
import { getSettings } from '@/app/actions/settings';
import { getMyAccountInfo } from '@/app/actions/user';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import type {
    ArtworkItem,
    CustomerSegment,
    ElevatorType,
    InstallationOption,
    PackagingOption,
    Region,
    ServicePackage,
    ServiceScope,
    TripType,
} from '@/lib/logistics-pricing';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import PrintableQuoteDocument from './PrintableQuoteDocument';
import { getKstYmd } from '@/lib/kst';

interface LogisticsQuoteModalProps {
    isOpen: boolean;
    onClose: () => void;
    initialTab?: 'form' | 'print';
    consultPhone?: string;
    quoteData: {
        customerSegment?: CustomerSegment;
        serviceScope?: ServiceScope;
        servicePackage?: ServicePackage;
        tripType: TripType;
        originRegionCode: Region;
        destRegionCode: Region;
        originRegion: string;
        destRegion: string;
        originElevator: ElevatorType;
        destElevator: ElevatorType;
        ladderTruck: boolean;
        totalPieces: number;
        totalValueKRW: number;
        recommendedTruck: string;
        handlersCount: number;
        baseVehicleCost: number;
        laborCost: number;
        packagingCost: number;
        installCost: number;
        ladderCost: number;
        insuranceCost: number;
        subtotal: number;
        vat: number;
        totalWithVat: number;
        artworks: ArtworkItem[];
        packaging: PackagingOption;
        installation: InstallationOption;
        insuranceEnabled: boolean;
    };
}

export default function LogisticsQuoteModal({ isOpen, onClose, initialTab = 'form', consultPhone, quoteData }: LogisticsQuoteModalProps) {
    const { status: authStatus } = useSession();
    const toast = useToast();
    const [activeTab, setActiveTab] = useState<'form' | 'print'>(initialTab);
    const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
    const [errorMessage, setErrorMessage] = useState('');
    const [savedQuoteNumber, setSavedQuoteNumber] = useState<string | null>(null);
    const [copiedNo, setCopiedNo] = useState(false);
    const [agreedPrivacy, setAgreedPrivacy] = useState(false);

    const tabSyncKey = `${isOpen}-${initialTab}`;
    const [prevTabSyncKey, setPrevTabSyncKey] = useState(tabSyncKey);
    if (prevTabSyncKey !== tabSyncKey) {
        setPrevTabSyncKey(tabSyncKey);
        setActiveTab(initialTab);
        if (isOpen) {
            setStatus('idle');
            setErrorMessage('');
            setSavedQuoteNumber(null);
            setCopiedNo(false);
            setAgreedPrivacy(false);
        }
    }

    const mounted = useSyncExternalStore(
        () => () => {},
        () => true,
        () => false
    );

    const dialogRef = useFocusTrap<HTMLDivElement>(isOpen && mounted, onClose);

    const [formData, setFormData] = useState({
        organization: '',
        name: '',
        phone: '',
        email: '',
        scheduleDate: '',
        returnDate: '',
        memo: '',
    });
    const [attachedPhotos, setAttachedPhotos] = useState<
        { url: string; category: 'site_survey' | 'artwork'; caption?: string; sizeKB?: number }[]
    >([]);
    const [uploadingPhotos, setUploadingPhotos] = useState(false);
    const [photoProgressText, setPhotoProgressText] = useState('');
    const todayIso = getKstYmd();

    useEffect(() => {
        if (authStatus !== 'authenticated') return;
        let active = true;
        getMyAccountInfo().then((res) => {
            if (!active || !res.success || !res.user) return;
            const u = res.user;
            setFormData((prev) => ({
                ...prev,
                name: prev.name || u.name || '',
                phone: prev.phone || u.phone || '',
                email: prev.email || u.email || '',
            }));
        });
        return () => {
            active = false;
        };
    }, [authStatus]);
    const [settings, setSettings] = useState<{
        companyName?: string;
        businessNumber?: string;
        representative?: string;
        address?: string;
        phone?: string;
        email?: string;
    } | null>(null);

    useEffect(() => {
        let isMounted = true;
        getSettings()
            .then((res) => {
                if (res?.success && res.settings && isMounted) {
                    setSettings(res.settings);
                }
            })
            .catch((err) => console.error('Error loading settings:', err));
        return () => {
            isMounted = false;
        };
    }, []);

    if (!isOpen || !mounted) return null;

    const todayStr = getKstYmd();

    const artworkPhotoCount = quoteData.artworks.reduce(
        (acc, item) => acc + (item.photos?.length || 0),
        0
    );

    const handleAttachPhotos = async (
        e: React.ChangeEvent<HTMLInputElement>,
        source: 'camera' | 'file'
    ) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const remaining = Math.max(0, 5 - attachedPhotos.length);
        if (remaining === 0) {
            e.target.value = '';
            return;
        }
        const targets = files.slice(0, remaining);

        setUploadingPhotos(true);
        setErrorMessage('');
        try {
            const uploaded: {
                url: string;
                category: 'site_survey' | 'artwork';
                caption?: string;
                sizeKB?: number;
            }[] = [];
            for (let i = 0; i < targets.length; i += 1) {
                const file = targets[i];
                setPhotoProgressText(
                    targets.length > 1
                        ? `WebP 압축 중 (${i + 1}/${targets.length})...`
                        : 'WebP 압축 중...'
                );
                const { downloadURL, compressedSize } = await uploadImageAsWebP(file, 'logistics', {
                    maxSizeMB: 0.8,
                    maxWidthOrHeight: 1600,
                    initialQuality: 0.82,
                });
                uploaded.push({
                    url: downloadURL,
                    category: 'site_survey',
                    caption:
                        source === 'camera'
                            ? `현장 촬영 (${new Date().toLocaleDateString('ko-KR')})`
                            : file.name.slice(0, 80),
                    sizeKB: Math.max(1, Math.round(compressedSize / 1024)),
                });
            }
            setAttachedPhotos((prev) => [...prev, ...uploaded]);
        } catch (err) {
            console.error(err);
            setErrorMessage(err instanceof Error ? err.message : '사진 업로드 중 오류가 발생했습니다.');
        } finally {
            setUploadingPhotos(false);
            setPhotoProgressText('');
            e.target.value = '';
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('submitting');
        setErrorMessage('');

        try {
            const res = await createLogisticsQuote({
                customer_segment: quoteData.customerSegment,
                service_package: quoteData.servicePackage,
                service_scope: quoteData.serviceScope,
                organization: formData.organization,
                name: formData.name,
                phone: formData.phone,
                email: formData.email,
                desired_schedule_date: formData.scheduleDate || undefined,
                desired_return_date:
                    quoteData.tripType === 'round_trip' && formData.returnDate ? formData.returnDate : undefined,
                memo: formData.memo || undefined,
                trip_type: quoteData.tripType,
                origin_region: quoteData.originRegionCode,
                dest_region: quoteData.destRegionCode,
                origin_elevator: quoteData.originElevator,
                dest_elevator: quoteData.destElevator,
                ladder_truck: quoteData.ladderTruck,
                packaging: quoteData.packaging,
                installation: quoteData.installation,
                insurance_enabled: quoteData.insuranceEnabled,
                artworks: quoteData.artworks,
                site_photos:
                    attachedPhotos.length > 0
                        ? attachedPhotos.map(({ url, category, caption }) => ({ url, category, caption }))
                        : undefined,
            });
            if (res.success) {
                trackGaEvent('generate_lead', {
                    lead_source: 'logistics_calculator_quote',
                    value: quoteData.totalWithVat,
                    currency: 'KRW',
                    service_package: quoteData.servicePackage || '',
                });
                setSavedQuoteNumber(res.quoteNumber ?? null);
                setAttachedPhotos([]);
                setStatus('success');
            } else {
                setErrorMessage(res.error || '접수 중 일시적인 오류가 발생했습니다.');
                setStatus('error');
            }
        } catch (err) {
            console.error(err);
            setErrorMessage('접수 중 일시적인 오류가 발생했습니다.');
            setStatus('error');
        }
    };

    return createPortal(
        <AnimatePresence>
            <div id="quote-modal-root" className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 overflow-y-auto">
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={onClose}
                    className="fixed inset-0 bg-black/60 backdrop-blur-sm print:hidden"
                />

                <motion.div
                    ref={dialogRef}
                    tabIndex={-1}
                    id="quote-modal-box"
                    role="dialog"
                    aria-modal="true"
                    aria-label="미술품 전문 물류 견적서 및 상담 접수"
                    initial={{ opacity: 0, scale: 0.95, y: 20 }}
                    animate={{ opacity: 1, scale: 1, y: 0 }}
                    exit={{ opacity: 0, scale: 0.95, y: 20 }}
                    className="relative w-full max-w-3xl bg-white rounded-3xl shadow-2xl overflow-hidden my-8 z-10 border border-gray-100 flex flex-col max-h-[90dvh]"
                >
                    <div className="bg-[#121212] text-white p-6 sm:p-8 flex items-center justify-between border-b border-white/10 shrink-0 print:hidden">
                        <div>
                            <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.2em] block mb-1">
                                Estimated Quotation Service
                            </span>
                            <h2 className="text-xl sm:text-2xl font-serif font-bold">
                                미술품 전문 물류 견적서 및 상담 접수
                            </h2>
                        </div>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="견적서 모달 닫기"
                            className="text-gray-400 hover:text-white p-2 rounded-full hover:bg-white/10 transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>

                    <div role="tablist" aria-label="견적서 보기 전환" className="flex border-b border-gray-200 bg-gray-50 shrink-0 print:hidden">
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'form'}
                            onClick={() => setActiveTab('form')}
                            className={`flex-1 py-3.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                                activeTab === 'form'
                                    ? 'bg-white text-[#121212] border-b-2 border-[#C5A059]'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            <Send className="w-4 h-4 text-[#C5A059]" />
                            예상 견적 접수·상담 신청
                        </button>
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'print'}
                            onClick={() => setActiveTab('print')}
                            className={`flex-1 py-3.5 text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors ${
                                activeTab === 'print'
                                    ? 'bg-white text-[#121212] border-b-2 border-[#C5A059]'
                                    : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            <Printer className="w-4 h-4 text-[#C5A059]" />
                            예상 견적서 인쇄 / PDF 저장
                        </button>
                    </div>

                    <div className="p-6 sm:p-8 overflow-y-auto flex-grow print:p-0 print:overflow-visible">
                        {activeTab === 'form' ? (
                            status === 'success' ? (
                                <div className="py-12 text-center space-y-4">
                                    <div className="w-16 h-16 bg-green-50 text-green-600 rounded-full flex items-center justify-center mx-auto">
                                        <CheckCircle2 className="w-8 h-8" />
                                    </div>
                                    <h3 className="text-2xl font-bold text-[#121212]">
                                        견적 상담 신청이 접수되었습니다
                                    </h3>
                                    {savedQuoteNumber && (
                                        <div className="inline-flex items-center gap-2 px-4 py-1.5 bg-[#F4F1EE] border border-[#C5A059]/40 rounded-full text-xs font-mono font-bold text-[#121212]">
                                            접수 견적번호: <span className="text-accent">{savedQuoteNumber}</span>
                                            <button
                                                type="button"
                                                onClick={async () => {
                                                    const ok = await copyText(savedQuoteNumber);
                                                    if (ok) {
                                                        setCopiedNo(true);
                                                        toast.success('접수 견적번호가 복사되었습니다.');
                                                        setTimeout(() => setCopiedNo(false), 2000);
                                                    } else {
                                                        toast.error('복사에 실패했습니다. 길게 눌러 복사해 주세요.');
                                                    }
                                                }}
                                                className="ml-1 text-[#121212] hover:text-accent inline-flex items-center gap-0.5"
                                                aria-label="접수 견적번호 복사"
                                            >
                                                {copiedNo ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                                <span>{copiedNo ? '복사됨' : '복사'}</span>
                                            </button>
                                        </div>
                                    )}
                                    <p className="text-sm text-gray-700 max-w-md mx-auto leading-relaxed">
                                        물류 상담이 정상적으로 저장되었습니다. 담당자가 확인 후 기재해주신 연락처·이메일로 <strong>상세 견적서(비교견적서)</strong>와 일정을 안내해 드리겠습니다. 접수 견적번호와 연락처로 회원가입 없이도 진행 현황을 조회하실 수 있습니다.
                                    </p>
                                    <div className="pt-6 flex flex-wrap items-center justify-center gap-3">
                                        {savedQuoteNumber && (
                                            <Link
                                                href={`/logistics/track?quoteNumber=${encodeURIComponent(savedQuoteNumber)}`}
                                                onClick={onClose}
                                                className="px-6 py-3 bg-[#C5A059] text-[#121212] rounded-full text-xs sm:text-sm font-bold hover:bg-[#b08e4c] transition-colors"
                                            >
                                                진행 현황 조회
                                            </Link>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => setActiveTab('print')}
                                            className="px-6 py-3 bg-[#F4F1EE] text-[#121212] rounded-full text-xs sm:text-sm font-bold hover:bg-[#e5dfd8] transition-colors inline-flex items-center gap-1.5"
                                        >
                                            <Printer className="w-4 h-4 text-[#C5A059]" />
                                            견적서 인쇄 / PDF
                                        </button>
                                        <button
                                            type="button"
                                            onClick={onClose}
                                            className="px-8 py-3 bg-[#121212] text-white rounded-full text-xs sm:text-sm font-bold hover:bg-[#C5A059] hover:text-[#121212] transition-colors"
                                        >
                                            확인 완료
                                        </button>
                                    </div>
                                </div>
                            ) : (
                                <form onSubmit={handleSubmit} className="space-y-6">
                                    <div className="p-4 bg-gray-50 rounded-2xl border border-gray-200 flex items-center justify-between">
                                        <div>
                                            <span className="text-xs text-gray-600 font-medium">산출 예상 금액 (VAT 포함)</span>
                                            <p className="text-lg font-bold text-[#121212]">₩ {quoteData.totalWithVat.toLocaleString()} 원</p>
                                        </div>
                                        <div className="text-right">
                                            <span className="text-xs text-gray-600 font-medium">배정 차량 / 인원</span>
                                            <p className="text-xs sm:text-sm font-bold text-gray-800">{quoteData.recommendedTruck} · {quoteData.handlersCount}인 1조</p>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                        <div>
                                            <label htmlFor="quote-org" className="text-xs font-bold text-gray-700 mb-1.5 block">기관 / 갤러리 / 기업명</label>
                                            <div className="relative">
                                                <Building2 className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                                <input
                                                    id="quote-org"
                                                    type="text"
                                                    autoComplete="organization"
                                                    required
                                                    value={formData.organization}
                                                    onChange={(e) => setFormData({ ...formData, organization: e.target.value })}
                                                    placeholder="예: 서울시립미술관 / 갤러리"
                                                    className="w-full pl-10 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label htmlFor="quote-name" className="text-xs font-bold text-gray-700 mb-1.5 block">담당자 성함</label>
                                            <div className="relative">
                                                <User className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                                <input
                                                    id="quote-name"
                                                    type="text"
                                                    autoComplete="name"
                                                    required
                                                    value={formData.name}
                                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                                    placeholder="담당자 성함"
                                                    className="w-full pl-10 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label htmlFor="quote-phone" className="text-xs font-bold text-gray-700 mb-1.5 block">연락처</label>
                                            <div className="relative">
                                                <Phone className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                                <input
                                                    id="quote-phone"
                                                    type="tel"
                                                    autoComplete="tel"
                                                    inputMode="tel"
                                                    required
                                                    value={formData.phone}
                                                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                                    placeholder="010-0000-0000"
                                                    className="w-full pl-10 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                                />
                                            </div>
                                        </div>
                                        <div>
                                            <label htmlFor="quote-email" className="text-xs font-bold text-gray-700 mb-1.5 block">견적서 수신 이메일</label>
                                            <div className="relative">
                                                <Mail className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                                <input
                                                    id="quote-email"
                                                    type="email"
                                                    autoComplete="email"
                                                    inputMode="email"
                                                    required
                                                    value={formData.email}
                                                    onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                                                    placeholder="curator@gallery.com"
                                                    className="w-full pl-10 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                                />
                                            </div>
                                        </div>
                                    </div>

                                    <div className={`grid grid-cols-1 ${quoteData.tripType === 'round_trip' ? 'sm:grid-cols-2' : ''} gap-4`}>
                                        <div>
                                            <label htmlFor="quote-date" className="text-xs font-bold text-gray-700 mb-1.5 block">
                                                {quoteData.tripType === 'round_trip' ? '희망 반입(운송) 일정' : '희망 운송/반입 일정'}
                                            </label>
                                            <div className="relative">
                                                <Calendar className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                                <input
                                                    id="quote-date"
                                                    type="date"
                                                    min={todayIso}
                                                    value={formData.scheduleDate}
                                                    onChange={(e) => {
                                                        const nextDate = e.target.value;
                                                        setFormData((prev) => ({
                                                            ...prev,
                                                            scheduleDate: nextDate,
                                                            returnDate:
                                                                prev.returnDate && nextDate && prev.returnDate < nextDate
                                                                    ? ''
                                                                    : prev.returnDate,
                                                        }));
                                                    }}
                                                    className="w-full pl-10 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                                />
                                            </div>
                                        </div>
                                        {quoteData.tripType === 'round_trip' && (
                                            <div>
                                                <label htmlFor="quote-return-date" className="text-xs font-bold text-gray-700 mb-1.5 block">
                                                    희망 철수(반출) 일정 (선택)
                                                </label>
                                                <div className="relative">
                                                    <Calendar className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                                                    <input
                                                        id="quote-return-date"
                                                        type="date"
                                                        min={formData.scheduleDate || todayIso}
                                                        value={formData.returnDate}
                                                        onChange={(e) => setFormData({ ...formData, returnDate: e.target.value })}
                                                        className="w-full pl-10 pr-3 py-2.5 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </div>

                                    {/* 현장·전시장 참고 사진 첨부 (선택, WebP 자동 압축, 최대 5장) */}
                                    <div className="space-y-2.5">
                                        {artworkPhotoCount > 0 && (
                                            <div className="px-3.5 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800">
                                                ✓ 계산기에서 작품별로 첨부하신 사진 총 {artworkPhotoCount}장이 함께 전달됩니다.
                                            </div>
                                        )}
                                        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                                            <span className="text-xs font-bold text-gray-700">
                                                출발지·전시장 현장 사진 추가 (선택, 최대 5장 · WebP 자동 압축)
                                            </span>
                                            <div className="flex flex-wrap items-center gap-2">
                                                {attachedPhotos.length < 5 ? (
                                                    <>
                                                        <label
                                                            className={`group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-white text-xs font-bold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                                                                uploadingPhotos ? 'opacity-60 pointer-events-none' : ''
                                                            }`}
                                                        >
                                                            <Camera className="w-3.5 h-3.5 text-[#C5A059] group-hover:text-[#121212] transition-colors" />
                                                            {uploadingPhotos ? photoProgressText || '압축 중...' : '사진 촬영'}
                                                            <input
                                                                type="file"
                                                                accept="image/*"
                                                                capture="environment"
                                                                disabled={uploadingPhotos}
                                                                onChange={(e) => handleAttachPhotos(e, 'camera')}
                                                                className="sr-only"
                                                            />
                                                        </label>
                                                        <label
                                                            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#F4F1EE] hover:bg-[#e5dfd8] text-[#121212] text-xs font-bold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                                                                uploadingPhotos ? 'opacity-60 pointer-events-none' : ''
                                                            }`}
                                                        >
                                                            <ImagePlus className="w-3.5 h-3.5 text-[#C5A059]" />
                                                            파일 선택 ({attachedPhotos.length}/5)
                                                            <input
                                                                type="file"
                                                                accept="image/*"
                                                                multiple
                                                                disabled={uploadingPhotos}
                                                                onChange={(e) => handleAttachPhotos(e, 'file')}
                                                                className="sr-only"
                                                            />
                                                        </label>
                                                    </>
                                                ) : (
                                                    <span className="text-xs font-bold text-emerald-700">첨부 완료 (5/5)</span>
                                                )}
                                            </div>
                                        </div>
                                        {attachedPhotos.length > 0 && (
                                            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                                                {attachedPhotos.map((p, idx) => (
                                                    <div key={`${p.url}-${idx}`} className="relative rounded-xl overflow-hidden border border-gray-200">
                                                        {/* eslint-disable-next-line @next/next/no-img-element */}
                                                        <img src={p.url} alt={p.caption || '참고 사진'} className="w-full h-16 object-cover" />
                                                        {p.sizeKB && (
                                                            <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-black/70 text-[9px] font-mono text-white">
                                                                WebP·{p.sizeKB}KB
                                                            </span>
                                                        )}
                                                        <button
                                                            type="button"
                                                            aria-label="첨부 사진 삭제"
                                                            onClick={() => {
                                                                void deleteStorageFileByUrl(p.url);
                                                                setAttachedPhotos((prev) => prev.filter((_, i) => i !== idx));
                                                            }}
                                                            className="absolute top-1 right-1 p-1.5 rounded-full bg-black/75 text-white hover:bg-red-600 transition-colors"
                                                        >
                                                            <Trash2 className="w-3.5 h-3.5" />
                                                        </button>
                                                    </div>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div>
                                        <label htmlFor="quote-memo" className="text-xs font-bold text-gray-700 mb-1.5 block">추가 요청사항 및 전시장 특이사항 (선택)</label>
                                        <textarea
                                            id="quote-memo"
                                            rows={3}
                                            value={formData.memo}
                                            onChange={(e) => setFormData({ ...formData, memo: e.target.value })}
                                            placeholder="엘리베이터 치수, 야간/주말 작업 희망, 국공립 비교견적 양식 필요 여부 등"
                                            className="w-full p-3 bg-white border border-gray-200 rounded-xl text-xs sm:text-sm focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                        />
                                    </div>

                                    {/* 개인정보 수집·이용 동의 */}
                                    <label className="flex items-start gap-2.5 text-xs text-gray-700 cursor-pointer p-3 rounded-xl bg-[#F4F1EE]/70 border border-gray-200">
                                        <input
                                            type="checkbox"
                                            checked={agreedPrivacy}
                                            onChange={(e) => setAgreedPrivacy(e.target.checked)}
                                            className="mt-0.5 w-4 h-4 rounded border-gray-300"
                                        />
                                        <span>
                                            견적 회신 및 배차 상담을 위해{' '}
                                            <a href="/privacy" target="_blank" rel="noopener noreferrer" className="underline font-bold text-[#121212]">
                                                개인정보처리방침
                                            </a>
                                            에 따른 개인정보 및 첨부 사진 수집·이용에 동의합니다. <strong className="text-accent">(필수)</strong>
                                        </span>
                                    </label>

                                    {(status === 'error' || Boolean(errorMessage)) && (
                                        <p role="alert" className="text-xs text-red-600 font-bold text-center">
                                            {errorMessage ||
                                                `접수 중 일시적인 오류가 발생했습니다. 다시 시도해 주시거나 유선(${consultPhone || settings?.phone || '062-224-0801'})으로 문의해 주세요.`}
                                        </p>
                                    )}

                                    <button
                                        type="submit"
                                        disabled={status === 'submitting' || uploadingPhotos || !agreedPrivacy}
                                        className="w-full py-4 bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-white font-bold text-sm rounded-full transition-all duration-300 flex items-center justify-center gap-2 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
                                    >
                                        {status === 'submitting' ? (
                                            <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                        ) : (
                                            <>
                                                <Send className="w-4 h-4" />
                                                예상 견적 접수 및 상담 신청
                                            </>
                                        )}
                                    </button>
                                    {!agreedPrivacy && status !== 'submitting' && !uploadingPhotos && (
                                        <p className="text-xs text-gray-600 text-center">
                                            개인정보 및 첨부 사진 수집·이용에 동의해 주세요.
                                        </p>
                                    )}
                                </form>
                            )
                        ) : (
                            <div className="space-y-4">
                                {!savedQuoteNumber && (
                                    <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-xs text-amber-900 font-medium print:hidden">
                                        사전 산출용 예상 견적서입니다. 실제 조회 가능한 견적번호는{' '}
                                        <strong>[예상 견적 상담 신청]</strong> 탭에서 접수 후 즉시 발급됩니다.
                                    </div>
                                )}
                                <PrintableQuoteDocument
                                    quoteNo={savedQuoteNumber || '사전 산출 (접수 전)'}
                                    todayStr={todayStr}
                                    quoteData={quoteData}
                                    organization={formData.organization}
                                    contactName={formData.name}
                                    settings={settings}
                                />
                            </div>
                        )}
                    </div>
                </motion.div>
            </div>
        </AnimatePresence>,
        document.body
    );
}
