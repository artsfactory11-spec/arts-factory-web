'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
    ArrowRight,
    Check,
    Copy,
    GitMerge,
    Link2,
    Loader2,
    Search,
    X,
} from 'lucide-react';
import { copyText } from '@/lib/clipboard';
import {
    getMergeCandidateUsers,
    mergeAccountsAdmin,
    type MergeCandidateUser,
    type MergeSummary,
} from '@/app/actions/artist-claim';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export interface ClaimLinkModalData {
    claimUrl: string;
    artistName: string;
    artistEmail?: string;
    artworkCount: number;
    expiresAt: string;
}

interface ArtistClaimLinkModalProps {
    data: ClaimLinkModalData | null;
    onClose: () => void;
}

export function ArtistClaimLinkModal({ data, onClose }: ArtistClaimLinkModalProps) {
    const toast = useToast();
    const [copiedUrl, setCopiedUrl] = useState(false);
    const [copiedGuide, setCopiedGuide] = useState(false);
    const dialogRef = useFocusTrap<HTMLDivElement>(Boolean(data), onClose);

    if (!data) return null;

    const expiryLabel = new Date(data.expiresAt).toLocaleDateString('ko-KR', {
        year: 'numeric',
        month: 'long',
        day: 'numeric',
    });

    const guideText = `[아트팩토리] ${data.artistName} 작가님 전용 계정 연결 초대\n\n안녕하세요, 아트팩토리입니다.\n등록된 ${data.artistName} 작가님의 작품(${data.artworkCount}점)과 프로필을 본인 계정으로 간편하게 연결하실 수 있는 1회용 링크입니다.\n\n아래 링크를 눌러 평소 사용하시는 카카오·네이버·Google 또는 이메일로 로그인하시면 바로 연결됩니다.\n${data.claimUrl}\n\n※ 보안을 위해 ${expiryLabel}까지 1회만 사용 가능합니다.`;

    const handleCopyUrl = async () => {
        const ok = await copyText(data.claimUrl);
        if (ok) {
            setCopiedUrl(true);
            toast.success('초대 링크가 복사되었습니다.');
            setTimeout(() => setCopiedUrl(false), 2000);
        } else {
            toast.error('복사에 실패했습니다. 링크를 직접 드래그해 복사해 주세요.');
        }
    };

    const handleCopyGuide = async () => {
        const ok = await copyText(guideText);
        if (ok) {
            setCopiedGuide(true);
            toast.success('카카오톡 전달용 안내 문구가 복사되었습니다.');
            setTimeout(() => setCopiedGuide(false), 2000);
        } else {
            toast.error('복사에 실패했습니다. 문구를 직접 드래그해 복사해 주세요.');
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
            onClick={onClose}
        >
            <div
                ref={dialogRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-label="작가 전용 초대 링크 발급 완료"
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto overscroll-contain p-6 sm:p-8 shadow-2xl space-y-5"
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-full bg-[#F4F1EE] text-[#9e7c38] flex items-center justify-center shrink-0">
                            <Link2 className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-lg font-bold text-gray-900">
                                작가 전용 1회용 초대 링크
                            </h3>
                            <p className="text-xs text-gray-600">
                                {data.artistName} 작가 · 작품 {data.artworkCount}점 · {expiryLabel} 만료
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="닫기"
                        className="p-1.5 text-gray-400 hover:text-black rounded-lg"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-700 block">
                        초대 링크 (재발급 시 기존 링크는 자동 만료됩니다)
                    </label>
                    <div className="flex items-center gap-2">
                        <input
                            type="text"
                            readOnly
                            value={data.claimUrl}
                            className="flex-1 px-3 py-2.5 rounded-xl bg-gray-50 border border-gray-200 text-xs font-mono text-gray-800 select-all"
                        />
                        <button
                            type="button"
                            onClick={handleCopyUrl}
                            className="px-3.5 py-2.5 rounded-xl bg-gray-100 hover:bg-black hover:text-white text-gray-800 text-xs font-bold transition-colors inline-flex items-center gap-1.5 shrink-0"
                        >
                            {copiedUrl ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                            {copiedUrl ? '복사됨' : '링크 복사'}
                        </button>
                    </div>
                </div>

                <div className="space-y-2">
                    <label className="text-xs font-bold text-gray-700 block">
                        카카오톡 · 문자 전달용 안내 문구
                    </label>
                    <pre className="whitespace-pre-wrap rounded-2xl bg-[#FBF9F5] border border-[#C5A059]/30 p-4 text-xs text-gray-800 font-sans leading-relaxed select-all">
                        {guideText}
                    </pre>
                </div>

                <div className="flex gap-2.5">
                    <button
                        type="button"
                        onClick={handleCopyGuide}
                        className="flex-1 py-3 bg-black text-white rounded-xl text-xs font-bold hover:bg-[#C5A059] hover:text-black transition-colors inline-flex items-center justify-center gap-2"
                    >
                        {copiedGuide ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                        {copiedGuide ? '안내 문구 복사됨' : '카톡 안내 문구 전체 복사'}
                    </button>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-5 py-3 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-200"
                    >
                        닫기
                    </button>
                </div>
            </div>
        </div>
    );
}

interface AccountMergeModalProps {
    open: boolean;
    initialTargetId?: string;
    onClose: () => void;
    onMerged: (summary: MergeSummary) => void;
}

export function AccountMergeModal({
    open,
    initialTargetId,
    onClose,
    onMerged,
}: AccountMergeModalProps) {
    const toast = useToast();
    const confirm = useConfirm();
    const [loading, setLoading] = useState(false);
    const [merging, setMerging] = useState(false);
    const [users, setUsers] = useState<MergeCandidateUser[]>([]);
    const [targetId, setTargetId] = useState(initialTargetId || '');
    const [sourceId, setSourceId] = useState('');
    const [targetQuery, setTargetQuery] = useState('');
    const [sourceQuery, setSourceQuery] = useState('');

    const dialogRef = useFocusTrap<HTMLDivElement>(open, onClose);

    useEffect(() => {
        if (!open) return;
        let active = true;
        Promise.resolve().then(() => {
            if (!active) return;
            setLoading(true);
            setTargetId(initialTargetId || '');
            setSourceId('');
            setTargetQuery('');
            setSourceQuery('');
        });
        getMergeCandidateUsers().then((res) => {
            if (!active) return;
            if (res.success) {
                setUsers(res.users);
            } else {
                toast.error(res.error || '병합 후보 목록을 불러오지 못했습니다.');
            }
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [open, initialTargetId, toast]);

    const targetUser = useMemo(() => users.find((u) => u._id === targetId) || null, [users, targetId]);
    const sourceUser = useMemo(() => users.find((u) => u._id === sourceId) || null, [users, sourceId]);

    const filteredTargets = useMemo(() => {
        const q = targetQuery.trim().toLowerCase();
        return users.filter((u) => {
            if (u._id === sourceId) return false;
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                u.phone.toLowerCase().includes(q)
            );
        });
    }, [users, targetQuery, sourceId]);

    const filteredSources = useMemo(() => {
        const q = sourceQuery.trim().toLowerCase();
        return users.filter((u) => {
            if (u._id === targetId) return false;
            if (!q) return true;
            return (
                u.name.toLowerCase().includes(q) ||
                u.email.toLowerCase().includes(q) ||
                u.phone.toLowerCase().includes(q)
            );
        });
    }, [users, sourceQuery, targetId]);

    if (!open) return null;

    const handleMerge = async () => {
        if (!targetUser || !sourceUser) {
            toast.error('유지할 대표 계정과 흡수할 계정을 모두 선택해 주세요.');
            return;
        }
        const ok = await confirm({
            title: '계정 병합을 실행할까요?',
            message: `[흡수·정리] ${sourceUser.name} (${sourceUser.email})\n→ [유지·대표] ${targetUser.name} (${targetUser.email})\n\n작품 ${sourceUser.artworkCount}점, 주문·문의·소셜 로그인 수단이 대표 계정으로 통합되며 흡수된 계정은 비활성화됩니다. 되돌릴 수 없습니다.`,
            confirmText: '병합 실행',
            cancelText: '취소',
            danger: true,
        });
        if (!ok) return;

        setMerging(true);
        const res = await mergeAccountsAdmin(targetUser._id, sourceUser._id);
        setMerging(false);

        if (res.success && res.summary) {
            toast.success(
                `병합 완료: ${res.summary.targetName} 계정으로 작품 ${res.summary.movedArtworks}건·주문 ${res.summary.movedOrders}건이 통합되었습니다.`
            );
            onMerged(res.summary);
            onClose();
        } else {
            toast.error(res.error || '계정 병합에 실패했습니다.');
        }
    };

    return (
        <div
            className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
            onClick={onClose}
        >
            <div
                ref={dialogRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-label="계정 병합 및 이관"
                onClick={(e) => e.stopPropagation()}
                className="bg-white rounded-3xl max-w-4xl w-full max-h-[90dvh] overflow-y-auto overscroll-contain p-6 sm:p-8 shadow-2xl space-y-6"
            >
                <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2.5">
                        <div className="w-10 h-10 rounded-full bg-black text-white flex items-center justify-center shrink-0">
                            <GitMerge className="w-5 h-5" />
                        </div>
                        <div>
                            <h3 className="text-lg sm:text-xl font-bold text-gray-900">
                                계정 병합 · 작품/로그인 이관
                            </h3>
                            <p className="text-xs text-gray-600 mt-0.5">
                                유지할 대표 계정(기존 URL·작품 보존)으로 다른 계정의 로그인 수단(소셜/이메일)·작품·주문·문의를 모두 통합합니다.
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        aria-label="닫기"
                        className="p-1.5 text-gray-400 hover:text-black rounded-lg"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {loading ? (
                    <div className="py-16 text-center text-sm text-gray-500 flex items-center justify-center gap-2">
                        <Loader2 className="w-4 h-4 animate-spin" />
                        계정 목록을 불러오는 중입니다...
                    </div>
                ) : (
                    <>
                        {/* 선택 결과 미리보기 */}
                        <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] items-center gap-3 p-4 rounded-2xl bg-[#F7F6F3] border border-gray-200 text-xs">
                            <div className="p-3 rounded-xl bg-white border border-gray-200">
                                <span className="text-[10px] font-black text-emerald-700 uppercase">
                                    1. 유지할 대표 계정 (Target)
                                </span>
                                {targetUser ? (
                                    <div className="mt-1 space-y-0.5">
                                        <p className="font-bold text-sm text-black">{targetUser.name}</p>
                                        <p className="text-gray-600 truncate">{targetUser.email}</p>
                                        <p className="text-gray-500">
                                            {targetUser.role === 'partner' ? '작가(파트너)' : '일반회원'} · 작품{' '}
                                            <strong className="text-black">{targetUser.artworkCount}</strong>점
                                        </p>
                                    </div>
                                ) : (
                                    <p className="text-gray-400 mt-1">아래에서 선택해 주세요</p>
                                )}
                            </div>
                            <ArrowRight className="w-5 h-5 text-gray-400 rotate-90 md:rotate-180 mx-auto" />
                            <div className="p-3 rounded-xl bg-white border border-amber-200">
                                <span className="text-[10px] font-black text-amber-700 uppercase">
                                    2. 흡수·정리할 계정 (Source)
                                </span>
                                {sourceUser ? (
                                    <div className="mt-1 space-y-0.5">
                                        <p className="font-bold text-sm text-black">{sourceUser.name}</p>
                                        <p className="text-gray-600 truncate">{sourceUser.email}</p>
                                        <p className="text-gray-500">
                                            {sourceUser.role === 'partner' ? '작가(파트너)' : '일반회원'} · 작품{' '}
                                            <strong className="text-black">{sourceUser.artworkCount}</strong>점
                                            {sourceUser.providers.length > 0 &&
                                                ` · ${sourceUser.providers.join('/')}`}
                                        </p>
                                    </div>
                                ) : (
                                    <p className="text-gray-400 mt-1">아래에서 선택해 주세요</p>
                                )}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                            {/* Target 선택 리스트 */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-gray-800 block">
                                    대표 계정 선택 (가상 작가 계정 권장)
                                </label>
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={targetQuery}
                                        onChange={(e) => setTargetQuery(e.target.value)}
                                        placeholder="이름 또는 이메일 검색..."
                                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-gray-200 focus:outline-none focus:border-black"
                                    />
                                </div>
                                <div className="border border-gray-200 rounded-2xl max-h-60 overflow-y-auto divide-y divide-gray-100">
                                    {filteredTargets.slice(0, 60).map((u) => (
                                        <button
                                            key={`t-${u._id}`}
                                            type="button"
                                            onClick={() => setTargetId(u._id)}
                                            className={`w-full text-left px-3 py-2.5 text-xs transition-colors ${
                                                targetId === u._id
                                                    ? 'bg-emerald-50 border-l-4 border-emerald-600'
                                                    : 'hover:bg-gray-50'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-bold text-gray-900 truncate">
                                                    {u.name}
                                                </span>
                                                <span className="text-[10px] font-bold text-gray-500 shrink-0">
                                                    작품 {u.artworkCount}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                                <span className="text-[11px] text-gray-600 truncate max-w-[200px]">
                                                    {u.email}
                                                </span>
                                                {u.isVirtualEmail && (
                                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                                        가상
                                                    </span>
                                                )}
                                                {u.providers.length > 0 && (
                                                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
                                                        {u.providers.join('/')}
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Source 선택 리스트 */}
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-gray-800 block">
                                    흡수할 계정 선택 (신규 가입 계정 또는 중복 작가)
                                </label>
                                <div className="relative">
                                    <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                    <input
                                        type="text"
                                        value={sourceQuery}
                                        onChange={(e) => setSourceQuery(e.target.value)}
                                        placeholder="이름 또는 이메일 검색..."
                                        className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-gray-200 focus:outline-none focus:border-black"
                                    />
                                </div>
                                <div className="border border-gray-200 rounded-2xl max-h-60 overflow-y-auto divide-y divide-gray-100">
                                    {filteredSources.slice(0, 60).map((u) => (
                                        <button
                                            key={`s-${u._id}`}
                                            type="button"
                                            onClick={() => setSourceId(u._id)}
                                            className={`w-full text-left px-3 py-2.5 text-xs transition-colors ${
                                                sourceId === u._id
                                                    ? 'bg-amber-50 border-l-4 border-amber-600'
                                                    : 'hover:bg-gray-50'
                                            }`}
                                        >
                                            <div className="flex items-center justify-between gap-2">
                                                <span className="font-bold text-gray-900 truncate">
                                                    {u.name}
                                                </span>
                                                <span className="text-[10px] font-bold text-gray-500 shrink-0">
                                                    작품 {u.artworkCount}
                                                </span>
                                            </div>
                                            <div className="flex items-center gap-1.5 mt-0.5 flex-wrap">
                                                <span className="text-[11px] text-gray-600 truncate max-w-[200px]">
                                                    {u.email}
                                                </span>
                                                {u.isVirtualEmail && (
                                                    <span className="px-1.5 py-0.5 rounded bg-amber-100 text-amber-800 text-[10px] font-bold">
                                                        가상
                                                    </span>
                                                )}
                                                {u.providers.length > 0 && (
                                                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-bold">
                                                        {u.providers.join('/')}
                                                    </span>
                                                )}
                                            </div>
                                        </button>
                                    ))}
                                </div>
                            </div>
                        </div>

                        <div className="flex justify-end gap-2.5 pt-2 border-t border-gray-100">
                            <button
                                type="button"
                                onClick={onClose}
                                className="px-5 py-2.5 rounded-xl bg-gray-100 text-gray-700 text-xs font-bold hover:bg-gray-200"
                            >
                                취소
                            </button>
                            <button
                                type="button"
                                disabled={!targetUser || !sourceUser || merging}
                                onClick={handleMerge}
                                className="px-6 py-2.5 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors disabled:opacity-40 inline-flex items-center gap-2"
                            >
                                {merging ? (
                                    <Loader2 className="w-4 h-4 animate-spin" />
                                ) : (
                                    <GitMerge className="w-4 h-4" />
                                )}
                                선택한 두 계정 병합 실행
                            </button>
                        </div>
                    </>
                )}
            </div>
        </div>
    );
}
