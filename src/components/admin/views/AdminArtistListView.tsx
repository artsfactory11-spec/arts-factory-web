"use client";

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
    Search,
    Mail,
    Phone,
    Calendar,
    ExternalLink,
    User as UserIcon,
    ChevronRight,
    MapPin,
    Instagram,
    Star,
    Loader2,
    Landmark,
    Copy,
    Truck,
    Link2,
    GitMerge,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { toggleArtistSpotlight, updatePartnerStatus, deleteArtist } from '@/app/actions/admin';
import { issueArtistClaimLink } from '@/app/actions/artist-claim';
import {
    AccountMergeModal,
    ArtistClaimLinkModal,
    type ClaimLinkModalData,
} from './ArtistClaimMergeModals';
import { deleteStorageFileByUrl } from '@/lib/upload';
import { Check, X, Trash2 } from 'lucide-react';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export interface IArtist {
    _id: string;
    name: string;
    email?: string;
    phone?: string;
    artist_specialty?: string;
    status?: 'approved' | 'rejected' | 'pending';
    role?: string;
    partnerType?: 'artist' | 'logistics' | null;
    logistics_profile?: {
        companyName?: string;
        vehicleType?: string;
        vehicleNumber?: string;
        serviceRegions?: string[];
        hasLiftGate?: boolean;
        hasCargoInsurance?: boolean;
        bio?: string;
    };
    avatar_url?: string;
    signature_url?: string;
    isSpotlight?: boolean;
    activity_region?: string;
    activity_material?: string;
    activity_exhibitions?: string;
    artist_bio?: string;
    instagram_url?: string;
    youtube_url?: string;
    blog_url?: string;
    tiktok_url?: string;
    settlement_bank?: {
        bankName?: string;
        accountNumber?: string;
        accountHolder?: string;
        taxType?: 'individual_33' | 'business_vat';
        businessNumber?: string;
    };
    createdAt: string | Date;
}

interface AdminArtistListViewProps {
    users: IArtist[];
    onEdit?: (artist: IArtist) => void;
}

