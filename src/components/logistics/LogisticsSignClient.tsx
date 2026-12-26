'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import {
    CheckCircle2,
    Copy,
    Check,
    Printer,
    ShieldCheck,
    FileSignature,
    Building2,
    AlertCircle,
} from 'lucide-react';
import type {
    ArtworkItem,
    InstallationOption,
    LogisticsCustomLineItem,
    PackagingOption,
    Region,
    TripType,
} from '@/lib/logistics-pricing';
import { REGION_LABELS, TRIP_TYPE_LABELS } from '@/lib/logistics-pricing';
import { signLogisticsContract } from '@/app/actions/logistics';
import { deleteStorageFileByUrl, uploadDataUrlAsWebP } from '@/lib/upload';
import { trackGaEvent } from '@/lib/analytics';
import { copyText, triggerSafePrint } from '@/lib/clipboard';
import { getKstYmd } from '@/lib/kst';
import { useToast } from '@/components/common/UIProvider';
import PrintableQuoteDocument from './PrintableQuoteDocument';
import SignaturePad from './SignaturePad';

export interface PublicSignQuoteData {
    _id: string;
    quote_number: string;
    sign_token: string;
    organization: string;
    name: string;
    phone: string;
    email: string;
    desired_schedule_date?: string;
    desired_return_date?: string;
    trip_type: TripType;
    origin_region: Region;
    dest_region: Region;
    packaging: PackagingOption;
    installation: InstallationOption;
    insurance_enabled: boolean;
    requires_site_survey: boolean;
    total_pieces: number;
    total_value_krw: number;
    artworks: ArtworkItem[];
    estimated_quote: {
        recommendedTruck: string;
        handlersCount: number;
        baseVehicleCost: number;
        laborCost: number;
        packagingCost: number;
        installCost: number;
        ladderCost: number;
        insuranceCost: number;
        customItems?: LogisticsCustomLineItem[];
        extraAdjustment?: number;
        adjustmentNote?: string;
        subtotal: number;
        vat: number;
        totalWithVat: number;
    };
    final_quote?: {
        recommendedTruck: string;
        handlersCount: number;
        baseVehicleCost: number;
        laborCost: number;
        packagingCost: number;
        installCost: number;
        ladderCost: number;
        insuranceCost: number;
        customItems?: LogisticsCustomLineItem[];
        extraAdjustment?: number;
        adjustmentNote?: string;
        subtotal: number;
        vat: number;
        totalWithVat: number;
    };
    dispatch?: {
        confirmed_date?: string;
        return_date?: string;
        origin_detail_address?: string;
        dest_detail_address?: string;
        vehicle_info?: string;
        handler_team?: string;
    };
    admin_reply?: string;
    status: string;
    contract?: {
        signed_at?: string;
        signer_name?: string;
        signature_data_url?: string;
        signature_storage_url?: string;
        agreed_terms?: boolean;
    };
    createdAt: string;
}

interface SiteSettingsSummary {
    companyName?: string;
    businessNumber?: string;
    representative?: string;
    address?: string;
    phone?: string;
    logisticsPhone?: string;
    email?: string;
    bankName?: string;
    accountNumber?: string;
    accountHolder?: string;
}

interface LogisticsSignClientProps {
    initialQuote: PublicSignQuoteData;
    settings: SiteSettingsSummary | null;
}

