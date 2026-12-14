"use client";

import React, { useState, useEffect, useMemo } from 'react';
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
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { toggleArtistSpotlight, updatePartnerStatus, deleteArtist } from '@/app/actions/admin';
import { deleteStorageFileByUrl } from '@/lib/upload';
import { Check, X, Trash2 } from 'lucide-react';
import { useConfirm, useToast } from '@/components/common/UIProvider';

export interface IArtist {
    _id: string;
    name: string;
    email?: string;
    phone?: string;
    artist_specialty?: string;
    status?: 'approved' | 'rejected' | 'pending';
    role?: string;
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
    const [loadingId, setLoadingId] = useState<string | null>(null);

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
        const q = searchTerm.trim().toLowerCase();
        if (!q) return true;
        return (
            user.name?.toLowerCase().includes(q) ||
            user.email?.toLowerCase().includes(q) ||
            user.artist_specialty?.toLowerCase().includes(q)
        );
    });

    const handleUpdateStatus = async (id: string, status: 'approved' | 'rejected') => {
        if (status === 'rejected') {
            const ok = await confirm({
                title: '파트너 신청 반려',
                message: '해당 파트너를 반려 상태로 변경하시겠습니까? 반려 시 일반 회원 권한으로 전환되며 재신청이 가능합니다.',
                confirmText: '반려 처리',
                danger: true,
            });
            if (!ok) return;
        }
        setLoadingId(id);
        try {
            const res = await updatePartnerStatus(id, status);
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
                toast.success(status === 'approved' ? '파트너 작가가 승인되었습니다.' : '파트너 신청이 반려되었습니다.');
                router.refresh();
            } else {
                toast.error(res.error || '상태 변경에 실패했습니다.');
            }
        } finally {
            setLoadingId(null);
        }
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
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="relative flex-1 max-w-md group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600 group-focus-within:text-black transition-colors" />
                        <input
                            type="text"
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
                                    <div className="flex items-center gap-3">
                                        <h3 className="text-xl font-black text-gray-900 group-hover:text-black transition-colors">{user.name} 작가</h3>
                                        {user.status === 'approved' && (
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
                                    <div className="flex items-center gap-2 mt-1">
                                        <p className="text-xs text-gray-600 font-bold uppercase tracking-tighter">{user.artist_specialty || '분야 미입력'}</p>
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
                            <div className="flex items-center gap-3 text-sm text-gray-600">
                                <Mail className="w-4 h-4 text-gray-500" />
                                <span className="truncate">{user.email}</span>
                            </div>
                            <div className="flex items-center gap-3 text-sm text-gray-600">
                                <Phone className="w-4 h-4 text-gray-500" />
                                <span>{user.phone || '연락처 없음'}</span>
                            </div>
                            <div className="flex items-center gap-3 text-sm text-gray-600">
                                <MapPin className="w-4 h-4 text-gray-500" />
                                <span>{user.activity_region || '지역 미입력'}</span>
                            </div>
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

                        <div className="flex items-center justify-between">
                            <div className="flex gap-2">
                                {user.instagram_url && (
                                    <a href={user.instagram_url} target="_blank" rel="noopener noreferrer" className="p-2 bg-pink-50 text-pink-500 rounded-lg hover:bg-pink-500 hover:text-white transition-all" title="인스타그램 방문">
                                        <Instagram className="w-4 h-4" />
                                    </a>
                                )}
                                <Link href={`/artists/${user._id}`} target="_blank" className="p-2 bg-gray-50 text-gray-600 rounded-lg hover:bg-black hover:text-white transition-all" title="작가 아카이브 페이지 방문">
                                    <ExternalLink className="w-4 h-4" />
                                </Link>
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
        </div>
    );
};

export default AdminArtistListView;