const AdminArtistListView = ({ users: initialUsers, onEdit }: AdminArtistListViewProps) => {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();
    const [users, setUsers] = useState(initialUsers);
    useEffect(() => {
        setUsers(initialUsers);
    }, [initialUsers]);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
    const [typeFilter, setTypeFilter] = useState<'all' | 'artist' | 'logistics'>('all');
    const [loadingId, setLoadingId] = useState<string | null>(null);
    const [rejectTarget, setRejectTarget] = useState<IArtist | null>(null);
    const [rejectReason, setRejectReason] = useState('');
    const [claimModalData, setClaimModalData] = useState<ClaimLinkModalData | null>(null);
    const [mergeTargetId, setMergeTargetId] = useState<string | null>(null);

    const handleIssueClaimLink = async (user: IArtist) => {
        setLoadingId(user._id);
        try {
            const res = await issueArtistClaimLink(user._id);
            if (res.success && res.claimUrl && res.expiresAt) {
                setClaimModalData({
                    claimUrl: res.claimUrl,
                    artistName: res.artistName || user.name,
                    artistEmail: res.artistEmail || user.email,
                    artworkCount: res.artworkCount ?? 0,
                    expiresAt: res.expiresAt,
                });
            } else {
                toast.error(res.error || '초대 링크 발급에 실패했습니다.');
            }
        } finally {
            setLoadingId(null);
        }
    };

    const closeRejectModal = useCallback(() => setRejectTarget(null), []);
    const rejectDialogRef = useFocusTrap<HTMLDivElement>(Boolean(rejectTarget), closeRejectModal);

    const statusCounts = useMemo(
        () => ({
            all: users.length,
            pending: users.filter((u) => u.status === 'pending').length,
            approved: users.filter((u) => u.status === 'approved').length,
            rejected: users.filter((u) => u.status === 'rejected').length,
        }),
        [users]
    );

    const filteredUsers = users.filter((user) => {
        if (statusFilter !== 'all' && user.status !== statusFilter) return false;
        const pType = user.partnerType === 'logistics' ? 'logistics' : 'artist';
        if (typeFilter !== 'all' && pType !== typeFilter) return false;
        const q = searchTerm.trim().toLowerCase();
        if (!q) return true;
        return (
            user.name?.toLowerCase().includes(q) ||
            user.email?.toLowerCase().includes(q) ||
            user.artist_specialty?.toLowerCase().includes(q) ||
            user.logistics_profile?.companyName?.toLowerCase().includes(q) ||
            user.logistics_profile?.vehicleNumber?.toLowerCase().includes(q)
        );
    });

    const handleUpdateStatus = async (id: string, status: 'approved' | 'rejected', reason?: string) => {
        if (status === 'rejected' && reason === undefined) {
            const target = users.find((u) => u._id === id) || null;
            if (target) {
                setRejectTarget(target);
                setRejectReason('');
                return;
            }
        }
        setLoadingId(id);
        try {
            const res = await updatePartnerStatus(id, status, reason);
            if (res.success) {
                setUsers((prev) =>
                    prev.map((u) => {
                        if (u._id === id) {
                            return {
                                ...u,
                                status,
                                role: status === 'approved' ? 'partner' : 'user',
                                isSpotlight: status === 'approved' ? u.isSpotlight : false,
                            };
                        }
                        return u;
                    })
                );
                toast.success(status === 'approved' ? '파트너 작가가 승인되었습니다.' : '파트너 신청이 보완 요청(반려)되었습니다.');
                router.refresh();
            } else {
                toast.error(res.error || '상태 변경에 실패했습니다.');
            }
        } finally {
            setLoadingId(null);
        }
    };

    const handleConfirmRejectPartner = async () => {
        if (!rejectTarget) return;
        const targetId = rejectTarget._id;
        const finalReason =
            rejectReason.trim() || '작가 소개 또는 포트폴리오 정보를 보완하여 다시 신청해 주세요.';
        setRejectTarget(null);
        setRejectReason('');
        await handleUpdateStatus(targetId, 'rejected', finalReason);
    };

    const handleDelete = async (user: IArtist) => {
        const ok = await confirm({
            title: '작가 삭제',
            message: `'${user.name}' 작가를 정말로 삭제하시겠습니까?\n이 작업은 되돌릴 수 없습니다.`,
            confirmText: '삭제',
            danger: true,
        });
        if (!ok) return;

        setLoadingId(user._id);
        try {
            const res = await deleteArtist(user._id);
            if (res.success) {
                if (res.deletedUrls && res.deletedUrls.length > 0) {
                    Promise.allSettled(res.deletedUrls.map((u) => deleteStorageFileByUrl(u)));
                }
                setUsers(prev => prev.filter(u => u._id !== user._id));
                toast.success('작가가 삭제되었습니다.');
                router.refresh();
            } else {
                toast.error('작가 삭제에 실패했습니다: ' + res.error);
            }
        } finally {
            setLoadingId(null);
        }
    };

    const handleToggleSpotlight = async (id: string, isSpotlight: boolean) => {
        setLoadingId(id);
        try {
            const res = await toggleArtistSpotlight(id, isSpotlight);
            if (res.success) {
                // 한 명만 spotlight일 수 있으므로 전체 업데이트
                setUsers(prev => prev.map(u => {
                    if (u._id === id) return { ...u, isSpotlight };
                    if (isSpotlight) return { ...u, isSpotlight: false };
                    return u;
                }));
                toast.success(isSpotlight ? '스포트라이트 작가로 지정되었습니다.' : '스포트라이트 지정이 해제되었습니다.');
                router.refresh();
            } else {
                toast.error(res.error || '스포트라이트 변경에 실패했습니다.');
            }
        } finally {
            setLoadingId(null);
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Control Bar */}
            <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                        {(
                            [
                                { id: 'all', label: `전체 (${statusCounts.all})` },
                                { id: 'pending', label: `승인 대기 (${statusCounts.pending})` },
                                { id: 'approved', label: `승인됨 (${statusCounts.approved})` },
                                { id: 'rejected', label: `반려됨 (${statusCounts.rejected})` },
                            ] as const
                        ).map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setStatusFilter(tab.id)}
                                className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                                    statusFilter === tab.id
                                        ? 'bg-black text-white'
                                        : 'bg-white border border-gray-200 text-gray-700 hover:border-black'
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>
                    <div className="flex items-center gap-1.5 bg-gray-100 rounded-full p-1">
                        {(
                            [
                                { id: 'all', label: '유형 전체' },
                                { id: 'artist', label: '작가' },
                                { id: 'logistics', label: '물류차량' },
                            ] as const
                        ).map((t) => (
                            <button
                                key={t.id}
                                type="button"
                                onClick={() => setTypeFilter(t.id)}
                                className={`px-3 py-1 rounded-full text-[11px] font-bold transition-colors ${
                                    typeFilter === t.id
                                        ? 'bg-white text-black shadow-sm'
                                        : 'text-gray-600 hover:text-black'
                                }`}
                            >
                                {t.label}
                            </button>
                        ))}
                    </div>
                </div>
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="relative flex-1 max-w-md group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600 group-focus-within:text-black transition-colors" />
                        <input
                            type="text"
                            aria-label="작가명, 이메일, 전문분야 검색"
                            placeholder="작가명, 이메일, 전문분야 검색"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-12 pr-4 py-3 bg-white border border-gray-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-black/5 focus:border-black transition-all shadow-sm"
                        />
                    </div>
                    <div className="text-sm font-bold text-gray-600 uppercase tracking-widest">
                        총 <span className="text-black">{filteredUsers.length}</span> 명의 작가
                    </div>
                </div>
            </div>

            {/* List Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-6">
                {filteredUsers.map((user) => (
                    <div key={user._id} className="bg-white rounded-[32px] border border-gray-100 p-8 shadow-sm hover:shadow-md transition-all group relative">
                        {/* Card Click Area */}

                        <div className="flex items-start justify-between mb-8">
                            <div className="flex items-center gap-4 cursor-pointer" onClick={() => onEdit && onEdit(user)}>
                                <div className="w-16 h-16 rounded-2xl overflow-hidden bg-gray-50 border border-gray-100 flex-shrink-0 relative">
                                    {user.avatar_url ? (
                                        <Image src={user.avatar_url} alt={`${user.name} 작가 프로필`} fill className="object-cover" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center text-gray-500">
                                            <UserIcon className="w-8 h-8" />
                                        </div>
                                    )}
                                </div>
                                <div>
                                    <div className="flex items-center gap-2 flex-wrap">
                                        <h3 className="text-xl font-black text-gray-900 group-hover:text-black transition-colors">
                                            {user.partnerType === 'logistics'
                                                ? user.logistics_profile?.companyName || user.name
                                                : `${user.name} 작가`}
                                        </h3>
                                        <span
                                            className={`text-[10px] px-2 py-0.5 rounded-full font-black ${
                                                user.partnerType === 'logistics'
                                                    ? 'bg-[#F4F1EE] text-[#9e7c38] border border-[#C5A059]/30'
                                                    : 'bg-gray-100 text-gray-700'
                                            }`}
                                        >
                                            {user.partnerType === 'logistics' ? '물류차량' : '작가'}
                                        </span>
                                        {user.status === 'approved' && user.partnerType !== 'logistics' && (
                                            <button
                                                type="button"
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    handleToggleSpotlight(user._id, !user.isSpotlight);
                                                }}
                                                disabled={loadingId === user._id}
                                                className={`p-2 rounded-xl transition-all shadow-sm ${user.isSpotlight
                                                    ? 'bg-yellow-50 text-yellow-400 border border-yellow-100'
                                                    : 'bg-gray-50 text-gray-500 border border-gray-100 hover:text-gray-700 hover:bg-gray-100'
                                                    }`}
                                                title="홈페이지 스포트라이트 작가 지정"
                                            >
                                                {loadingId === user._id ? (
                                                    <Loader2 className="w-5 h-5 animate-spin text-gray-600" />
                                                ) : (
                                                    <Star fill={user.isSpotlight ? "currentColor" : "none"} className="w-5 h-5" />
                                                )}
                                            </button>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-2 mt-1 flex-wrap">
                                        <p className="text-xs text-gray-600 font-bold uppercase tracking-tighter">
                                            {user.partnerType === 'logistics'
                                                ? user.logistics_profile?.vehicleType || '차량 미입력'
                                                : user.artist_specialty || '분야 미입력'}
                                        </p>
                                        <span className={`text-xs px-2 py-0.5 rounded-full font-black uppercase tracking-widest ${user.status === 'pending'
                                            ? 'bg-amber-50 text-amber-600 border border-amber-100'
                                            : user.status === 'approved'
                                                ? 'bg-emerald-50 text-emerald-600 border border-emerald-100'
                                                : user.status === 'rejected'
                                                    ? 'bg-red-50 text-red-600 border border-red-100'
                                                    : 'bg-gray-50 text-gray-600 border border-gray-100'
                                            }`}>
                                            {user.status === 'pending' ? '승인 대기' : user.status === 'approved' ? '승인 완료' : user.status === 'rejected' ? '반려됨' : '미지정'}
                                        </span>
                                    </div>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {user.status === 'pending' && (
                                    <>
                                        <button
                                            type="button"
                                            onClick={() => handleUpdateStatus(user._id, 'approved')}
                                            disabled={loadingId === user._id}
                                            className="p-2 bg-emerald-50 text-emerald-500 rounded-xl hover:bg-emerald-500 hover:text-white transition-all shadow-sm"
                                            title="승인"
                                        >
                                            <Check className="w-5 h-5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleUpdateStatus(user._id, 'rejected')}
                                            disabled={loadingId === user._id}
                                            className="p-2 bg-red-50 text-red-500 rounded-xl hover:bg-red-500 hover:text-white transition-all shadow-sm"
                                            title="거절"
                                        >
                                            <X className="w-5 h-5" />
                                        </button>
                                    </>
                                )}
                                {user.status === 'rejected' && (
                                    <button
                                        type="button"
                                        onClick={() => handleUpdateStatus(user._id, 'approved')}
                                        disabled={loadingId === user._id}
                                        className="px-3 py-1.5 bg-emerald-50 text-emerald-700 rounded-xl hover:bg-emerald-600 hover:text-white transition-all text-xs font-bold shadow-sm"
                                        title="재승인"
                                    >
                                        재승인
                                    </button>
                                )}
                                <button
                                    onClick={() => onEdit && onEdit(user)}
                                    className="p-2 bg-gray-50 text-gray-500 rounded-xl hover:bg-black hover:text-white transition-all cursor-pointer"
                                    title="수정"
                                >
                                    <ChevronRight className="w-5 h-5" />
                                </button>
                                <button
                                    onClick={() => handleDelete(user)}
                                    disabled={loadingId === user._id}
                                    className="p-2 bg-red-50 text-red-400 rounded-xl hover:bg-red-500 hover:text-white transition-all cursor-pointer"
                                    title="삭제"
                                >
                                    <Trash2 className="w-5 h-5" />
                                </button>
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="flex items-center gap-2 text-sm text-gray-600 min-w-0">
                                <Mail className="w-4 h-4 text-gray-500 shrink-0" />
                                <span className="truncate">{user.email}</span>
                                {user.email?.toLowerCase().endsWith('@artsfactory.internal') && (
                                    <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 text-[10px] font-bold shrink-0">
                                        미연동
                                    </span>
                                )}
                            </div>
                            <div className="flex items-center gap-3 text-sm text-gray-600">
                                <Phone className="w-4 h-4 text-gray-500" />
                                <span>{user.phone || '연락처 없음'}</span>
                            </div>
                            <div className="flex items-center gap-3 text-sm text-gray-600">
                                <MapPin className="w-4 h-4 text-gray-500" />
                                <span>
                                    {user.partnerType === 'logistics'
                                        ? (user.logistics_profile?.serviceRegions || []).join(', ') || '권역 미입력'
                                        : user.activity_region || '지역 미입력'}
                                </span>
                            </div>
                            {user.partnerType === 'logistics' && user.logistics_profile && (
                                <div className="flex flex-wrap items-center gap-2 text-xs text-gray-700 bg-[#F4F1EE]/70 px-3 py-2 rounded-xl border border-[#C5A059]/25">
                                    <Truck className="w-3.5 h-3.5 text-[#9e7c38] shrink-0" />
                                    <span className="font-bold">{user.logistics_profile.vehicleNumber || '차량번호 미입력'}</span>
                                    {user.logistics_profile.hasLiftGate && (
                                        <span className="px-1.5 py-0.5 bg-white rounded text-[10px] font-bold">리프트</span>
                                    )}
                                    {user.logistics_profile.hasCargoInsurance && (
                                        <span className="px-1.5 py-0.5 bg-white rounded text-[10px] font-bold">적재물보험</span>
                                    )}
                                </div>
                            )}
                            {user.settlement_bank?.accountNumber && (
                                <div className="flex items-center justify-between gap-2 text-xs text-gray-700 bg-gray-50 px-3 py-2 rounded-xl border border-gray-100">
                                    <div className="flex items-center gap-2 min-w-0">
                                        <Landmark className="w-3.5 h-3.5 text-gray-500 shrink-0" />
                                        <span className="truncate font-medium">
                                            {user.settlement_bank.bankName} {user.settlement_bank.accountNumber} ({user.settlement_bank.accountHolder || user.name})
                                        </span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            navigator.clipboard
                                                .writeText(
                                                    `${user.settlement_bank?.bankName || ''} ${user.settlement_bank?.accountNumber || ''} ${user.settlement_bank?.accountHolder || user.name}`.trim()
                                                )
                                                .then(() => toast.success('정산 계좌가 복사되었습니다.'))
                                                .catch(() => {});
                                        }}
                                        aria-label="정산 계좌 복사"
                                        className="p-1 text-gray-500 hover:text-black shrink-0"
                                    >
                                        <Copy className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            )}
                        </div>

                        <div className="h-px bg-gray-50 my-6" />

                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                                {user.instagram_url && (
                                    <a href={user.instagram_url} target="_blank" rel="noopener noreferrer" className="p-2 bg-pink-50 text-pink-500 rounded-lg hover:bg-pink-500 hover:text-white transition-all" title="인스타그램 방문">
                                        <Instagram className="w-4 h-4" />
                                    </a>
                                )}
                                <Link href={`/artists/${user._id}`} target="_blank" className="p-2 bg-gray-50 text-gray-600 rounded-lg hover:bg-black hover:text-white transition-all" title="작가 아카이브 페이지 방문">
                                    <ExternalLink className="w-4 h-4" />
                                </Link>
                                {user.status === 'approved' && user.partnerType !== 'logistics' && (
                                    <>
                                        <button
                                            type="button"
                                            disabled={loadingId === user._id}
                                            onClick={() => handleIssueClaimLink(user)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-[#FBF9F5] border border-[#C5A059]/40 text-[#9e7c38] hover:bg-[#C5A059] hover:text-black rounded-lg text-[11px] font-bold transition-colors disabled:opacity-50"
                                            title="작가 전용 1회용 초대 링크 발급"
                                        >
                                            <Link2 className="w-3.5 h-3.5" />
                                            초대 링크
                                        </button>
                                        <button
                                            type="button"
                                            disabled={loadingId === user._id}
                                            onClick={() => setMergeTargetId(user._id)}
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-gray-100 hover:bg-black hover:text-white text-gray-700 rounded-lg text-[11px] font-bold transition-colors disabled:opacity-50"
                                            title="다른 계정과 병합"
                                        >
                                            <GitMerge className="w-3.5 h-3.5" />
                                            병합
                                        </button>
                                    </>
                                )}
                            </div>
                            <div className="flex items-center gap-2 text-xs font-black text-gray-500 uppercase tracking-widest leading-none">
                                <Calendar className="w-3.5 h-3.5" />
                                {new Date(user.createdAt).toLocaleDateString()}
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {filteredUsers.length === 0 && (
                <div className="py-32 text-center text-gray-500 font-medium">
                    등록된 작가가 없습니다.
                </div>
            )}

            {/* 파트너 반려 사유 입력 모달 */}
            {rejectTarget && (
                <div
                    className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
                    onClick={closeRejectModal}
                >
                    <div
                        ref={rejectDialogRef}
                        tabIndex={-1}
                        role="dialog"
                        aria-modal="true"
                        aria-label="파트너 신청 반려 사유 입력"
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto overscroll-contain p-6 sm:p-8 shadow-2xl space-y-5"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">파트너 입점 보완 요청(반려) 사유</h3>
                                <p className="text-xs text-gray-600 mt-0.5">
                                    {rejectTarget.name} 작가님께 전달할 보완 사유를 입력해 주세요. (파트너 포털 및 알림에 표시됩니다)
                                </p>
                            </div>
                            <button
                                type="button"
                                onClick={() => setRejectTarget(null)}
                                aria-label="닫기"
                                className="p-1.5 text-gray-400 hover:text-black rounded-lg"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <textarea
                            rows={3}
                            value={rejectReason}
                            onChange={(e) => setRejectReason(e.target.value)}
                            placeholder="예: 포트폴리오 링크 또는 대표 작품 이미지를 보완하여 다시 신청해 주세요."
                            className="w-full p-3 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                        />
                        <div className="flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={() => setRejectTarget(null)}
                                className="px-5 py-2.5 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-200"
                            >
                                취소
                            </button>
                            <button
                                type="button"
                                onClick={handleConfirmRejectPartner}
                                className="px-5 py-2.5 bg-amber-600 text-white rounded-xl text-xs font-bold hover:bg-amber-700"
                            >
                                보완 요청(반려) 전달
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ArtistClaimLinkModal
                data={claimModalData}
                onClose={() => setClaimModalData(null)}
            />
            <AccountMergeModal
                open={Boolean(mergeTargetId)}
                initialTargetId={mergeTargetId || undefined}
                onClose={() => setMergeTargetId(null)}
                onMerged={(summary) => {
                    setUsers((prev) =>
                        prev
                            .filter((u) => u._id !== summary.sourceId)
                            .map((u) =>
                                u._id === summary.targetId
                                    ? { ...u, email: summary.targetEmail }
                                    : u
                            )
                    );
                    router.refresh();
                }}
            />
        </div>
    );
};

export default AdminArtistListView;