export default function LogisticsSignClient({ initialQuote, settings }: LogisticsSignClientProps) {
    const toast = useToast();
    const [quote, setQuote] = useState<PublicSignQuoteData>(initialQuote);
    const [signerName, setSignerName] = useState(initialQuote.contract?.signer_name || initialQuote.name || '');
    const [agreedTerms, setAgreedTerms] = useState(Boolean(initialQuote.contract?.agreed_terms));
    const [signatureDataUrl, setSignatureDataUrl] = useState<string | null>(
        initialQuote.contract?.signature_storage_url || initialQuote.contract?.signature_data_url || null
    );
    const [submitting, setSubmitting] = useState(false);
    const [copiedAccount, setCopiedAccount] = useState(false);

    const savedSignatureSrc =
        quote.contract?.signature_storage_url || quote.contract?.signature_data_url || '';
    const isSigned = Boolean(quote.contract?.signed_at && savedSignatureSrc);
    const isCancelled = quote.status === 'cancelled';
    const isClosed = quote.status === 'in_transit' || quote.status === 'completed';
    const activeBreakdown = quote.final_quote ?? quote.estimated_quote;
    const canSign =
        !isSigned &&
        !isCancelled &&
        !isClosed &&
        (quote.status === 'quoted' || quote.status === 'confirmed') &&
        Number(activeBreakdown?.totalWithVat || 0) > 0;
    const todayStr = getKstYmd(new Date(quote.createdAt));

    const bankDisplay = `${settings?.bankName || 'IBK기업은행'} ${settings?.accountNumber || '187-082975-01-013'} (${settings?.accountHolder || '예술공장'})`;

    const handleCopyAccount = async () => {
        const ok = await copyText(bankDisplay);
        if (ok) {
            setCopiedAccount(true);
            toast.success('입금 계좌번호가 클립보드에 복사되었습니다.');
            setTimeout(() => setCopiedAccount(false), 2500);
        } else {
            toast.error('복사에 실패했습니다. 길게 눌러 복사해 주세요.');
        }
    };

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!signerName.trim()) {
            toast.error('서명자 성함을 입력해 주세요.');
            return;
        }
        if (!agreedTerms) {
            toast.error('운송 약관 및 보험 고지사항에 동의해 주세요.');
            return;
        }
        if (!signatureDataUrl) {
            toast.error('서명란에 자필 서명을 입력해 주세요.');
            return;
        }

        setSubmitting(true);
        let signatureStorageUrl: string | undefined;
        try {
            const uploaded = await uploadDataUrlAsWebP(
                signatureDataUrl,
                'signatures',
                `logistics_${quote.quote_number}`
            );
            signatureStorageUrl = uploaded.downloadURL;
        } catch (storageErr) {
            console.warn('Signature storage upload fallback:', storageErr);
        }

        const res = await signLogisticsContract(quote.sign_token, {
            signerName: signerName.trim(),
            signatureDataUrl,
            signatureStorageUrl,
            agreedTerms,
        });
        setSubmitting(false);

        if (res.success && res.quote) {
            trackGaEvent('contract_signed', {
                quote_number: quote.quote_number,
                value: Number(activeBreakdown?.totalWithVat || 0),
                currency: 'KRW',
            });
            setQuote(res.quote);
            toast.success('전자계약 서명이 완료되어 배차 확정 단계로 등록되었습니다.');
        } else {
            if (signatureStorageUrl) {
                deleteStorageFileByUrl(signatureStorageUrl).catch(() => {});
            }
            toast.error(res.error || '서명 저장 중 오류가 발생했습니다.');
        }
    };

    return (
        <main className="min-h-screen bg-[#F4F1EE] pb-20">
            {/* Header */}
            <header className="bg-[#121212] text-white py-8 px-6 print:hidden">
                <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
                    <div>
                        <span className="text-xs font-bold uppercase tracking-[0.25em] text-[#C5A059] block mb-1">
                            Electronic Logistics Contract
                        </span>
                        <h1 className="text-2xl sm:text-3xl font-serif font-bold">
                            미술품 전문 물류 확정 견적 · 전자계약서
                        </h1>
                        <p className="text-xs sm:text-sm text-gray-300 mt-1">
                            견적번호 <span className="font-mono text-[#C5A059] font-bold">{quote.quote_number}</span> ·{' '}
                            {quote.organization} ({quote.name} 담당자님)
                        </p>
                    </div>
                    <div className="flex items-center gap-3">
                        {isSigned ? (
                            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 text-xs font-bold">
                                <CheckCircle2 className="w-4 h-4" />
                                전자계약 체결 완료
                            </span>
                        ) : isCancelled ? (
                            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-red-500/20 border border-red-400/40 text-red-300 text-xs font-bold">
                                <AlertCircle className="w-4 h-4" />
                                취소된 견적
                            </span>
                        ) : canSign ? (
                            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-[#C5A059]/20 border border-[#C5A059]/40 text-[#C5A059] text-xs font-bold">
                                <FileSignature className="w-4 h-4" />
                                서명 대기 중
                            </span>
                        ) : (
                            <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white/10 border border-white/20 text-gray-200 text-xs font-bold">
                                <AlertCircle className="w-4 h-4" />
                                {isClosed ? '운송 진행·완료' : '견적 확정 대기'}
                            </span>
                        )}
                        {canSign && (
                            <a
                                href="#contract-sign-box"
                                className="xl:hidden px-4 py-2 rounded-full bg-[#C5A059] text-[#121212] text-xs font-black transition-colors"
                            >
                                서명란으로 바로 이동 ↓
                            </a>
                        )}
                        <Link
                            href="/logistics"
                            className="px-4 py-2 rounded-full bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors"
                        >
                            아트물류 안내
                        </Link>
                    </div>
                </div>
            </header>

            <div className="max-w-7xl mx-auto px-4 sm:px-6 pt-8 grid grid-cols-1 xl:grid-cols-12 gap-8 items-start">
                {/* Left: Official Quotation Document */}
                <div className="xl:col-span-8">
                    <PrintableQuoteDocument
                        quoteNo={quote.quote_number}
                        todayStr={todayStr}
                        isFinalized={Boolean(quote.final_quote)}
                        organization={quote.organization}
                        contactName={quote.name}
                        settings={settings}
                        scheduleInfo={{
                            installDate: quote.dispatch?.confirmed_date || quote.desired_schedule_date,
                            returnDate: quote.dispatch?.return_date || quote.desired_return_date,
                            originDetail: quote.dispatch?.origin_detail_address,
                            destDetail: quote.dispatch?.dest_detail_address,
                        }}
                        contractSignature={
                            savedSignatureSrc
                                ? {
                                      signerName: quote.contract?.signer_name,
                                      signedAt: quote.contract?.signed_at,
                                      signatureDataUrl: savedSignatureSrc,
                                  }
                                : undefined
                        }
                        quoteData={{
                            originRegion: REGION_LABELS[quote.origin_region],
                            destRegion: REGION_LABELS[quote.dest_region],
                            totalPieces: quote.total_pieces,
                            totalValueKRW: quote.total_value_krw,
                            recommendedTruck: activeBreakdown.recommendedTruck,
                            handlersCount: activeBreakdown.handlersCount,
                            baseVehicleCost: activeBreakdown.baseVehicleCost,
                            laborCost: activeBreakdown.laborCost,
                            packagingCost: activeBreakdown.packagingCost,
                            installCost: activeBreakdown.installCost,
                            ladderCost: activeBreakdown.ladderCost,
                            insuranceCost: activeBreakdown.insuranceCost,
                            customItems: activeBreakdown.customItems,
                            extraAdjustment: activeBreakdown.extraAdjustment,
                            adjustmentNote: activeBreakdown.adjustmentNote,
                            subtotal: activeBreakdown.subtotal,
                            vat: activeBreakdown.vat,
                            totalWithVat: activeBreakdown.totalWithVat,
                            artworks: quote.artworks,
                            packaging: quote.packaging,
                            installation: quote.installation,
                        }}
                    />
                </div>

                {/* Right: Terms, Signing Pad & Payment Info */}
                <div id="contract-sign-box" className="xl:col-span-4 space-y-6 print:hidden xl:sticky xl:top-6 scroll-mt-24">
                    {/* Summary Card */}
                    <div className="bg-white rounded-3xl p-6 border border-gray-200 shadow-sm space-y-4">
                        <div className="flex items-center justify-between border-b border-gray-100 pb-3">
                            <span className="text-xs font-bold text-gray-500">총 계약 금액 (VAT 포함)</span>
                            <span className="text-xl font-black font-mono text-[#121212]">
                                ₩{activeBreakdown.totalWithVat.toLocaleString()}
                            </span>
                        </div>
                        <div className="space-y-1.5 text-xs text-gray-700">
                            <p className="flex items-center gap-2">
                                <Building2 className="w-3.5 h-3.5 text-[#C5A059]" />
                                <span>
                                    {REGION_LABELS[quote.origin_region]} ➔ {REGION_LABELS[quote.dest_region]} (
                                    {TRIP_TYPE_LABELS[quote.trip_type]})
                                </span>
                            </p>
                            {(quote.dispatch?.confirmed_date || quote.desired_schedule_date) && (
                                <p>
                                    <strong>반입 일정:</strong>{' '}
                                    {quote.dispatch?.confirmed_date || quote.desired_schedule_date}
                                </p>
                            )}
                            {(quote.dispatch?.return_date || quote.desired_return_date) && (
                                <p>
                                    <strong>철수 일정:</strong>{' '}
                                    {quote.dispatch?.return_date || quote.desired_return_date}
                                </p>
                            )}
                        </div>
                        {quote.admin_reply && (
                            <div className="p-3.5 rounded-2xl bg-[#F4F1EE] text-xs text-gray-800 whitespace-pre-wrap leading-relaxed">
                                <span className="font-bold text-accent block mb-1">담당자 안내사항</span>
                                {quote.admin_reply}
                            </div>
                        )}
                    </div>

                    {isSigned ? (
                        <div className="bg-white rounded-3xl p-6 border-2 border-emerald-500/40 shadow-sm space-y-5">
                            <div className="flex items-center gap-3">
                                <div className="w-11 h-11 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center shrink-0">
                                    <CheckCircle2 className="w-6 h-6" />
                                </div>
                                <div>
                                    <h2 className="text-base font-black text-black">전자계약이 체결되었습니다</h2>
                                    <p className="text-xs text-gray-600">
                                        {quote.contract?.signer_name}님 ·{' '}
                                        {quote.contract?.signed_at
                                            ? new Date(quote.contract.signed_at).toLocaleString('ko-KR')
                                            : ''}
                                    </p>
                                </div>
                            </div>

                            <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-2">
                                <span className="text-xs font-bold text-gray-600 block">지정 입금 계좌</span>
                                <p className="text-xs sm:text-sm font-mono font-bold text-black">{bankDisplay}</p>
                                <button
                                    type="button"
                                    onClick={handleCopyAccount}
                                    className="w-full py-2 rounded-xl bg-white border border-gray-200 hover:border-black text-xs font-bold text-gray-800 flex items-center justify-center gap-1.5 transition-colors"
                                >
                                    {copiedAccount ? (
                                        <>
                                            <Check className="w-3.5 h-3.5 text-emerald-600" />
                                            복사 완료
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="w-3.5 h-3.5" />
                                            계좌번호 복사
                                        </>
                                    )}
                                </button>
                            </div>

                            <button
                                type="button"
                                onClick={() => triggerSafePrint((msg) => toast.info(msg))}
                                className="w-full py-3.5 rounded-2xl bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-white text-xs sm:text-sm font-bold flex items-center justify-center gap-2 transition-colors"
                            >
                                <Printer className="w-4 h-4" />
                                서명된 확정 계약서 인쇄 / PDF 저장
                            </button>
                        </div>
                    ) : isCancelled ? (
                        <div className="bg-white rounded-3xl p-6 border border-red-200 text-center space-y-2">
                            <AlertCircle className="w-8 h-8 text-red-500 mx-auto" />
                            <h2 className="text-sm font-black text-black">취소된 견적 건입니다</h2>
                            <p className="text-xs text-gray-600">
                                재진행이 필요하시면 유선({settings?.logisticsPhone || settings?.phone || '062-224-0801'})으로 문의해 주세요.
                            </p>
                        </div>
                    ) : !canSign ? (
                        <div className="bg-white rounded-3xl p-6 border border-amber-200 text-center space-y-2.5">
                            <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
                            <h2 className="text-sm font-black text-black">
                                {isClosed ? '이미 진행·완료된 운송 건입니다' : '담당자 견적 확정 대기 중입니다'}
                            </h2>
                            <p className="text-xs text-gray-600 leading-relaxed">
                                {isClosed
                                    ? '운송이 이미 시작되었거나 완료된 건은 추가 서명이 필요하지 않습니다.'
                                    : '담당 큐레이터가 최종 운송 금액을 확정·발송하면 이곳에서 전자계약 서명을 진행하실 수 있습니다.'}
                            </p>
                            <p className="text-[11px] font-bold text-gray-500">
                                문의: {settings?.logisticsPhone || settings?.phone || '062-224-0801'}
                            </p>
                        </div>
                    ) : (
                        <form
                            onSubmit={handleSubmit}
                            className="bg-white rounded-3xl p-6 border border-gray-200 shadow-sm space-y-5"
                        >
                            <div className="space-y-2">
                                <h2 className="text-sm font-black text-black flex items-center gap-2">
                                    <ShieldCheck className="w-4 h-4 text-[#C5A059]" />
                                    미술품 운송·설치 약관 및 고지사항
                                </h2>
                                <ul className="text-xs text-gray-700 space-y-1.5 list-disc pl-4 leading-relaxed bg-gray-50 p-3.5 rounded-2xl border border-gray-100">
                                    <li>
                                        미술품 특약 동산물류보험은 기재된 작품 평가액 기준으로 담보되며, 상차 전 현장
                                        상태점검표(Condition Report) 확인 후 효력이 개시됩니다.
                                    </li>
                                    <li>
                                        사전 고지되지 않은 계단 반입, 협소 출입구, 사다리차 추가 투입 또는 장시간 대기
                                        발생 시 실비가 추가 청구될 수 있습니다.
                                    </li>
                                    <li>
                                        작업 예정일 3일 이내 취소 또는 일정 변경 시 차량 배차 위약금이 발생할 수
                                        있습니다.
                                    </li>
                                </ul>
                            </div>

                            <label className="flex items-start gap-2.5 text-xs font-bold text-black cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={agreedTerms}
                                    onChange={(e) => setAgreedTerms(e.target.checked)}
                                    className="w-4 h-4 mt-0.5 rounded border-gray-300"
                                />
                                <span>위 견적 금액, 작품 명세 및 미술품 운송 약관·보험 고지사항을 모두 확인하고 동의합니다.</span>
                            </label>

                            <div>
                                <label htmlFor="contract-signer-name" className="text-xs font-bold text-gray-700 block mb-1">
                                    서명자 성함 (담당자)
                                </label>
                                <input
                                    id="contract-signer-name"
                                    type="text"
                                    required
                                    value={signerName}
                                    onChange={(e) => setSignerName(e.target.value)}
                                    placeholder="성함을 입력해 주세요"
                                    className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm font-medium focus:outline-none focus:ring-1 focus:ring-black"
                                />
                            </div>

                            <div>
                                <span className="text-xs font-bold text-gray-700 block mb-1.5">자필 서명</span>
                                <SignaturePad onSign={setSignatureDataUrl} disabled={submitting} />
                            </div>

                            <button
                                type="submit"
                                disabled={submitting}
                                className="w-full py-4 rounded-2xl bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-white text-sm font-bold flex items-center justify-center gap-2 transition-colors disabled:opacity-50 shadow-lg"
                            >
                                <FileSignature className="w-4 h-4" />
                                {submitting ? '계약 서명 처리 중...' : '전자계약 서명 완료 및 배차 확정'}
                            </button>
                        </form>
                    )}
                </div>
            </div>
        </main>
    );
}
