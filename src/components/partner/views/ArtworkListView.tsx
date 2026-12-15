"use client";

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { getArtworks, deleteArtwork } from '@/app/actions/artwork';
import { PartnerArtworkEditData } from '@/components/upload/UploadForm';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import {
    Trash2,
    Search,
    Eye,
    Edit2,
    Calendar,
    Tag,
    Loader2,
} from 'lucide-react';

export interface IPartnerArtwork extends PartnerArtworkEditData {
    category: string;
    status: 'pending' | 'approved' | 'rejected' | 'hidden';
    rental_status?: 'available' | 'processing' | 'rented' | 'unavailable' | 'sold';
    rejection_reason?: string;
    price: number;
    rental_price?: number;
    createdAt: string;
}

interface ArtworkListViewProps {
    artistId: string;
    initialStatusFilter?: 'all' | 'approved' | 'pending' | 'rejected' | 'hidden';
    onNewClick: () => void;
    onEdit?: (art: IPartnerArtwork) => void;
}

const RENTAL_STATUS_BADGE: Record<string, { label: string; cls: string }> = {
    rented: { label: '렌탈 중', cls: 'bg-blue-50 text-blue-700' },
    sold: { label: '판매 완료', cls: 'bg-gray-900 text-white' },
    processing: { label: '예약 · 상담 중', cls: 'bg-amber-50 text-amber-800' },
    unavailable: { label: '대여 불가', cls: 'bg-gray-100 text-gray-600' },
};

