'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
    Send,
    CheckCircle2,
    Camera,
    ImagePlus,
    Trash2,
    Calculator,
    PhoneCall,
    Building2,
    User,
    Phone,
    Mail,
    Calendar,
    Copy,
    Check,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import { getMyAccountInfo } from '@/app/actions/user';
import {
    CUSTOMER_SEGMENT_LABELS,
    CustomerSegment,
    DEFAULT_LOGISTICS_CONSULT_PHONE,
    REGION_LABELS,
    Region,
    SERVICE_PACKAGE_LABELS,
    ServicePackage,
    formatTelHref,
} from '@/lib/logistics-pricing';
import { createQuickLogisticsConsult } from '@/app/actions/logistics';
import { trackGaEvent } from '@/lib/analytics';
import { copyText } from '@/lib/clipboard';
import { useToast } from '@/components/common/UIProvider';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import { getKstYmd } from '@/lib/kst';

interface QuickConsultSectionProps {
    consultPhone?: string;
}

export default function QuickConsultSection({
    consultPhone = DEFAULT_LOGISTICS_CONSULT_PHONE,
}: QuickConsultSectionProps) {
    const displayPhone = consultPhone.trim() || DEFAULT_LOGISTICS_CONSULT_PHONE;
    const telHref = formatTelHref(displayPhone);
    const { status: authStatus } = useSession();
    const toast = useToast();
    const [copiedQuoteNo, setCopiedQuoteNo] = useState(false);
    const [customerSegment, setCustomerSegment] = useState<CustomerSegment>('association');
    const [servicePackage, setServicePackage] = useState<ServicePackage>('transport_dp');
    const [originRegion, setOriginRegion] = useState<Region>('jeolla');
    const [destRegion, setDestRegion] = useState<Region>('capital');
    const [organization, setOrganization] = useState('');
    const [name, setName] = useState('');
    const [phone, setPhone] = useState('');
    const [email, setEmail] = useState('');
    const [scheduleDate, setScheduleDate] = useState('');
    const [returnDate, setReturnDate] = useState('');
    const [approxPiecesInput, setApproxPiecesInput] = useState('5');
    const approxPieces = Math.max(1, Math.min(500, parseInt(approxPiecesInput, 10) || 1));
    const [needsConditionReport, setNeedsConditionReport] = useState(false);
    const [memo, setMemo] = useState('');
    const [photos, setPhotos] = useState<
        { url: string; category: 'site_survey' | 'artwork'; caption?: string; sizeKB?: number }[]
    >([]);
    const [uploading, setUploading] = useState(false);
    const [uploadProgressText, setUploadProgressText] = useState('');
    const [agreedPrivacy, setAgreedPrivacy] = useState(false);
    const [status, setStatus] = useState<'idle' | 'submitting' | 'success' | 'error'>('idle');
    const [errorMsg, setErrorMsg] = useState('');
    const [quoteNumber, setQuoteNumber] = useState<string | null>(null);
    const todayIso = getKstYmd();

    // 로그인 회원 기본 연락처·성함·이메일 자동 채움
    useEffect(() => {
        if (authStatus !== 'authenticated') return;
        let active = true;
        getMyAccountInfo().then((res) => {
            if (!active || !res.success || !res.user) return;
            const u = res.user;
            setName((prev) => prev || u.name || '');
            setPhone((prev) => prev || u.phone || '');
            setEmail((prev) => prev || u.email || '');
        });
        return () => {
            active = false;
        };
    }, [authStatus]);

    // ServiceLineup 카드에서 "간편 상담 요청" 클릭 시 해당 패키지 자동 선택
    useEffect(() => {
        const handler = (e: Event) => {
            const detail = (e as CustomEvent<ServicePackage>).detail;
            if (detail && detail in SERVICE_PACKAGE_LABELS) {
                setServicePackage(detail);
            }
        };
        window.addEventListener('artsfactory:select-logistics-package', handler);
        return () => window.removeEventListener('artsfactory:select-logistics-package', handler);
    }, []);

    const handleUploadPhotos = async (
        e: React.ChangeEvent<HTMLInputElement>,
        source: 'camera' | 'file'
    ) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const remaining = Math.max(0, 5 - photos.length);
        if (remaining === 0) {
            e.target.value = '';
            return;
        }
        const targets = files.slice(0, remaining);
        setUploading(true);
        setErrorMsg('');
        try {
            const uploaded: {
                url: string;
                category: 'site_survey' | 'artwork';
                caption?: string;
                sizeKB?: number;
            }[] = [];
            for (let i = 0; i < targets.length; i += 1) {
                const file = targets[i];
                setUploadProgressText(
                    targets.length > 1
                        ? `WebP 최적화 업로드 중 (${i + 1}/${targets.length})...`
                        : 'WebP 최적화 업로드 중...'
                );
                const { downloadURL, compressedSize } = await uploadImageAsWebP(file, 'logistics', {
                    maxSizeMB: 0.8,
                    maxWidthOrHeight: 1600,
                    initialQuality: 0.82,
                });
                const todayStr = new Date().toLocaleDateString('ko-KR');
                const caption =
                    source === 'camera'
                        ? `모바일 현장 촬영 (${todayStr})`
                        : file.name.slice(0, 80);
                uploaded.push({
                    url: downloadURL,
                    category: source === 'camera' ? 'site_survey' : 'artwork',
                    caption,
                    sizeKB: Math.max(1, Math.round(compressedSize / 1024)),
                });
            }
            setPhotos((prev) => [...prev, ...uploaded]);
        } catch (err) {
            setErrorMsg(err instanceof Error ? err.message : '사진 업로드 중 오류가 발생했습니다.');
        } finally {
            setUploading(false);
            setUploadProgressText('');
            e.target.value = '';
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setStatus('submitting');
        setErrorMsg('');
        const res = await createQuickLogisticsConsult({
            customer_segment: customerSegment,
            service_package: servicePackage,
            organization,
            name,
            phone,
            email: email || undefined,
            origin_region: originRegion,
            dest_region: destRegion,
            desired_schedule_date: scheduleDate || undefined,
            desired_return_date: returnDate || undefined,
            approx_pieces: approxPieces,
            needs_condition_report: needsConditionReport,
            memo: memo || undefined,
            site_photos:
                photos.length > 0
                    ? photos.map(({ url, category, caption }) => ({ url, category, caption }))
                    : undefined,
        });

        if (res.success) {
            trackGaEvent('generate_lead', {
                lead_source: 'logistics_quick_consult',
                service_package: servicePackage,
                customer_segment: customerSegment,
            });
            setQuoteNumber(res.quoteNumber ?? null);
            setPhotos([]);
            setStatus('success');
        } else {
            setErrorMsg(res.error || '접수 중 오류가 발생했습니다.');
            setStatus('error');
        }
    };

    const handleReset = () => {
        setStatus('idle');
        setQuoteNumber(null);
        setCopiedQuoteNo(false);
        setOrganization('');
        if (authStatus !== 'authenticated') {
            setName('');
            setPhone('');
            setEmail('');
        }
        setScheduleDate('');
        setReturnDate('');
        setApproxPiecesInput('5');
        setNeedsConditionReport(false);
        setMemo('');
        setPhotos([]);
        setAgreedPrivacy(false);
    };

    return (
        <section id="quick-consult" className="py-20 lg:py-28 bg-white border-t border-[#121212]/10">
            <div className="max-w-5xl mx-auto px-6 lg:px-12">
                <div className="text-center max-w-3xl mx-auto mb-12">
                    <span className="text-xs font-bold text-[#C5A059] uppercase tracking-[0.25em] block mb-3">
                        Consultation-First Intake
                    </span>
                    <h2 className="text-3xl sm:text-4xl font-serif font-bold text-[#121212] tracking-tight">
                        ① 30초 간편 물류 상담 요청
                    </h2>
                    <p className="text-sm sm:text-base text-gray-700 mt-3 leading-relaxed font-medium">
                        작품마다 액자 재질(유리·아크릴·무유리·프레임만)과 규격이 달라 일일이 입력하기 번거로우신가요?
                        <br className="hidden sm:inline" /> 기본 정보와 사진만 남겨주시면 전담 실무자가 유선 상담 및 현장 실사로 정확한 맞춤 견적을 안내합니다.
                    </p>
                </div>

                {status === 'success' ? (
                    <div className="bg-[#F4F1EE] rounded-3xl p-10 sm:p-14 text-center border border-[#C5A059]/30 space-y-5">
                        <div className="w-16 h-16 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center mx-auto">
                            <CheckCircle2 className="w-8 h-8" />
                        </div>
                        <h3 className="text-2xl font-serif font-bold text-[#121212]">
                            간편 상담 요청이 정상 접수되었습니다
                        </h3>
                        {quoteNumber && (
                            <div className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-white border border-[#C5A059]/40 text-xs font-mono font-bold text-[#121212]">
                                접수번호: <span className="text-accent">{quoteNumber}</span>
                                <button
                                    type="button"
                                    onClick={async () => {
                                        const ok = await copyText(quoteNumber);
                                        if (ok) {
                                            setCopiedQuoteNo(true);
                                            toast.success('접수번호가 복사되었습니다.');
                                            setTimeout(() => setCopiedQuoteNo(false), 2000);
                                        } else {
                                            toast.error('복사에 실패했습니다. 길게 눌러 복사해 주세요.');
                                        }
                                    }}
                                    className="ml-1 inline-flex items-center gap-0.5 text-[#121212] hover:text-accent"
                                    aria-label="접수번호 복사"
                                >
                                    {copiedQuoteNo ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                                    <span>{copiedQuoteNo ? '복사됨' : '복사'}</span>
                                </button>
                            </div>
                        )}
                        <p className="text-sm text-gray-700 max-w-lg mx-auto leading-relaxed">
                            담당자가 요청 내용을 확인한 뒤 기재해주신 연락처로 신속히 연락드려{' '}
                            <strong>운송 단독 / 전시장 설치(DP) 맞춤 견적</strong>과 일정을 안내해 드리겠습니다.
                        </p>
                        <div className="pt-4 flex flex-wrap items-center justify-center gap-3">
                            {quoteNumber && (
                                <Link
                                    href={`/logistics/track?quoteNumber=${encodeURIComponent(quoteNumber)}`}
                                    className="px-6 py-3 rounded-full bg-[#C5A059] text-[#121212] hover:bg-[#b08e4c] text-xs sm:text-sm font-bold transition-colors"
                                >
                                    비회원 견적 진행 조회
                                </Link>
                            )}
                            <button
                                type="button"
                                onClick={handleReset}
                                className="px-6 py-3 rounded-full bg-white border border-gray-300 text-xs sm:text-sm font-bold text-[#121212] hover:bg-gray-100 transition-colors"
                            >
                                추가 상담 접수하기
                            </button>
                            <Link
                                href="/logistics/calculator"
                                className="px-6 py-3 rounded-full bg-[#121212] text-white hover:bg-[#C5A059] hover:text-[#121212] text-xs sm:text-sm font-bold transition-colors inline-flex items-center gap-2"
                            >
                                <Calculator className="w-4 h-4" />
                                자동 견적 계산기도 해보기
                            </Link>
                        </div>
                    </div>
                ) : (
                    <form
                        onSubmit={handleSubmit}
                        className="bg-[#F4F1EE]/60 rounded-3xl p-6 sm:p-10 border border-[#121212]/10 shadow-sm space-y-7"
                    >
                        {/* 1. 고객 구분 */}
                        <div className="space-y-2.5">
                            <span className="text-xs font-bold text-[#121212] block">1. 의뢰 구분</span>
                            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
                                {(Object.entries(CUSTOMER_SEGMENT_LABELS) as [CustomerSegment, string][]).map(
                                    ([key, label]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => setCustomerSegment(key)}
                                            className={`px-3.5 py-3 rounded-2xl border text-xs font-bold transition-all ${
                                                customerSegment === key
                                                    ? 'bg-[#121212] text-white border-[#121212] shadow-sm'
                                                    : 'bg-white text-gray-800 border-gray-200 hover:border-gray-400'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    )
                                )}
                            </div>
                        </div>

                        {/* 2. 희망 서비스 상품 */}
                        <div className="space-y-2.5">
                            <span className="text-xs font-bold text-[#121212] block">
                                2. 필요 서비스 범위 (운송 단독 vs 전시장 설치 DP 명확 분리)
                            </span>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                {(Object.entries(SERVICE_PACKAGE_LABELS) as [ServicePackage, string][]).map(
                                    ([key, label]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => setServicePackage(key)}
                                            className={`p-4 rounded-2xl border text-left transition-all ${
                                                servicePackage === key
                                                    ? key === 'transport_dp'
                                                        ? 'bg-[#121212] text-white border-[#C5A059] ring-2 ring-[#C5A059]/30'
                                                        : 'bg-[#121212] text-white border-[#121212]'
                                                    : 'bg-white text-gray-800 border-gray-200 hover:border-gray-400'
                                            }`}
                                        >
                                            <p className="text-sm font-bold">{label}</p>
                                            <p
                                                className={`text-xs mt-1 ${
                                                    servicePackage === key ? 'text-gray-300' : 'text-gray-600'
                                                }`}
                                            >
                                                {key === 'basic_transport' &&
                                                    '전용 탑차 · 핸들러 2인 · 지정 장소 하차까지 (35~45만 원~)'}
                                                {key === 'transport_dp' &&
                                                    '핸들러 3인 1조 필수 · 중성지 특수포장 + 레이저 수평 설치 (80~120만 원+)'}
                                                {key === 'regional_shuttle' &&
                                                    '광주·호남 ↔ 수도권·영남·충청 정기 혼적 노선 (작품 1점부터 가능 · 20~35만 원/인)'}
                                                {key === 'crate_storage' &&
                                                    '도자·조각 맞춤 크레이트 제작(18만~/점) · 임시 보관 · 대형 협력 차량'}
                                            </p>
                                        </button>
                                    )
                                )}
                            </div>
                        </div>

                        {/* 3. 기본 연락처 및 구간 */}
                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                                <label htmlFor="qc-org" className="text-xs font-bold text-gray-700 block mb-1.5">
                                    기관 / 협회 / 작가명 *
                                </label>
                                <div className="relative">
                                    <Building2 className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        id="qc-org"
                                        type="text"
                                        autoComplete="organization"
                                        required
                                        value={organization}
                                        onChange={(e) => setOrganization(e.target.value)}
                                        placeholder="예: 현대미술연합회 / 홍길동 작가"
                                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                                    />
                                </div>
                            </div>
                            <div>
                                <label htmlFor="qc-name" className="text-xs font-bold text-gray-700 block mb-1.5">
                                    담당자 성함 *
                                </label>
                                <div className="relative">
                                    <User className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        id="qc-name"
                                        type="text"
                                        autoComplete="name"
                                        required
                                        value={name}
                                        onChange={(e) => setName(e.target.value)}
                                        placeholder="성함"
                                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                                    />
                                </div>
                            </div>
                            <div>
                                <label htmlFor="qc-phone" className="text-xs font-bold text-gray-700 block mb-1.5">
                                    연락처 *
                                </label>
                                <div className="relative">
                                    <Phone className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        id="qc-phone"
                                        type="tel"
                                        autoComplete="tel"
                                        inputMode="tel"
                                        required
                                        value={phone}
                                        onChange={(e) => setPhone(e.target.value)}
                                        placeholder="010-0000-0000"
                                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                                    />
                                </div>
                            </div>
                            <div>
                                <label htmlFor="qc-email" className="text-xs font-bold text-gray-700 block mb-1.5">
                                    이메일 (견적서 수신용, 선택)
                                </label>
                                <div className="relative">
                                    <Mail className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        id="qc-email"
                                        type="email"
                                        autoComplete="email"
                                        inputMode="email"
                                        value={email}
                                        onChange={(e) => setEmail(e.target.value)}
                                        placeholder="curator@art.kr"
                                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                                    />
                                </div>
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
                            <div>
                                <label htmlFor="qc-origin" className="text-xs font-bold text-gray-700 block mb-1.5">
                                    출발 권역
                                </label>
                                <select
                                    id="qc-origin"
                                    value={originRegion}
                                    onChange={(e) => setOriginRegion(e.target.value as Region)}
                                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                                >
                                    {Object.entries(REGION_LABELS).map(([k, l]) => (
                                        <option key={k} value={k}>
                                            {l}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="qc-dest" className="text-xs font-bold text-gray-700 block mb-1.5">
                                    도착 권역
                                </label>
                                <select
                                    id="qc-dest"
                                    value={destRegion}
                                    onChange={(e) => setDestRegion(e.target.value as Region)}
                                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm font-medium focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                                >
                                    {Object.entries(REGION_LABELS).map(([k, l]) => (
                                        <option key={k} value={k}>
                                            {l}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label htmlFor="qc-pieces" className="text-xs font-bold text-gray-700 block mb-1.5">
                                    예상 작품 수량 (점)
                                </label>
                                <input
                                    id="qc-pieces"
                                    type="number"
                                    min={1}
                                    max={500}
                                    value={approxPiecesInput}
                                    onChange={(e) => setApproxPiecesInput(e.target.value)}
                                    onBlur={() => {
                                        const parsed = parseInt(approxPiecesInput, 10);
                                        setApproxPiecesInput(String(Number.isFinite(parsed) && parsed >= 1 ? Math.min(500, parsed) : 1));
                                    }}
                                    className="w-full px-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm font-bold focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                                />
                            </div>
                            <div>
                                <label htmlFor="qc-date" className="text-xs font-bold text-gray-700 block mb-1.5">
                                    희망 반입일 (선택)
                                </label>
                                <div className="relative">
                                    <Calendar className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        id="qc-date"
                                        type="date"
                                        min={todayIso}
                                        value={scheduleDate}
                                        onChange={(e) => {
                                            const nextDate = e.target.value;
                                            setScheduleDate(nextDate);
                                            if (returnDate && nextDate && returnDate < nextDate) {
                                                setReturnDate('');
                                            }
                                        }}
                                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                                    />
                                </div>
                            </div>
                            <div>
                                <label htmlFor="qc-return" className="text-xs font-bold text-gray-700 block mb-1.5">
                                    희망 철수일 (왕복 시)
                                </label>
                                <div className="relative">
                                    <Calendar className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        id="qc-return"
                                        type="date"
                                        min={scheduleDate || todayIso}
                                        value={returnDate}
                                        onChange={(e) => setReturnDate(e.target.value)}
                                        className="w-full pl-9 pr-3 py-2.5 rounded-xl bg-white border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* 4. 메모 + 사진 첨부 */}
                        <div className="space-y-3">
                            <label htmlFor="qc-memo" className="text-xs font-bold text-gray-700 block">
                                작품 대략 크기 · 액자 상태(유리/아크릴/무액자) · 전시장 층수 등 자유 메모
                            </label>
                            <textarea
                                id="qc-memo"
                                rows={3}
                                value={memo}
                                onChange={(e) => setMemo(e.target.value)}
                                placeholder="예: 50호 변형 3점(유리액자), 100호 캔버스 2점(무액자), 광주 출발 → 서울 인사동 2층 갤러리 계단 반입, 관공서 비교견적서 필요"
                                className="w-full p-3.5 rounded-2xl bg-white border border-gray-200 text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-[#C5A059]"
                            />

                            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pt-1">
                                <label className="inline-flex items-center gap-2 text-xs font-bold text-gray-800 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={needsConditionReport}
                                        onChange={(e) => setNeedsConditionReport(e.target.checked)}
                                        className="w-4 h-4 rounded border-gray-300"
                                    />
                                    관공서 제출용 비교견적서 · 모바일 컨디션 리포트 발급 희망
                                </label>

                                <div className="flex flex-wrap items-center gap-2">
                                    {photos.length < 5 ? (
                                        <>
                                            <label
                                                className={`group inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-xs font-bold text-white cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                                                    uploading ? 'opacity-60 pointer-events-none' : ''
                                                }`}
                                                title="모바일에서 카메라를 바로 실행해 촬영하며, 웹 규격(WebP)으로 자동 압축됩니다"
                                            >
                                                <Camera className="w-4 h-4 text-[#C5A059] group-hover:text-[#121212] transition-colors" />
                                                {uploading ? uploadProgressText || 'WebP 압축 중...' : '사진 촬영'}
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    capture="environment"
                                                    disabled={uploading}
                                                    onChange={(e) => handleUploadPhotos(e, 'camera')}
                                                    className="sr-only"
                                                />
                                            </label>
                                            <label
                                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-300 hover:border-[#C5A059] text-xs font-bold text-[#121212] cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                                                    uploading ? 'opacity-60 pointer-events-none' : ''
                                                }`}
                                                title="앨범 또는 기기에 저장된 사진 여러 장을 선택하며, 웹 규격(WebP)으로 자동 압축됩니다"
                                            >
                                                <ImagePlus className="w-4 h-4 text-[#C5A059]" />
                                                파일 선택 ({photos.length}/5)
                                                <input
                                                    type="file"
                                                    accept="image/*"
                                                    multiple
                                                    disabled={uploading}
                                                    onChange={(e) => handleUploadPhotos(e, 'file')}
                                                    className="sr-only"
                                                />
                                            </label>
                                        </>
                                    ) : (
                                        <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-700">
                                            사진 첨부 완료 (5/5)
                                        </span>
                                    )}
                                </div>
                            </div>
                            <p className="text-[11px] text-gray-500">
                                ※ 촬영하거나 선택한 사진은 브라우저에서 웹 규격(최대 1600px · WebP)으로 자동 경량 압축되어 관리자에게 안전하게 전달됩니다. (최대 5장)
                            </p>

                            {errorMsg && status !== 'error' && (
                                <p role="alert" className="text-xs font-bold text-red-600">
                                    {errorMsg}
                                </p>
                            )}

                            {photos.length > 0 && (
                                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2.5 pt-1">
                                    {photos.map((p, idx) => (
                                        <div
                                            key={`${p.url}-${idx}`}
                                            className="relative rounded-xl overflow-hidden border border-gray-200 bg-white"
                                        >
                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                            <img src={p.url} alt={p.caption || '첨부 사진'} className="w-full h-16 object-cover" />
                                            {p.sizeKB && (
                                                <span className="absolute bottom-1 left-1 px-1.5 py-0.5 rounded bg-black/70 text-[9px] font-mono text-white">
                                                    WebP · {p.sizeKB}KB
                                                </span>
                                            )}
                                            <button
                                                type="button"
                                                aria-label="첨부 사진 삭제"
                                                onClick={() => {
                                                    void deleteStorageFileByUrl(p.url);
                                                    setPhotos((prev) => prev.filter((_, i) => i !== idx));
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

                        {/* 개인정보 수집·이용 동의 */}
                        <div className="p-3.5 rounded-2xl bg-white border border-gray-200">
                            <label className="flex items-start gap-2.5 text-xs text-gray-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={agreedPrivacy}
                                    onChange={(e) => setAgreedPrivacy(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 rounded border-gray-300"
                                />
                                <span>
                                    물류 상담·견적 안내를 위해{' '}
                                    <Link href="/privacy" target="_blank" className="underline font-bold text-[#121212]">
                                        개인정보처리방침
                                    </Link>
                                    에 따른 연락처·소속·첨부 사진 수집 및 이용에 동의합니다. <strong className="text-accent">(필수)</strong>
                                </span>
                            </label>
                            {!agreedPrivacy && (
                                <p className="text-[11px] text-amber-800 mt-1.5 pl-6 font-medium">
                                    ※ 위 개인정보 수집·이용에 체크하시면 상담 신청 버튼이 활성화됩니다.
                                </p>
                            )}
                        </div>

                        {status === 'error' && (
                            <p role="alert" className="text-xs font-bold text-red-600 text-center">
                                {errorMsg}
                            </p>
                        )}

                        <div className="flex flex-col sm:flex-row items-center gap-3 pt-2">
                            <button
                                type="submit"
                                disabled={status === 'submitting' || uploading || !agreedPrivacy}
                                className="w-full sm:flex-1 py-4 rounded-full bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-white text-sm font-bold transition-all flex items-center justify-center gap-2 shadow-lg disabled:opacity-50"
                            >
                                <Send className="w-4 h-4" />
                                {status === 'submitting' ? '상담 접수 중...' : '간편 물류 상담 바로 신청하기'}
                            </button>
                            <a
                                href={`tel:${telHref}`}
                                className="w-full sm:w-auto px-6 py-4 rounded-full bg-white border border-gray-300 hover:border-black text-[#121212] text-sm font-bold transition-colors flex items-center justify-center gap-2"
                            >
                                <PhoneCall className="w-4 h-4 text-[#C5A059]" />
                                유선 즉시 상담 ({displayPhone})
                            </a>
                        </div>
                    </form>
                )}
            </div>
        </section>
    );
}
