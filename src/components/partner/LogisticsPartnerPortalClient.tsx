'use client';

import React, { useMemo, useState } from 'react';
import {
    Calendar,
    Camera,
    CheckCircle2,
    Clock,
    ImagePlus,
    MapPin,
    Package,
    Phone,
    Play,
    Trash2,
    Truck,
    Wallet,
    ZoomIn,
} from 'lucide-react';
import {
    addAssignedDispatchPhoto,
    PartnerAssignedQuote,
    removeAssignedDispatchPhoto,
    updateAssignedDispatchStatus,
} from '@/app/actions/logistics-partner';
import { deleteStorageFileByUrl, uploadImageAsWebP } from '@/lib/upload';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import LogisticsPhotoLightboxModal, {
    type PreviewPhotoItem,
} from '@/components/admin/views/logistics/LogisticsPhotoLightboxModal';

const STATUS_LABEL: Record<string, { label: string; className: string }> = {
    pending: { label: '접수 대기', className: 'bg-gray-100 text-gray-700' },
    reviewing: { label: '검토 중', className: 'bg-blue-50 text-blue-700' },
    quoted: { label: '견적 전달', className: 'bg-indigo-50 text-indigo-700' },
    confirmed: {
        label: '배차 확정',
        className: 'bg-amber-50 text-amber-800 border border-amber-200',
    },
    in_transit: {
        label: '운송·설치 중',
        className: 'bg-emerald-50 text-emerald-700 border border-emerald-200',
    },
    completed: { label: '완료', className: 'bg-charcoal text-white' },
    cancelled: { label: '취소', className: 'bg-red-50 text-red-600' },
};

const REGION_LABEL: Record<string, string> = {
    capital: '수도권',
    chungcheong: '충청·대전',
    jeolla: '전라·광주',
    gyeongsang: '경상',
    gangwon_jeju: '강원·제주',
};

const PHOTO_CATEGORY_LABELS: Record<string, string> = {
    site_survey: '현장 실사',
    artwork: '작품 상태',
    before_load: '상차 전',
    after_install: '설치 후',
};

interface LogisticsPartnerPortalClientProps {
    initialQuotes: PartnerAssignedQuote[];
}