const ArtworkListView = ({
    artistId,
    initialStatusFilter = 'all',
    onNewClick,
    onEdit,
}: ArtworkListViewProps) => {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();
    const [artworks, setArtworks] = useState<IPartnerArtwork[]>([]);
    const [totalCount, setTotalCount] = useState<number>(0);
    const [page, setPage] = useState<number>(1);
    const [hasMore, setHasMore] = useState<boolean>(false);
    const [loadingMore, setLoadingMore] = useState<boolean>(false);
    const [loading, setLoading] = useState(true);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [searchQuery, setSearchQuery] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected' | 'hidden'>(initialStatusFilter);
    const [prevInitialStatus, setPrevInitialStatus] = useState(initialStatusFilter);
    if (prevInitialStatus !== initialStatusFilter) {
        setPrevInitialStatus(initialStatusFilter);
        setStatusFilter(initialStatusFilter);
    }
    const [deletingId, setDeletingId] = useState<string | null>(null);

    useEffect(() => {
        const timer = setTimeout(() => setDebouncedSearch(searchQuery.trim()), 250);
        return () => clearTimeout(timer);
    }, [searchQuery]);

    useEffect(() => {
        let active = true;
        const fetchArtworks = async () => {
            const result = await getArtworks({
                artist_id: artistId,
                status: statusFilter,
                search: debouncedSearch || undefined,
                limit: 50,
                page: 1,
            });
            if (!active) return;
            if (result.success) {
                const items = (result.artworks || []) as IPartnerArtwork[];
                setArtworks(items);
                setTotalCount(result.totalCount ?? items.length);
                setPage(1);
                setHasMore(Boolean(result.hasMore));
                setLoadError(null);
            } else {
                setLoadError(result.error || '작품 목록을 불러오지 못했습니다.');
            }
            setLoading(false);
        };
        fetchArtworks();
        return () => {
            active = false;
        };
    }, [artistId, statusFilter, debouncedSearch]);

    const handleLoadMore = async () => {
        if (loadingMore || !hasMore) return;
        setLoadingMore(true);
        try {
            const nextPage = page + 1;
            const result = await getArtworks({
                artist_id: artistId,
                status: statusFilter,
                search: debouncedSearch || undefined,
                limit: 50,
                page: nextPage,
            });
            if (result.success) {
                setArtworks((prev) => [...prev, ...(result.artworks || [])]);
                setTotalCount(result.totalCount ?? totalCount);
                setPage(nextPage);
                setHasMore(Boolean(result.hasMore));
            } else {
                toast.error(result.error || '추가 작품을 불러오지 못했습니다.');
            }
        } catch {
            toast.error('추가 작품을 불러오는 중 오류가 발생했습니다.');
        } finally {
            setLoadingMore(false);
        }
    };

    const filteredArtworks = artworks;
    const isFiltered = statusFilter !== 'all' || Boolean(debouncedSearch);

    const handleDelete = async (art: IPartnerArtwork) => {
        const ok = await confirm({
            title: '작품 삭제',
            message: `"${art.title}" 작품을 삭제하시겠습니까?`,
            confirmText: '삭제',
            danger: true,
        });
        if (!ok) return;
        setDeletingId(art._id);
        try {
            const res = await deleteArtwork(art._id);
            if (res.success) {
                setArtworks((prev) => prev.filter((item) => item._id !== art._id));
                setTotalCount((prev) => Math.max(0, prev - 1));
                toast.success('작품이 삭제되었습니다.');
                router.refresh();
            } else {
                toast.error(res.error || '작품 삭제에 실패했습니다.');
            }
        } catch {
            toast.error('작품 삭제 중 오류가 발생했습니다.');
        } finally {
            setDeletingId(null);
        }
    };

    if (loading) {
        return (
            <div className="w-full h-64 flex flex-col items-center justify-center gap-4">
                <div className="w-10 h-10 border-4 border-gray-200 border-t-black rounded-full animate-spin"></div>
                <p className="text-gray-600 font-medium">작품 목록을 불러오는 중...</p>
            </div>
        );
    }

    return (
        <div className="space-y-6">
            {/* Search and Filter bar */}
            <div className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex flex-col md:flex-row gap-4 items-center justify-between">
                <div className="relative w-full md:w-96">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                    <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="작품명 또는 카테고리 검색"
                        className="w-full pl-11 pr-4 py-2.5 bg-gray-50 border-none rounded-xl text-sm focus:ring-2 focus:ring-black transition-all"
                    />
                </div>
                <div className="flex flex-wrap gap-2 w-full md:w-auto">
                    <select
                        value={statusFilter}
                        onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                        aria-label="상태 필터"
                        className="px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm font-medium focus:ring-2 focus:ring-black"
                    >
                        <option value="all">전체 상태</option>
                        <option value="approved">노출 중</option>
                        <option value="pending">심사 대기</option>
                        <option value="rejected">반려됨</option>
                        <option value="hidden">비공개</option>
                    </select>
                    <button
                        type="button"
                        onClick={onNewClick}
                        className="flex-1 md:flex-none px-6 py-2.5 bg-black text-white rounded-xl text-sm font-bold hover:bg-gray-800 transition-colors active:scale-95"
                    >
                        신규 등록
                    </button>
                </div>
            </div>

            {/* Artworks List */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                {loadError ? (
                    <div className="py-16 px-6 text-center text-red-700 bg-red-50/50">
                        <p className="text-sm font-bold">{loadError}</p>
                        <p className="text-xs text-red-500 mt-1">페이지를 새로고침하거나 잠시 후 다시 시도해 주세요.</p>
                    </div>
                ) : filteredArtworks.length === 0 ? (
                    <div className="py-24 flex flex-col items-center justify-center text-gray-500">
                        <Tag className="w-14 h-14 mb-4 opacity-15" />
                        <p className="text-lg font-medium">
                            {isFiltered ? '조건에 맞는 작품이 없습니다.' : '등록된 작품이 없습니다.'}
                        </p>
                        {!isFiltered && (
                            <p className="text-sm mt-1">먼저 첫 번째 작품을 등록해보세요!</p>
                        )}
                    </div>
                ) : (
                    <>
                    {/* 모바일 카드 리스트 */}
                    <div className="md:hidden divide-y divide-gray-100">
                        {filteredArtworks.map((art) => {
                            const isLocked =
                                art.rental_status === 'sold' ||
                                art.rental_status === 'rented' ||
                                art.rental_status === 'processing';
                            return (
                                <div key={`m-${art._id}`} className="p-4 space-y-3">
                                    <div className="flex items-start gap-3">
                                        <div className="relative w-16 h-16 rounded-xl overflow-hidden bg-gray-100 shrink-0 border border-gray-100">
                                            <Image
                                                src={art.firebase_image_url}
                                                alt={art.title}
                                                fill
                                                sizes="64px"
                                                className="object-cover"
                                            />
                                        </div>
                                        <div className="flex-1 min-w-0 space-y-1">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${
                                                    art.status === 'approved'
                                                        ? 'bg-green-50 text-green-600'
                                                        : art.status === 'pending'
                                                        ? 'bg-orange-50 text-orange-600'
                                                        : art.status === 'rejected'
                                                        ? 'bg-red-50 text-red-600'
                                                        : 'bg-gray-100 text-gray-600'
                                                }`}>
                                                    {art.status === 'approved'
                                                        ? '노출 중'
                                                        : art.status === 'pending'
                                                        ? '심사 대기'
                                                        : art.status === 'rejected'
                                                        ? '보완 요청(반려)'
                                                        : '비공개'}
                                                </span>
                                                {art.rental_status && RENTAL_STATUS_BADGE[art.rental_status] && (
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-bold ${RENTAL_STATUS_BADGE[art.rental_status].cls}`}>
                                                        {RENTAL_STATUS_BADGE[art.rental_status].label}
                                                    </span>
                                                )}
                                            </div>
                                            <h4 className="font-bold text-sm text-gray-900 truncate">{art.title}</h4>
                                            <p className="text-xs text-gray-600">
                                                {(art.price || 0) > 0 ? `${art.price.toLocaleString()}원` : '별도 문의'} · 대여 {(art.rental_price || 0) > 0 ? `${art.rental_price?.toLocaleString()}원` : '별도 문의'}
                                            </p>
                                        </div>
                                    </div>
                                    {art.status === 'rejected' && (
                                        <div className="p-2.5 rounded-xl bg-red-50/80 border border-red-100 text-[11px] text-red-800">
                                            <strong>보완 사유:</strong> {art.rejection_reason || '작품 정보 또는 이미지를 보완해 다시 제출해 주세요.'}
                                        </div>
                                    )}
                                    <div className="flex items-center justify-end gap-2 pt-1">
                                        <Link
                                            href={`/artwork/${art._id}`}
                                            target="_blank"
                                            className="px-3 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs font-bold"
                                        >
                                            미리보기
                                        </Link>
                                        {onEdit && (
                                            <button
                                                type="button"
                                                disabled={isLocked}
                                                onClick={() => onEdit(art)}
                                                className="px-3 py-1.5 rounded-lg bg-black text-white text-xs font-bold disabled:opacity-35"
                                            >
                                                수정
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            disabled={deletingId === art._id || isLocked}
                                            onClick={() => handleDelete(art)}
                                            className="px-3 py-1.5 rounded-lg bg-red-50 text-red-600 text-xs font-bold disabled:opacity-35"
                                        >
                                            삭제
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* 데스크톱 테이블 */}
                    <div className="hidden md:block overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-gray-50/50 border-b border-gray-100">
                                    <th className="px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">작품 정보</th>
                                    <th className="px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">상태</th>
                                    <th className="px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">판매가 / 렌탈료</th>
                                    <th className="px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">등록일</th>
                                    <th className="px-6 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider text-right">관리</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {filteredArtworks.map((art) => (
                                    <tr key={art._id} className="hover:bg-gray-50 transition-colors group">
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-4">
                                                <div className="relative w-14 h-14 rounded-lg overflow-hidden bg-gray-100 flex-shrink-0 border border-gray-100 shadow-sm">
                                                    <Image
                                                        src={art.firebase_image_url}
                                                        alt={art.title}
                                                        fill
                                                        sizes="56px"
                                                        className="object-cover group-hover:scale-110 transition-transform duration-500"
                                                    />
                                                </div>
                                                <div>
                                                    <h4 className="font-bold text-gray-900 line-clamp-1">{art.title}</h4>
                                                    <p className="text-xs text-gray-600 mt-0.5">{art.category} • {art.size || (art.width && art.height ? `${art.width}×${art.height}cm` : '사이즈 미정')}</p>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold uppercase tracking-wider ${
                                                    art.status === 'approved'
                                                        ? 'bg-green-50 text-green-600'
                                                        : art.status === 'pending'
                                                        ? 'bg-orange-50 text-orange-600'
                                                        : art.status === 'rejected'
                                                        ? 'bg-red-50 text-red-600'
                                                        : 'bg-gray-100 text-gray-600'
                                                }`}>
                                                    {art.status === 'approved'
                                                        ? '노출 중'
                                                        : art.status === 'pending'
                                                        ? '심사 대기'
                                                        : art.status === 'rejected'
                                                        ? '보완 요청(반려)'
                                                        : '비공개'}
                                                </span>
                                                {art.rental_status && RENTAL_STATUS_BADGE[art.rental_status] && (
                                                    <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold ${RENTAL_STATUS_BADGE[art.rental_status].cls}`}>
                                                        {RENTAL_STATUS_BADGE[art.rental_status].label}
                                                    </span>
                                                )}
                                            </div>
                                            {art.status === 'rejected' && (
                                                <div className="mt-2 p-2.5 rounded-xl bg-red-50/80 border border-red-100 max-w-[260px] space-y-1.5">
                                                    <p className="text-[11px] text-red-800 leading-relaxed">
                                                        <strong>보완 사유:</strong>{' '}
                                                        {art.rejection_reason || '작품 정보 또는 이미지를 보완해 다시 제출해 주세요.'}
                                                    </p>
                                                    {onEdit && (
                                                        <button
                                                            type="button"
                                                            onClick={() => onEdit(art)}
                                                            className="text-[11px] font-bold text-red-700 underline hover:text-black"
                                                        >
                                                            수정 후 재심사 요청하기 →
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="text-sm">
                                                <p className="font-bold text-gray-900">
                                                    {(art.price || 0) > 0 ? `${art.price.toLocaleString()}원` : '별도 문의'}
                                                </p>
                                                <p className="text-xs text-gray-600 mt-1">
                                                    대여: {(art.rental_price || 0) > 0 ? `${art.rental_price?.toLocaleString()}원` : '별도 문의'}
                                                </p>
                                            </div>
                                        </td>
                                        <td className="px-6 py-4">
                                            <div className="flex items-center gap-2 text-xs text-gray-600">
                                                <Calendar className="w-3 h-3" />
                                                {new Date(art.createdAt).toLocaleDateString('ko-KR')}
                                            </div>
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                <Link
                                                    href={`/artwork/${art._id}`}
                                                    target="_blank"
                                                    title="작품 상세 보기"
                                                    aria-label="작품 상세 보기"
                                                    className="p-2 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-black transition-all"
                                                >
                                                    <Eye className="w-4 h-4" />
                                                </Link>
                                                {(() => {
                                                    const isLocked =
                                                        art.rental_status === 'sold' ||
                                                        art.rental_status === 'rented' ||
                                                        art.rental_status === 'processing';
                                                    return (
                                                        <>
                                                            {onEdit && (
                                                                <button
                                                                    type="button"
                                                                    disabled={isLocked}
                                                                    onClick={() => onEdit(art)}
                                                                    title={
                                                                        isLocked
                                                                            ? '판매 완료·렌탈·예약 진행 중인 작품은 수정할 수 없습니다'
                                                                            : '작품 수정'
                                                                    }
                                                                    aria-label="작품 수정"
                                                                    className="p-2 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-accent transition-all disabled:opacity-35 disabled:cursor-not-allowed"
                                                                >
                                                                    <Edit2 className="w-4 h-4" />
                                                                </button>
                                                            )}
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDelete(art)}
                                                                disabled={deletingId === art._id || isLocked}
                                                                title={
                                                                    isLocked
                                                                        ? '판매 완료·렌탈·예약 진행 중인 작품은 삭제할 수 없습니다'
                                                                        : '작품 삭제'
                                                                }
                                                                aria-label="작품 삭제"
                                                                className="p-2 hover:bg-white hover:shadow-sm rounded-lg text-gray-600 hover:text-red-500 transition-all disabled:opacity-35 disabled:cursor-not-allowed"
                                                            >
                                                                {deletingId === art._id ? (
                                                                    <Loader2 className="w-4 h-4 animate-spin" />
                                                                ) : (
                                                                    <Trash2 className="w-4 h-4" />
                                                                )}
                                                            </button>
                                                        </>
                                                    );
                                                })()}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                    {hasMore && (
                        <div className="p-5 border-t border-gray-100 flex flex-col sm:flex-row items-center justify-between gap-3 bg-gray-50/40">
                            <span className="text-xs font-bold text-gray-600">
                                현재 {artworks.length.toLocaleString()} / 전체 {totalCount.toLocaleString()}점 표시 중
                            </span>
                            <button
                                type="button"
                                disabled={loadingMore}
                                onClick={handleLoadMore}
                                className="px-6 py-2.5 rounded-xl bg-black text-white text-xs font-bold hover:bg-gray-800 disabled:opacity-50 inline-flex items-center gap-2 transition-colors"
                            >
                                {loadingMore && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                                더 불러오기
                            </button>
                        </div>
                    )}
                    </>
                )}
            </div>
        </div>
    );
};

export default ArtworkListView;
