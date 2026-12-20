"use client";

import React, { useState, useEffect, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import {
    Check,
    X,
    Star,
    Download,
    Search,
    Filter,
    ExternalLink,
    Loader2,
    Edit3,
    Trash2,
    ChevronLeft,
    ChevronRight,
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import {
    getAdminArtworks,
    updateArtworkStatus,
    updateArtworkRentalStatus,
    toggleArtworkCurated,
    bulkUpdateArtworkStatus,
    bulkToggleArtworkCurated,
} from '@/app/actions/admin';
import { deleteArtwork } from '@/app/actions/artwork';
import { deleteStorageFileByUrl } from '@/lib/upload';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { useConfirm, useToast } from '@/components/common/UIProvider';

export interface IAdminArtwork {
    _id: string;
    title: string;
    description?: string;
    firebase_image_url: string;
    firebase_storage_path?: string;
    category: string;
    style?: string;
    subject?: string;
    season?: string;
    space?: string;
    width?: number | string;
    height?: number | string;
    ho?: number | string;
    artist_id?: {
        _id: string;
        name: string;
    };
    size?: string;
    year?: string;
    material?: string;
    price: number;
    rental_price: number;
    rental_status?: 'available' | 'processing' | 'rented' | 'unavailable' | 'sold';
    status: 'pending' | 'approved' | 'rejected';
    rejection_reason?: string;
    isCurated: boolean;
    createdAt: string | Date;
}

interface AdminArtworkListViewProps {
    initialArtworks: IAdminArtwork[];
    initialTotalCount?: number;
    onEdit?: (artwork: IAdminArtwork) => void;
}

const REJECT_PRESETS = [
    '작품 이미지 해상도 또는 조명·구도 보완이 필요합니다.',
    '작품 규격(호수·가로/세로) 또는 재료 정보를 정확히 기입해 주세요.',
    '판매가 또는 월 렌탈료 책정 기준 확인이 필요합니다.',
    '작품 설명 및 제작 연도 정보를 보완해 주세요.',
];

const AdminArtworkListView = ({
    initialArtworks,
    initialTotalCount,
    onEdit,
}: AdminArtworkListViewProps) => {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();

    const [artworks, setArtworks] = useState<IAdminArtwork[]>(initialArtworks);
    const [totalCount, setTotalCount] = useState<number>(initialTotalCount ?? initialArtworks.length);
    const [page, setPage] = useState<number>(1);
    const [totalPages, setTotalPages] = useState<number>(
        Math.max(1, Math.ceil((initialTotalCount ?? initialArtworks.length) / 50))
    );
    const [isFetching, setIsFetching] = useState(false);
    const [exporting, setExporting] = useState(false);

    const [searchInput, setSearchInput] = useState('');
    const [debouncedSearch, setDebouncedSearch] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
    const [rentalFilter, setRentalFilter] = useState<
        'all' | 'available' | 'processing' | 'rented' | 'unavailable' | 'sold'
    >('all');

    const [loadingId, setLoadingId] = useState<string | null>(null);
    const [rejectTarget, setRejectTarget] = useState<IAdminArtwork | null>(null);
    const [rejectReason, setRejectReason] = useState('');
    const [selectedIds, setSelectedIds] = useState<string[]>([]);
    const [bulkBusy, setBulkBusy] = useState(false);

    const closeRejectModal = useCallback(() => setRejectTarget(null), []);
    const rejectDialogRef = useFocusTrap<HTMLDivElement>(Boolean(rejectTarget), closeRejectModal);

    useEffect(() => {
        const timer = setTimeout(() => {
            setDebouncedSearch(searchInput.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [searchInput]);

    const fetchServerPage = useCallback(
        async (targetPage: number) => {
            setIsFetching(true);
            try {
                const res = await getAdminArtworks({
                    page: targetPage,
                    limit: 50,
                    search: debouncedSearch || undefined,
                    status: statusFilter,
                    rentalStatus: rentalFilter,
                });
                if (res.success) {
                    setArtworks(res.artworks as IAdminArtwork[]);
                    setTotalCount(res.totalCount);
                    setTotalPages(res.totalPages);
                    setPage(res.page);
                } else {
                    toast.error(res.error || '작품 목록을 불러오지 못했습니다.');
                }
            } finally {
                setIsFetching(false);
            }
        },
        [debouncedSearch, statusFilter, rentalFilter, toast]
    );

    // 초기 1페이지 기본 상태는 SSR props 사용, 검색/필터/페이지 변경 시 서버 조회
    const isInitialDefault =
        page === 1 && !debouncedSearch && statusFilter === 'all' && rentalFilter === 'all';
    const hasQueriedOnceRef = React.useRef(false);

    // 대리 등록/수정 후 router.refresh()로 새 SSR props가 도착하면 기본 1페이지 상태 즉시 동기화
    useEffect(() => {
        if (isInitialDefault) {
            setArtworks(initialArtworks);
            setTotalCount(initialTotalCount ?? initialArtworks.length);
            setTotalPages(Math.max(1, Math.ceil((initialTotalCount ?? initialArtworks.length) / 50)));
        }
    }, [initialArtworks, initialTotalCount, isInitialDefault]);

    useEffect(() => {
        if (isInitialDefault && !hasQueriedOnceRef.current) return;
        hasQueriedOnceRef.current = true;
        fetchServerPage(page);
    }, [page, debouncedSearch, statusFilter, rentalFilter, isInitialDefault, fetchServerPage]);

    const handleUpdateStatus = async (id: string, status: 'approved' | 'rejected', reason?: string) => {
        setLoadingId(id);
        try {
            const res = await updateArtworkStatus(id, status, reason);
            if (res.success) {
                setArtworks((prev) =>
                    prev.map((art) =>
                        art._id === id
                            ? { ...art, status, rejection_reason: status === 'rejected' ? reason || '' : '' }
                            : art
                    )
                );
                toast.success(status === 'approved' ? '작품이 승인되었습니다.' : '보완 요청(반려) 처리되었습니다.');
                router.refresh();
            } else {
                toast.error(res.error || '상태 변경에 실패했습니다.');
            }
        } finally {
            setLoadingId(null);
        }
    };

    const handleConfirmReject = async () => {
        if (!rejectTarget) return;
        const targetId = rejectTarget._id;
        const finalReason = rejectReason.trim() || '작품 정보 또는 이미지를 보완해 다시 제출해 주세요.';
        setRejectTarget(null);
        setRejectReason('');
        await handleUpdateStatus(targetId, 'rejected', finalReason);
    };

    const handleUpdateRentalStatus = async (
        id: string,
        rental_status: 'available' | 'processing' | 'rented' | 'unavailable' | 'sold'
    ) => {
        const currentArt = artworks.find((a) => a._id === id);
        const previous = currentArt?.rental_status || 'available';
        if (previous === rental_status) return;
        const RENTAL_LABELS: Record<string, string> = {
            available: '대여·구매 가능',
            processing: '예약·상담중',
            rented: '렌탈중',
            sold: '판매 완료',
            unavailable: '이용 불가',
        };
        const ok = await confirm({
            title: '거래/렌탈 상태 변경',
            message: `"${currentArt?.title || '작품'}"의 거래 상태를 '${RENTAL_LABELS[previous] || previous}' → '${RENTAL_LABELS[rental_status] || rental_status}'(으)로 변경할까요?`,
            confirmText: '변경',
        });
        if (!ok) return;
        setArtworks((prev) => prev.map((art) => (art._id === id ? { ...art, rental_status } : art)));

        try {
            const res = await updateArtworkRentalStatus(id, rental_status);
            if (!res.success) {
                setArtworks((prev) =>
                    prev.map((art) => (art._id === id ? { ...art, rental_status: previous } : art))
                );
                toast.error(res.error || '렌탈 상태 변경에 실패했습니다.');
            } else {
                toast.success('작품 거래/렌탈 상태가 변경되었습니다.');
                router.refresh();
            }
        } catch (error) {
            console.error(error);
            setArtworks((prev) =>
                prev.map((art) => (art._id === id ? { ...art, rental_status: previous } : art))
            );
            toast.error('렌탈 상태 변경 중 오류가 발생했습니다.');
        }
    };

    const handleToggleCurated = async (id: string, isCurated: boolean) => {
        const res = await toggleArtworkCurated(id, isCurated);
        if (res.success) {
            setArtworks((prev) => prev.map((art) => (art._id === id ? { ...art, isCurated } : art)));
            toast.success(isCurated ? '큐레이션 추천 작품으로 지정했습니다.' : '추천 지정을 해제했습니다.');
            router.refresh();
        } else {
            toast.error(res.error || '추천 상태 변경에 실패했습니다.');
        }
    };

    const handleDelete = async (artwork: IAdminArtwork) => {
        const ok = await confirm({
            title: '작품 삭제',
            message: '정말로 이 작품을 삭제하시겠습니까? 관련 이미지 파일도 함께 삭제됩니다.',
            confirmText: '삭제',
            danger: true,
        });
        if (!ok) return;

        setLoadingId(artwork._id);
        try {
            const res = await deleteArtwork(artwork._id);
            if (res.success) {
                const target = res.storagePath || artwork.firebase_storage_path || artwork.firebase_image_url;
                if (target) {
                    await deleteStorageFileByUrl(target);
                }
                const remainingOnPage = artworks.filter((art) => art._id !== artwork._id);
                const nextTotal = Math.max(0, totalCount - 1);
                const nextTotalPages = Math.max(1, Math.ceil(nextTotal / 50));
                setArtworks(remainingOnPage);
                setTotalCount(nextTotal);
                setTotalPages(nextTotalPages);
                if (remainingOnPage.length === 0 && page > 1) {
                    setPage((p) => Math.max(1, p - 1));
                }
                toast.success('작품이 삭제되었습니다.');
                router.refresh();
            } else {
                toast.error('작품 삭제에 실패했습니다: ' + res.error);
            }
        } finally {
            setLoadingId(null);
        }
    };

    const exportToExcel = async () => {
        setExporting(true);
        try {
            const res = await getAdminArtworks({
                search: debouncedSearch || undefined,
                status: statusFilter,
                rentalStatus: rentalFilter,
                exportAll: true,
            });
            if (!res.success) {
                toast.error(res.error || '작품 데이터를 불러오지 못했습니다.');
                return;
            }
            const exportRows = res.artworks as IAdminArtwork[];
            const ExcelJS = (await import('exceljs')).default;
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('작품목록');

            worksheet.columns = [
                { header: '작품명', key: 'title', width: 24 },
                { header: '작가', key: 'artist', width: 16 },
                { header: '카테고리', key: 'category', width: 16 },
                { header: '호수', key: 'size', width: 14 },
                { header: '제작연도', key: 'year', width: 10 },
                { header: '재료', key: 'material', width: 20 },
                { header: '판매가', key: 'price', width: 14 },
                { header: '월렌탈료', key: 'rental_price', width: 14 },
                { header: '거래상태', key: 'rental_status', width: 12 },
                { header: '심사상태', key: 'status', width: 10 },
                { header: '추천여부', key: 'isCurated', width: 10 },
                { header: '등록일', key: 'createdAt', width: 14 },
            ];

            exportRows.forEach((art) => {
                worksheet.addRow({
                    title: art.title,
                    artist: art.artist_id?.name || '미정',
                    category: art.category,
                    size: art.size || '-',
                    year: art.year || '-',
                    material: art.material || '-',
                    price: art.price,
                    rental_price: art.rental_price,
                    rental_status: art.rental_status || 'available',
                    status: art.status === 'approved' ? '승인' : art.status === 'rejected' ? '반려' : '대기',
                    isCurated: art.isCurated ? 'Y' : 'N',
                    createdAt: new Date(art.createdAt).toLocaleDateString('ko-KR'),
                });
            });

            const buffer = await workbook.xlsx.writeBuffer();
            const blob = new Blob([buffer], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `artsfactory-artworks-${new Date().toISOString().slice(0, 10)}.xlsx`;
            document.body.appendChild(a);
            a.click();
            a.remove();
            URL.revokeObjectURL(url);
            toast.success(`전체 검색 결과 ${exportRows.length.toLocaleString()}점을 엑셀로 내려받았습니다.`);
        } catch (err) {
            console.error(err);
            toast.error('엑셀 다운로드 중 오류가 발생했습니다.');
        } finally {
            setExporting(false);
        }
    };

    const handleToggleSelectAll = () => {
        if (selectedIds.length === artworks.length && artworks.length > 0) {
            setSelectedIds([]);
        } else {
            setSelectedIds(artworks.map((a) => a._id));
        }
    };

    const handleToggleSelectOne = (id: string) => {
        setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
    };

    const handleBulkApprove = async () => {
        if (selectedIds.length === 0) return;
        const ok = await confirm({
            title: '선택 작품 일괄 승인',
            message: `선택한 ${selectedIds.length}점의 작품을 모두 '승인됨' 상태로 변경하여 갤러리에 공개할까요?`,
            confirmText: '일괄 승인',
        });
        if (!ok) return;
        setBulkBusy(true);
        const res = await bulkUpdateArtworkStatus(selectedIds, 'approved');
        setBulkBusy(false);
        if (res.success) {
            setArtworks((prev) =>
                prev.map((a) => (selectedIds.includes(a._id) ? { ...a, status: 'approved', rejection_reason: '' } : a))
            );
            setSelectedIds([]);
            toast.success(`${res.count || selectedIds.length}점의 작품이 일괄 승인되었습니다.`);
            router.refresh();
        } else {
            toast.error(res.error || '일괄 승인에 실패했습니다.');
        }
    };

    const handleBulkCurate = async (isCurated: boolean) => {
        if (selectedIds.length === 0) return;
        setBulkBusy(true);
        const res = await bulkToggleArtworkCurated(selectedIds, isCurated);
        setBulkBusy(false);
        if (res.success) {
            setArtworks((prev) =>
                prev.map((a) => (selectedIds.includes(a._id) ? { ...a, isCurated } : a))
            );
            setSelectedIds([]);
            toast.success(
                isCurated
                    ? `${res.count || selectedIds.length}점을 큐레이션 추천으로 지정했습니다.`
                    : `${res.count || selectedIds.length}점의 추천을 해제했습니다.`
            );
            router.refresh();
        } else {
            toast.error(res.error || '일괄 변경에 실패했습니다.');
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* 일괄 처리 액션 바 */}
            {selectedIds.length > 0 && (
                <div className="bg-black text-white px-5 py-3.5 rounded-2xl flex flex-wrap items-center justify-between gap-3 shadow-lg">
                    <span className="text-xs font-black">
                        {selectedIds.length}점 선택됨
                    </span>
                    <div className="flex flex-wrap items-center gap-2">
                        <button
                            type="button"
                            disabled={bulkBusy}
                            onClick={handleBulkApprove}
                            className="px-3.5 py-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-black text-xs font-black disabled:opacity-50"
                        >
                            일괄 승인
                        </button>
                        <button
                            type="button"
                            disabled={bulkBusy}
                            onClick={() => handleBulkCurate(true)}
                            className="px-3.5 py-1.5 rounded-xl bg-[#C5A059] hover:bg-[#d4b26a] text-black text-xs font-black disabled:opacity-50"
                        >
                            일괄 추천 지정
                        </button>
                        <button
                            type="button"
                            disabled={bulkBusy}
                            onClick={() => handleBulkCurate(false)}
                            className="px-3.5 py-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold disabled:opacity-50"
                        >
                            추천 해제
                        </button>
                        <button
                            type="button"
                            onClick={() => setSelectedIds([])}
                            className="px-3 py-1.5 rounded-xl text-gray-300 hover:text-white text-xs font-bold"
                        >
                            선택 해제
                        </button>
                    </div>
                </div>
            )}

            {/* Control Bar */}
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                <div className="flex flex-wrap items-center gap-3 flex-1">
                    <div className="relative flex-1 min-w-[220px] max-w-md group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600 group-focus-within:text-black transition-colors" />
                        <input
                            type="text"
                            aria-label="전체 작품명, 작가명, 장르, 재료 검색"
                            placeholder="전체 작품명, 작가명, 장르, 재료 검색..."
                            value={searchInput}
                            onChange={(e) => setSearchInput(e.target.value)}
                            className="w-full pl-11 pr-4 py-3 bg-white border border-gray-200 rounded-2xl text-sm focus:outline-none focus:border-black transition-all shadow-sm"
                        />
                    </div>
                    <div className="flex items-center gap-2">
                        <Filter className="w-4 h-4 text-gray-500 hidden sm:block" />
                        <select
                            aria-label="심사 상태 필터"
                            value={statusFilter}
                            onChange={(e) => {
                                setStatusFilter(e.target.value as typeof statusFilter);
                                setPage(1);
                            }}
                            className="px-3.5 py-3 bg-white border border-gray-200 rounded-2xl text-xs font-bold focus:outline-none focus:border-black"
                        >
                            <option value="all">전체 심사상태</option>
                            <option value="pending">승인 대기</option>
                            <option value="approved">승인됨</option>
                            <option value="rejected">반려됨</option>
                        </select>
                        <select
                            aria-label="거래 상태 필터"
                            value={rentalFilter}
                            onChange={(e) => {
                                setRentalFilter(e.target.value as typeof rentalFilter);
                                setPage(1);
                            }}
                            className="px-3.5 py-3 bg-white border border-gray-200 rounded-2xl text-xs font-bold focus:outline-none focus:border-black"
                        >
                            <option value="all">전체 거래상태</option>
                            <option value="available">대여·구매 가능</option>
                            <option value="processing">예약·상담중</option>
                            <option value="rented">렌탈중</option>
                            <option value="sold">판매 완료</option>
                            <option value="unavailable">이용 불가</option>
                        </select>
                    </div>
                </div>

                <div className="flex items-center gap-3">
                    <span className="text-xs font-bold text-gray-600 whitespace-nowrap">
                        총 <strong className="text-black">{totalCount.toLocaleString()}</strong>점
                    </span>
                    <button
                        type="button"
                        disabled={exporting}
                        onClick={exportToExcel}
                        className="flex items-center gap-2 px-5 py-3 bg-black text-white rounded-2xl text-xs font-black hover:bg-gray-800 transition-all shadow-sm disabled:opacity-50 whitespace-nowrap"
                    >
                        {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
                        전체 엑셀 다운로드
                    </button>
                </div>
            </div>

            {/* Table */}
            <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
                {/* 모바일 카드 뷰 */}
                <div className="md:hidden divide-y divide-gray-100">
                    {isFetching ? (
                        <div className="py-16 text-center text-gray-500 text-sm">
                            <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                            작품 목록을 조회하는 중입니다...
                        </div>
                    ) : (
                        artworks.map((art) => (
                            <div key={`m-${art._id}`} className="p-4 space-y-3 text-xs">
                                <div className="flex items-start gap-3">
                                    <input
                                        type="checkbox"
                                        aria-label={`${art.title} 선택`}
                                        checked={selectedIds.includes(art._id)}
                                        onChange={() => handleToggleSelectOne(art._id)}
                                        className="mt-1 w-4 h-4 rounded border-gray-300 shrink-0"
                                    />
                                    <div className="w-16 h-16 rounded-xl overflow-hidden bg-gray-50 border border-gray-100 relative shrink-0">
                                        <Image src={art.firebase_image_url} alt={art.title} fill className="object-cover" sizes="64px" />
                                    </div>
                                    <div className="flex-1 min-w-0">
                                        <div className="flex items-start justify-between gap-2">
                                            <p className="font-bold text-gray-900 text-sm truncate">{art.title}</p>
                                            <span
                                                className={`px-2 py-0.5 text-[10px] font-black rounded-full border shrink-0 ${
                                                    art.status === 'approved'
                                                        ? 'bg-green-50 text-green-700 border-green-100'
                                                        : art.status === 'rejected'
                                                        ? 'bg-red-50 text-red-700 border-red-100'
                                                        : 'bg-yellow-50 text-yellow-700 border-yellow-100'
                                                }`}
                                            >
                                                {art.status === 'approved' ? '승인' : art.status === 'rejected' ? '반려' : '대기'}
                                            </span>
                                        </div>
                                        <p className="text-gray-600 mt-0.5">{art.artist_id?.name || '미정'} · {art.category}{art.size ? ` · ${art.size}` : ''}</p>
                                        <div className="flex flex-wrap items-center gap-2 mt-1 tabular-nums">
                                            <span className="font-black text-gray-900">{(art.price || 0) > 0 ? `₩${art.price.toLocaleString()}` : '별도 문의'}</span>
                                            <span className="font-bold text-blue-600">{(art.rental_price || 0) > 0 ? `월 ₩${art.rental_price.toLocaleString()}` : '렌탈 문의'}</span>
                                        </div>
                                    </div>
                                </div>
                                {art.status === 'rejected' && art.rejection_reason && (
                                    <p className="text-[11px] text-red-600 bg-red-50 rounded-lg px-2.5 py-1.5">사유: {art.rejection_reason}</p>
                                )}
                                <div className="flex flex-wrap items-center justify-between gap-2">
                                    <div className="flex items-center gap-2">
                                        <select
                                            value={art.rental_status || 'available'}
                                            onChange={(e) =>
                                                handleUpdateRentalStatus(
                                                    art._id,
                                                    e.target.value as NonNullable<IAdminArtwork['rental_status']>
                                                )
                                            }
                                            aria-label="거래/렌탈 상태 변경"
                                            className="px-2.5 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold"
                                        >
                                            <option value="available">대여·구매 가능</option>
                                            <option value="processing">예약·상담중</option>
                                            <option value="rented">렌탈중</option>
                                            <option value="sold">판매 완료</option>
                                            <option value="unavailable">이용 불가</option>
                                        </select>
                                        <button
                                            type="button"
                                            onClick={() => handleToggleCurated(art._id, !art.isCurated)}
                                            aria-label="큐레이션 추천 상태 변경"
                                            className={`p-2 rounded-lg border ${
                                                art.isCurated
                                                    ? 'bg-yellow-50 text-yellow-500 border-yellow-200'
                                                    : 'bg-gray-50 text-gray-400 border-gray-100'
                                            }`}
                                        >
                                            <Star fill={art.isCurated ? 'currentColor' : 'none'} className="w-4 h-4" strokeWidth={art.isCurated ? 0 : 2} />
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        {(art.status === 'pending' || art.status === 'rejected') && (
                                            <button
                                                type="button"
                                                onClick={() => handleUpdateStatus(art._id, 'approved')}
                                                aria-label="승인"
                                                className="p-2 bg-green-50 text-green-600 rounded-lg"
                                            >
                                                <Check className="w-4 h-4" />
                                            </button>
                                        )}
                                        {(art.status === 'pending' || art.status === 'approved') && (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setRejectTarget(art);
                                                    setRejectReason(art.rejection_reason || '');
                                                }}
                                                aria-label="반려"
                                                className="p-2 bg-amber-50 text-amber-700 rounded-lg"
                                            >
                                                <X className="w-4 h-4" />
                                            </button>
                                        )}
                                        {onEdit && (
                                            <button
                                                type="button"
                                                onClick={() => onEdit(art)}
                                                aria-label="수정"
                                                className="p-2 bg-blue-50 text-blue-600 rounded-lg"
                                            >
                                                <Edit3 className="w-4 h-4" />
                                            </button>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => handleDelete(art)}
                                            aria-label="삭제"
                                            disabled={loadingId === art._id}
                                            className="p-2 bg-red-50 text-red-600 rounded-lg"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                        <Link
                                            href={`/artwork/${art._id}`}
                                            target="_blank"
                                            aria-label="작품 상세 보기"
                                            className="p-2 bg-gray-50 text-gray-600 rounded-lg"
                                        >
                                            <ExternalLink className="w-4 h-4" />
                                        </Link>
                                    </div>
                                </div>
                            </div>
                        ))
                    )}
                </div>

                <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left min-w-[960px]">
                        <thead>
                            <tr className="bg-gray-50/70 border-b border-gray-100">
                                <th className="pl-5 pr-2 py-4 w-10">
                                    <input
                                        type="checkbox"
                                        aria-label="현재 페이지 전체 선택"
                                        checked={artworks.length > 0 && selectedIds.length === artworks.length}
                                        onChange={handleToggleSelectAll}
                                        className="w-4 h-4 rounded border-gray-300"
                                    />
                                </th>
                                <th className="px-4 py-4 text-xs font-black text-gray-600 uppercase tracking-widest">작품 정보</th>
                                <th className="px-5 py-4 text-xs font-black text-gray-600 uppercase tracking-widest">작가</th>
                                <th className="px-5 py-4 text-xs font-black text-gray-600 uppercase tracking-widest">가격 정보 (판매/렌탈)</th>
                                <th className="px-5 py-4 text-xs font-black text-gray-600 uppercase tracking-widest text-center">거래 상태</th>
                                <th className="px-4 py-4 text-xs font-black text-gray-600 uppercase tracking-widest text-center">큐레이션</th>
                                <th className="px-5 py-4 text-xs font-black text-gray-600 uppercase tracking-widest">심사 상태</th>
                                <th className="px-6 py-4 text-xs font-black text-gray-600 uppercase tracking-widest text-right">작업</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {isFetching ? (
                                <tr>
                                    <td colSpan={8} className="py-20 text-center text-gray-500 text-sm">
                                        <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2" />
                                        작품 목록을 조회하는 중입니다...
                                    </td>
                                </tr>
                            ) : (
                                artworks.map((art) => (
                                    <tr key={art._id} className="hover:bg-gray-50/40 transition-colors group">
                                        <td className="pl-5 pr-2 py-4">
                                            <input
                                                type="checkbox"
                                                aria-label={`${art.title} 선택`}
                                                checked={selectedIds.includes(art._id)}
                                                onChange={() => handleToggleSelectOne(art._id)}
                                                className="w-4 h-4 rounded border-gray-300"
                                            />
                                        </td>
                                        <td className="px-4 py-4">
                                            <div className="flex items-center gap-4">
                                                <div className="w-14 h-14 rounded-xl overflow-hidden shadow-sm flex-shrink-0 bg-gray-50 border border-gray-100 relative">
                                                    <Image src={art.firebase_image_url} alt={art.title} fill className="object-cover" sizes="56px" />
                                                </div>
                                                <div>
                                                    <p className="font-bold text-gray-900 text-sm">{art.title}</p>
                                                    <div className="flex items-center gap-2 mt-1">
                                                        <span className="text-xs text-gray-600 font-bold">{art.category}</span>
                                                        {art.size && (
                                                            <>
                                                                <span className="w-1 h-1 bg-gray-200 rounded-full" />
                                                                <span className="text-xs text-gray-600 font-medium">{art.size}</span>
                                                            </>
                                                        )}
                                                    </div>
                                                </div>
                                            </div>
                                        </td>
                                        <td className="px-5 py-4 text-sm font-medium text-gray-700">
                                            {art.artist_id?.name || '미정'}
                                        </td>
                                        <td className="px-5 py-4">
                                            <div className="space-y-0.5">
                                                <p className="text-sm font-black text-gray-900">
                                                    {(art.price || 0) > 0 ? `₩${art.price.toLocaleString()}` : '별도 문의'}
                                                </p>
                                                <p className="text-xs font-bold text-blue-600">
                                                    {(art.rental_price || 0) > 0 ? `월 ₩${art.rental_price.toLocaleString()}` : '렌탈 문의'}
                                                </p>
                                            </div>
                                        </td>
                                        <td className="px-5 py-4 text-center">
                                            <select
                                                value={art.rental_status || 'available'}
                                                onChange={(e) =>
                                                    handleUpdateRentalStatus(
                                                        art._id,
                                                        e.target.value as NonNullable<IAdminArtwork['rental_status']>
                                                    )
                                                }
                                                className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold focus:outline-none focus:border-black cursor-pointer"
                                                title="거래/렌탈 상태 변경"
                                            >
                                                <option value="available">대여·구매 가능</option>
                                                <option value="processing">예약·상담중</option>
                                                <option value="rented">렌탈중</option>
                                                <option value="sold">판매 완료</option>
                                                <option value="unavailable">이용 불가</option>
                                            </select>
                                        </td>
                                        <td className="px-4 py-4 text-center">
                                            <button
                                                type="button"
                                                onClick={() => handleToggleCurated(art._id, !art.isCurated)}
                                                className={`p-2 rounded-xl transition-all shadow-sm mx-auto flex items-center justify-center ${
                                                    art.isCurated
                                                        ? 'bg-yellow-50 text-yellow-500 border border-yellow-200'
                                                        : 'bg-gray-50 text-gray-400 border border-gray-100 hover:text-gray-700 hover:bg-gray-100'
                                                }`}
                                                title="큐레이션 추천 상태 변경"
                                            >
                                                <Star fill={art.isCurated ? 'currentColor' : 'none'} className="w-5 h-5" strokeWidth={art.isCurated ? 0 : 2} />
                                            </button>
                                        </td>
                                        <td className="px-5 py-4">
                                            <span
                                                className={`px-3 py-1 text-xs font-black rounded-full border ${
                                                    art.status === 'approved'
                                                        ? 'bg-green-50 text-green-700 border-green-100'
                                                        : art.status === 'rejected'
                                                        ? 'bg-red-50 text-red-700 border-red-100'
                                                        : 'bg-yellow-50 text-yellow-700 border-yellow-100'
                                                }`}
                                            >
                                                {art.status === 'approved' ? '승인됨' : art.status === 'rejected' ? '반려됨' : '대기 중'}
                                            </span>
                                            {art.status === 'rejected' && art.rejection_reason && (
                                                <p className="text-[11px] text-red-600 mt-1.5 max-w-[180px] line-clamp-2" title={art.rejection_reason}>
                                                    사유: {art.rejection_reason}
                                                </p>
                                            )}
                                        </td>
                                        <td className="px-6 py-4 text-right">
                                            {/* 터치 기기에서도 항상 보이는 액션 버튼 */}
                                            <div className="flex items-center justify-end gap-1.5">
                                                {(art.status === 'pending' || art.status === 'rejected') && (
                                                    <button
                                                        type="button"
                                                        onClick={() => handleUpdateStatus(art._id, 'approved')}
                                                        className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-600 hover:text-white transition-all shadow-sm"
                                                        title="승인"
                                                        aria-label="승인"
                                                    >
                                                        {loadingId === art._id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                                                    </button>
                                                )}
                                                {(art.status === 'pending' || art.status === 'approved') && (
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setRejectTarget(art);
                                                            setRejectReason(art.rejection_reason || '');
                                                        }}
                                                        className="p-2 bg-amber-50 text-amber-700 rounded-lg hover:bg-amber-600 hover:text-white transition-all shadow-sm"
                                                        title="반려(보완 요청)"
                                                        aria-label="반려"
                                                    >
                                                        <X className="w-4 h-4" />
                                                    </button>
                                                )}
                                                {onEdit && (
                                                    <button
                                                        type="button"
                                                        onClick={() => onEdit(art)}
                                                        className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition-all shadow-sm"
                                                        title="수정"
                                                        aria-label="수정"
                                                    >
                                                        <Edit3 className="w-4 h-4" />
                                                    </button>
                                                )}
                                                <button
                                                    type="button"
                                                    onClick={() => handleDelete(art)}
                                                    className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-600 hover:text-white transition-all shadow-sm"
                                                    title="삭제"
                                                    aria-label="삭제"
                                                    disabled={loadingId === art._id}
                                                >
                                                    {loadingId === art._id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                                </button>
                                                <Link
                                                    href={`/artwork/${art._id}`}
                                                    target="_blank"
                                                    className="p-2 bg-gray-50 text-gray-600 rounded-lg hover:bg-black hover:text-white transition-all shadow-sm"
                                                    title="작품 상세 페이지 방문"
                                                    aria-label="작품 상세 보기"
                                                >
                                                    <ExternalLink className="w-4 h-4" />
                                                </Link>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            )}
                        </tbody>
                    </table>
                </div>

                {!isFetching && artworks.length === 0 && (
                    <div className="py-24 text-center text-gray-500 font-medium">
                        조건에 맞는 작품이 없습니다.
                    </div>
                )}

                {/* 서버 페이지네이션 */}
                {totalPages > 1 && (
                    <div className="px-6 py-4 border-t border-gray-100 flex items-center justify-between text-xs font-bold text-gray-600">
                        <span>
                            {page} / {totalPages} 페이지 (총 {totalCount.toLocaleString()}점)
                        </span>
                        <div className="flex flex-wrap items-center gap-1.5">
                            <button
                                type="button"
                                disabled={page <= 1 || isFetching}
                                onClick={() => setPage((p) => Math.max(1, p - 1))}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 hover:border-black disabled:opacity-40"
                            >
                                <ChevronLeft className="w-4 h-4" /> 이전
                            </button>
                            {Array.from({ length: Math.min(totalPages, 7) }, (_, idx) => {
                                const start = Math.max(1, Math.min(page - 3, totalPages - 6));
                                const pNum = start + idx;
                                if (pNum > totalPages) return null;
                                return (
                                    <button
                                        key={pNum}
                                        type="button"
                                        disabled={isFetching}
                                        onClick={() => setPage(pNum)}
                                        className={`w-9 h-9 rounded-xl border text-xs font-bold transition-colors ${
                                            pNum === page
                                                ? 'bg-black text-white border-black'
                                                : 'border-gray-200 hover:border-black text-gray-700'
                                        }`}
                                    >
                                        {pNum}
                                    </button>
                                );
                            })}
                            <button
                                type="button"
                                disabled={page >= totalPages || isFetching}
                                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                                className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-gray-200 hover:border-black disabled:opacity-40"
                            >
                                다음 <ChevronRight className="w-4 h-4" />
                            </button>
                        </div>
                    </div>
                )}
            </div>

            {/* 작품 반려 사유 입력 모달 */}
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
                        aria-label="작품 보완 요청 사유 입력"
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white rounded-3xl max-w-lg w-full max-h-[90dvh] overflow-y-auto overscroll-contain p-6 sm:p-8 shadow-2xl space-y-5"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">작품 보완 요청 (반려) 사유 입력</h3>
                                <p className="text-xs text-gray-600 mt-0.5">
                                    &ldquo;{rejectTarget.title}&rdquo; — 입력하신 사유는 작가 대시보드와 알림에 바로 표시됩니다.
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

                        <div className="space-y-2">
                            <span className="text-xs font-bold text-gray-600 block">자주 쓰는 사유 선택</span>
                            <div className="flex flex-wrap gap-1.5">
                                {REJECT_PRESETS.map((preset) => (
                                    <button
                                        key={preset}
                                        type="button"
                                        onClick={() => setRejectReason(preset)}
                                        className="px-3 py-1.5 bg-gray-100 hover:bg-black hover:text-white rounded-xl text-xs font-medium text-left transition-colors"
                                    >
                                        {preset}
                                    </button>
                                ))}
                            </div>
                        </div>

                        <div>
                            <label htmlFor="artwork-reject-reason" className="block text-xs font-bold text-gray-700 mb-1.5">
                                보완 요청 사유 *
                            </label>
                            <textarea
                                id="artwork-reject-reason"
                                rows={3}
                                value={rejectReason}
                                onChange={(e) => setRejectReason(e.target.value)}
                                placeholder="작가가 어떤 항목을 수정해야 승인될 수 있는지 구체적으로 안내해 주세요."
                                className="w-full p-3 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                            />
                        </div>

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
                                onClick={handleConfirmReject}
                                className="px-5 py-2.5 bg-red-600 text-white rounded-xl text-xs font-bold hover:bg-red-700"
                            >
                                반려 사유 전달 및 처리
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default AdminArtworkListView;