export default function LogisticsPartnerPortalClient({
    initialQuotes,
}: LogisticsPartnerPortalClientProps) {
    const toast = useToast();
    const confirm = useConfirm();

    const [quotes, setQuotes] = useState<PartnerAssignedQuote[]>(initialQuotes);
    const [filter, setFilter] = useState<'all' | 'active' | 'completed'>('all');
    const [busyQuoteId, setBusyQuoteId] = useState<string | null>(null);
    const [photoCategoryByQuote, setPhotoCategoryByQuote] = useState<
        Record<string, 'before_load' | 'after_install'>
    >({});
    const [photoCaptionByQuote, setPhotoCaptionByQuote] = useState<Record<string, string>>({});
    const [uploadingQuoteId, setUploadingQuoteId] = useState<string | null>(null);
    const [uploadProgressText, setUploadProgressText] = useState('');
    const [previewPhoto, setPreviewPhoto] = useState<PreviewPhotoItem | null>(null);

    const summary = useMemo(() => {
        let activeCount = 0;
        let completedCount = 0;
        let settledTotal = 0;
        let pendingTotal = 0;

        for (const q of quotes) {
            if (q.status === 'completed') {
                completedCount += 1;
            } else if (q.status !== 'cancelled') {
                activeCount += 1;
            }
            const cost = q.partner_settlement.partner_vehicle_cost || 0;
            if (cost > 0) {
                if (q.partner_settlement.settled) {
                    settledTotal += cost;
                } else {
                    pendingTotal += cost;
                }
            }
        }

        return {
            total: quotes.length,
            activeCount,
            completedCount,
            settledTotal,
            pendingTotal,
        };
    }, [quotes]);

    const filteredQuotes = useMemo(() => {
        if (filter === 'active') {
            return quotes.filter((q) => q.status !== 'completed' && q.status !== 'cancelled');
        }
        if (filter === 'completed') {
            return quotes.filter((q) => q.status === 'completed');
        }
        return quotes;
    }, [quotes, filter]);

    const replaceQuote = (updated: PartnerAssignedQuote) => {
        setQuotes((prev) => prev.map((q) => (q._id === updated._id ? updated : q)));
    };

    const handleStatusChange = async (
        quote: PartnerAssignedQuote,
        nextStatus: 'in_transit' | 'completed'
    ) => {
        const isStart = nextStatus === 'in_transit';
        const ok = await confirm({
            title: isStart ? '상차 완료 및 운송을 시작할까요?' : '운송·설치 완료로 처리할까요?',
            message: isStart
                ? `[${quote.quote_number}] 상태가 '운송·설치 중'으로 전환되며 관리자에게 알림이 전송됩니다.`
                : `[${quote.quote_number}] 상태가 '완료'로 전환되며 관리자에게 알림이 전송됩니다.`,
            confirmText: isStart ? '운송 시작' : '완료 처리',
            cancelText: '취소',
        });
        if (!ok) return;

        setBusyQuoteId(quote._id);
        const res = await updateAssignedDispatchStatus(quote._id, nextStatus);
        setBusyQuoteId(null);

        if (res.success && res.quote) {
            replaceQuote(res.quote);
            toast.success(
                isStart
                    ? '운송·설치 중 상태로 전환되었습니다.'
                    : '운송·설치 완료 처리가 접수되었습니다.'
            );
        } else {
            toast.error(res.error || '상태 변경에 실패했습니다.');
        }
    };

    const handlePhotoUpload = async (
        quote: PartnerAssignedQuote,
        e: React.ChangeEvent<HTMLInputElement>,
        source: 'camera' | 'file'
    ) => {
        const files = Array.from(e.target.files || []);
        e.target.value = '';
        if (files.length === 0) return;

        const category = photoCategoryByQuote[quote._id] || 'before_load';
        const rawCaption = (photoCaptionByQuote[quote._id] || '').trim();
        const targets = files.slice(0, 6);

        setUploadingQuoteId(quote._id);
        let uploadedCount = 0;
        let latestQuote: PartnerAssignedQuote | null = null;

        try {
            for (let i = 0; i < targets.length; i += 1) {
                const file = targets[i];
                setUploadProgressText(
                    targets.length > 1
                        ? `WebP 압축 업로드 중 (${i + 1}/${targets.length})...`
                        : 'WebP 압축 업로드 중...'
                );
                const { downloadURL } = await uploadImageAsWebP(file, 'logistics', {
                    maxSizeMB: 0.8,
                    maxWidthOrHeight: 1600,
                    initialQuality: 0.82,
                });
                const fallbackCaption =
                    source === 'camera'
                        ? `${PHOTO_CATEGORY_LABELS[category]} 현장 촬영`
                        : undefined;
                const res = await addAssignedDispatchPhoto(quote._id, {
                    url: downloadURL,
                    category,
                    caption: rawCaption || fallbackCaption,
                });
                if (res.success && res.quote) {
                    latestQuote = res.quote;
                    uploadedCount += 1;
                } else {
                    deleteStorageFileByUrl(downloadURL).catch(() => {});
                    toast.error(res.error || '사진 등록에 실패했습니다.');
                }
            }

            if (latestQuote) {
                replaceQuote(latestQuote);
                setPhotoCaptionByQuote((prev) => ({ ...prev, [quote._id]: '' }));
                toast.success(`${uploadedCount}장의 현장 사진이 등록되었습니다.`);
            }
        } catch (err) {
            console.error(err);
            toast.error(err instanceof Error ? err.message : '사진 업로드에 실패했습니다.');
        } finally {
            setUploadingQuoteId(null);
            setUploadProgressText('');
        }
    };

    const handleDeletePhoto = async (quote: PartnerAssignedQuote, url: string) => {
        const ok = await confirm({
            title: '현장 사진을 삭제할까요?',
            message: '등록한 현장 사진이 DB 및 이미지 서버에서 영구 삭제됩니다.',
            confirmText: '삭제',
            cancelText: '취소',
            danger: true,
        });
        if (!ok) return;

        setBusyQuoteId(quote._id);
        const res = await removeAssignedDispatchPhoto(quote._id, url);
        setBusyQuoteId(null);

        if (res.success && res.quote) {
            replaceQuote(res.quote);
            toast.success('현장 사진이 삭제되었습니다.');
        } else {
            toast.error(res.error || '사진 삭제에 실패했습니다.');
        }
    };

    return (
        <section className="space-y-6">
            {/* 상단 KPI 요약 */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5">
                    <p className="text-[11px] font-bold text-gray-500">전체 배차</p>
                    <p className="text-2xl font-black text-charcoal mt-1 tabular-nums">
                        {summary.total}
                        <span className="text-xs font-bold text-gray-500 ml-1">건</span>
                    </p>
                </div>
                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5">
                    <p className="text-[11px] font-bold text-amber-700">진행 예정 · 중</p>
                    <p className="text-2xl font-black text-amber-700 mt-1 tabular-nums">
                        {summary.activeCount}
                        <span className="text-xs font-bold text-amber-700/70 ml-1">건</span>
                    </p>
                </div>
                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5">
                    <p className="text-[11px] font-bold text-emerald-700">작업 완료</p>
                    <p className="text-2xl font-black text-emerald-700 mt-1 tabular-nums">
                        {summary.completedCount}
                        <span className="text-xs font-bold text-emerald-700/70 ml-1">건</span>
                    </p>
                </div>
                <div className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 col-span-2 lg:col-span-1">
                    <p className="text-[11px] font-bold text-[#9e7c38] flex items-center gap-1">
                        <Wallet className="w-3.5 h-3.5" />
                        내 용차 정산 합계
                    </p>
                    <p className="text-lg sm:text-xl font-black text-charcoal mt-1 tabular-nums font-mono">
                        ₩{(summary.settledTotal + summary.pendingTotal).toLocaleString()}
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5 tabular-nums">
                        완료 ₩{summary.settledTotal.toLocaleString()} · 대기 ₩
                        {summary.pendingTotal.toLocaleString()}
                    </p>
                </div>
            </div>

            {/* 헤더 & 필터 탭 */}
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="text-lg font-bold text-charcoal">
                    배정된 운송·설치 일정{' '}
                    <span className="text-[#9e7c38] tabular-nums">{filteredQuotes.length}</span>
                </h2>
                <div className="inline-flex rounded-full bg-white border border-gray-200 p-1 text-xs font-bold">
                    <button
                        type="button"
                        onClick={() => setFilter('all')}
                        className={`px-3.5 py-1.5 rounded-full transition-colors ${
                            filter === 'all'
                                ? 'bg-charcoal text-white'
                                : 'text-gray-600 hover:text-charcoal'
                        }`}
                    >
                        전체 ({summary.total})
                    </button>
                    <button
                        type="button"
                        onClick={() => setFilter('active')}
                        className={`px-3.5 py-1.5 rounded-full transition-colors ${
                            filter === 'active'
                                ? 'bg-amber-600 text-white'
                                : 'text-gray-600 hover:text-charcoal'
                        }`}
                    >
                        진행 중 ({summary.activeCount})
                    </button>
                    <button
                        type="button"
                        onClick={() => setFilter('completed')}
                        className={`px-3.5 py-1.5 rounded-full transition-colors ${
                            filter === 'completed'
                                ? 'bg-emerald-600 text-white'
                                : 'text-gray-600 hover:text-charcoal'
                        }`}
                    >
                        완료 ({summary.completedCount})
                    </button>
                </div>
            </div>

            {/* 목록 */}
            {filteredQuotes.length === 0 ? (
                <div className="bg-white rounded-3xl border border-dashed border-gray-200 p-12 text-center space-y-3">
                    <Clock className="w-8 h-8 text-gray-400 mx-auto" />
                    <p className="font-bold text-charcoal text-sm sm:text-base">
                        {quotes.length === 0
                            ? '현재 배정된 운송 일정이 없습니다.'
                            : '해당 조건의 운송 일정이 없습니다.'}
                    </p>
                    <p className="text-xs sm:text-sm text-gray-500">
                        관리자가 배차를 확정하면 이곳에 출발·도착 주소와 작품 정보가 즉시 표시됩니다.
                    </p>
                </div>
            ) : (
                <div className="space-y-5">
                    {filteredQuotes.map((q) => {
                        const badge = STATUS_LABEL[q.status] || STATUS_LABEL.pending;
                        const workDate =
                            q.dispatch.confirmed_date || q.desired_schedule_date || '일정 협의';
                        const canUploadPhotos = ['confirmed', 'in_transit', 'completed'].includes(
                            q.status
                        );
                        const selectedCategory = photoCategoryByQuote[q._id] || 'before_load';
                        const isUploading = uploadingQuoteId === q._id;
                        const isBusy = busyQuoteId === q._id;
                        const hasSettlement = q.partner_settlement.partner_vehicle_cost > 0;

                        return (
                            <article
                                key={q._id}
                                className="bg-white rounded-3xl border border-gray-100 shadow-sm p-5 sm:p-6 space-y-5"
                            >
                                {/* 카드 헤더 */}
                                <div className="flex flex-wrap items-start justify-between gap-3">
                                    <div>
                                        <div className="flex items-center gap-2 flex-wrap">
                                            <span className="text-xs font-black text-gray-500 tabular-nums">
                                                {q.quote_number}
                                            </span>
                                            <span
                                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-bold ${badge.className}`}
                                            >
                                                {badge.label}
                                            </span>
                                        </div>
                                        <h3 className="text-base sm:text-lg font-bold text-charcoal mt-1">
                                            {q.organization} · {q.name}
                                        </h3>
                                    </div>
                                    <div className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-charcoal bg-[#F7F6F3] px-3.5 py-2 rounded-xl">
                                        <Calendar className="w-4 h-4 text-[#9e7c38]" />
                                        <span>{workDate}</span>
                                        {q.dispatch.return_date && (
                                            <span className="text-gray-500 font-medium">
                                                ~ {q.dispatch.return_date}
                                            </span>
                                        )}
                                    </div>
                                </div>

                                {/* 주소 및 연락처 */}
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs sm:text-sm text-gray-700">
                                    <div className="flex items-start gap-2 bg-gray-50 rounded-2xl p-3.5">
                                        <MapPin className="w-4 h-4 text-[#9e7c38] shrink-0 mt-0.5" />
                                        <div className="space-y-1">
                                            <p className="font-bold text-charcoal">
                                                {REGION_LABEL[q.origin_region] || q.origin_region} →{' '}
                                                {REGION_LABEL[q.dest_region] || q.dest_region}
                                            </p>
                                            <p className="text-xs text-gray-600">
                                                출발: {q.dispatch.origin_detail_address || '관리자 확인 필요'}
                                            </p>
                                            <p className="text-xs text-gray-600">
                                                도착: {q.dispatch.dest_detail_address || '관리자 확인 필요'}
                                            </p>
                                        </div>
                                    </div>

                                    <div className="space-y-2 bg-gray-50 rounded-2xl p-3.5">
                                        <div className="flex items-center gap-2">
                                            <Package className="w-4 h-4 text-[#9e7c38] shrink-0" />
                                            <span className="font-bold text-charcoal">
                                                총 {q.total_pieces}점
                                            </span>
                                        </div>
                                        <div className="flex items-center gap-2">
                                            <Phone className="w-4 h-4 text-[#9e7c38] shrink-0" />
                                            <a
                                                href={`tel:${q.phone}`}
                                                className="font-bold text-charcoal underline underline-offset-4 hover:text-[#9e7c38]"
                                            >
                                                {q.phone}
                                            </a>
                                        </div>
                                        {q.dispatch.handler_team && (
                                            <p className="text-xs text-gray-600">
                                                투입팀: {q.dispatch.handler_team}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                {q.dispatch.dispatch_memo && (
                                    <p className="text-xs sm:text-sm text-gray-700 bg-[#F4F1EE]/70 border border-[#C5A059]/25 rounded-2xl px-4 py-3 leading-relaxed">
                                        <strong className="text-[#9e7c38] mr-1.5">배차 전달사항:</strong>
                                        {q.dispatch.dispatch_memo}
                                    </p>
                                )}

                                {/* 본인 용차 정산 내역 (관리자 입력 시에만 노출 · 타 원가 완전 격리) */}
                                {hasSettlement && (
                                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-[#FBF9F5] border border-[#C5A059]/30 px-4 py-3">
                                        <div className="flex items-center gap-2 text-xs sm:text-sm">
                                            <Wallet className="w-4 h-4 text-[#9e7c38] shrink-0" />
                                            <span className="font-bold text-gray-700">배정 용차 정산액</span>
                                            <span className="font-mono font-black text-charcoal tabular-nums">
                                                ₩{q.partner_settlement.partner_vehicle_cost.toLocaleString()}
                                            </span>
                                        </div>
                                        {q.partner_settlement.settled ? (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold">
                                                <CheckCircle2 className="w-3.5 h-3.5" />
                                                정산 완료
                                                {q.partner_settlement.settled_at
                                                    ? ` (${new Date(q.partner_settlement.settled_at).toLocaleDateString('ko-KR')})`
                                                    : ''}
                                            </span>
                                        ) : (
                                            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 text-[11px] font-bold">
                                                <Clock className="w-3.5 h-3.5" />
                                                정산 대기
                                            </span>
                                        )}
                                    </div>
                                )}

                                {/* 상태 전이 액션 버튼 */}
                                {(q.status === 'confirmed' || q.status === 'in_transit') && (
                                    <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                                        <p className="text-xs text-gray-500">
                                            현장 진행 단계를 누르면 관리자에게 즉시 알림이 전달됩니다.
                                        </p>
                                        {q.status === 'confirmed' && (
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => handleStatusChange(q, 'in_transit')}
                                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-[#C5A059] hover:bg-[#b08d47] text-black text-xs sm:text-sm font-black transition-colors disabled:opacity-50"
                                            >
                                                <Play className="w-4 h-4" />
                                                상차 완료 · 운송 시작
                                            </button>
                                        )}
                                        {q.status === 'in_transit' && (
                                            <button
                                                type="button"
                                                disabled={isBusy}
                                                onClick={() => handleStatusChange(q, 'completed')}
                                                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-charcoal hover:bg-black text-white text-xs sm:text-sm font-black transition-colors disabled:opacity-50"
                                            >
                                                <CheckCircle2 className="w-4 h-4" />
                                                운송 · 설치 완료 처리
                                            </button>
                                        )}
                                    </div>
                                )}

                                {/* 현장 컨디션 사진 (상차 전 / 설치 후) */}
                                <div className="pt-4 border-t border-gray-100 space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2">
                                        <h4 className="text-xs sm:text-sm font-bold text-charcoal flex items-center gap-1.5">
                                            <Truck className="w-4 h-4 text-[#9e7c38]" />
                                            현장 · 작품 사진 ({q.site_photos.length}장)
                                        </h4>
                                        {isUploading && (
                                            <span className="text-xs font-bold text-[#9e7c38]">
                                                {uploadProgressText}
                                            </span>
                                        )}
                                    </div>

                                    {canUploadPhotos && (
                                        <div className="rounded-2xl bg-gray-50 p-3.5 space-y-3">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setPhotoCategoryByQuote((prev) => ({
                                                            ...prev,
                                                            [q._id]: 'before_load',
                                                        }))
                                                    }
                                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                                                        selectedCategory === 'before_load'
                                                            ? 'bg-charcoal text-white border-charcoal'
                                                            : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                                                    }`}
                                                >
                                                    상차 전 컨디션
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setPhotoCategoryByQuote((prev) => ({
                                                            ...prev,
                                                            [q._id]: 'after_install',
                                                        }))
                                                    }
                                                    className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition-colors ${
                                                        selectedCategory === 'after_install'
                                                            ? 'bg-charcoal text-white border-charcoal'
                                                            : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-100'
                                                    }`}
                                                >
                                                    설치 완료
                                                </button>
                                            </div>

                                            <div className="flex flex-col sm:flex-row gap-2">
                                                <input
                                                    type="text"
                                                    value={photoCaptionByQuote[q._id] || ''}
                                                    onChange={(e) =>
                                                        setPhotoCaptionByQuote((prev) => ({
                                                            ...prev,
                                                            [q._id]: e.target.value,
                                                        }))
                                                    }
                                                    placeholder="짧은 메모 (선택, 예: 프레임 우측 모서리 이상 없음)"
                                                    className="flex-1 px-3 py-2 rounded-xl border border-gray-200 bg-white text-xs sm:text-sm focus:outline-none focus:ring-1 focus:ring-charcoal"
                                                />
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <label
                                                        className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-charcoal text-white text-xs font-bold cursor-pointer hover:bg-black transition-colors ${
                                                            isUploading ? 'opacity-50 pointer-events-none' : ''
                                                        }`}
                                                    >
                                                        <Camera className="w-3.5 h-3.5" />
                                                        사진 촬영
                                                        <input
                                                            type="file"
                                                            accept="image/*"
                                                            capture="environment"
                                                            className="sr-only"
                                                            disabled={isUploading}
                                                            onChange={(e) => handlePhotoUpload(q, e, 'camera')}
                                                        />
                                                    </label>
                                                    <label
                                                        className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-gray-300 text-charcoal text-xs font-bold cursor-pointer hover:bg-gray-100 transition-colors ${
                                                            isUploading ? 'opacity-50 pointer-events-none' : ''
                                                        }`}
                                                    >
                                                        <ImagePlus className="w-3.5 h-3.5" />
                                                        파일 선택
                                                        <input
                                                            type="file"
                                                            accept="image/*"
                                                            multiple
                                                            className="sr-only"
                                                            disabled={isUploading}
                                                            onChange={(e) => handlePhotoUpload(q, e, 'file')}
                                                        />
                                                    </label>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    {q.site_photos.length > 0 && (
                                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                                            {q.site_photos.map((photo, idx) => {
                                                const isOwn =
                                                    (photo.category === 'before_load' ||
                                                        photo.category === 'after_install') &&
                                                    typeof photo.uploadedBy === 'string' &&
                                                    photo.uploadedBy.startsWith('[물류파트너]');
                                                const catLabel =
                                                    PHOTO_CATEGORY_LABELS[photo.category] || '현장';
                                                return (
                                                    <div
                                                        key={`${photo.url}-${idx}`}
                                                        className="group relative rounded-2xl overflow-hidden border border-gray-200 bg-gray-100 aspect-square"
                                                    >
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setPreviewPhoto({
                                                                    url: photo.url,
                                                                    caption: photo.caption,
                                                                    categoryLabel: catLabel,
                                                                    uploadedBy: photo.uploadedBy,
                                                                    uploadedAt: photo.uploadedAt,
                                                                })
                                                            }
                                                            aria-label={`${catLabel} 사진 크게 보기`}
                                                            className="w-full h-full block"
                                                        >
                                                            {/* eslint-disable-next-line @next/next/no-img-element */}
                                                            <img
                                                                src={photo.url}
                                                                alt={photo.caption || catLabel}
                                                                className="w-full h-full object-cover"
                                                            />
                                                            <span className="absolute inset-0 bg-black/0 group-hover:bg-black/25 transition-colors flex items-center justify-center">
                                                                <ZoomIn className="w-5 h-5 text-white opacity-0 group-hover:opacity-100 transition-opacity" />
                                                            </span>
                                                        </button>
                                                        <span className="absolute top-2 left-2 px-2 py-0.5 rounded-full bg-black/70 text-white text-[10px] font-bold">
                                                            {catLabel}
                                                        </span>
                                                        {isOwn && (
                                                            <button
                                                                type="button"
                                                                disabled={isBusy}
                                                                onClick={() =>
                                                                    handleDeletePhoto(q, photo.url)
                                                                }
                                                                aria-label="등록한 사진 삭제"
                                                                className="absolute top-2 right-2 p-1.5 rounded-full bg-black/70 text-white hover:bg-red-600 transition-colors"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        )}
                                                        {photo.caption && (
                                                            <p className="absolute inset-x-0 bottom-0 px-2 py-1 bg-black/60 text-white text-[10px] truncate">
                                                                {photo.caption}
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                        </div>
                                    )}
                                </div>
                            </article>
                        );
                    })}
                </div>
            )}

            <LogisticsPhotoLightboxModal
                photo={previewPhoto}
                onClose={() => setPreviewPhoto(null)}
            />
        </section>
    );
}
