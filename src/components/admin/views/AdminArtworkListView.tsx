"use client";

import React, { useState, useEffect } from 'react';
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
    Trash2
} from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import { updateArtworkStatus, updateArtworkRentalStatus, toggleArtworkCurated } from '@/app/actions/admin';
import { deleteArtwork } from '@/app/actions/artwork';
import { deleteStorageFileByUrl } from '@/lib/upload';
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
    rental_status?: 'available' | 'processing' | 'rented' | 'unavailable';
    status: 'pending' | 'approved' | 'rejected';
    rejection_reason?: string;
    isCurated: boolean;
    createdAt: string | Date;
}

interface AdminArtworkListViewProps {
    initialArtworks: IAdminArtwork[];
    onEdit?: (artwork: IAdminArtwork) => void;
}

const AdminArtworkListView = ({ initialArtworks, onEdit }: AdminArtworkListViewProps) => {
    const toast = useToast();
    const confirm = useConfirm();
    const [artworks, setArtworks] = useState<IAdminArtwork[]>(initialArtworks);
    useEffect(() => {
        setArtworks(initialArtworks);
    }, [initialArtworks]);
    const [searchTerm, setSearchTerm] = useState('');
    const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
    const [loadingId, setLoadingId] = useState<string | null>(null);
    const [rejectTarget, setRejectTarget] = useState<IAdminArtwork | null>(null);
    const [rejectReason, setRejectReason] = useState('');

    const REJECT_PRESETS = [
        '작품 이미지 해상도 또는 조명·구도 보완이 필요합니다.',
        '작품 규격(호수·가로/세로) 또는 재료 정보를 정확히 기입해 주세요.',
        '판매가 또는 월 렌탈료 책정 기준 확인이 필요합니다.',
        '작품 설명 및 제작 연도 정보를 보완해 주세요.',
    ];

    const filteredArtworks = artworks.filter(art => {
        const matchesSearch = art.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
            art.artist_id?.name?.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesStatus = statusFilter === 'all' || art.status === statusFilter;
        return matchesSearch && matchesStatus;
    });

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

    const handleUpdateRentalStatus = async (id: string, rental_status: 'available' | 'processing' | 'rented' | 'unavailable') => {
        const previous = artworks.find(a => a._id === id)?.rental_status;
        setArtworks(prev => prev.map(art => art._id === id ? { ...art, rental_status } : art));

        try {
            const res = await updateArtworkRentalStatus(id, rental_status);
            if (!res.success) {
                setArtworks(prev => prev.map(art => art._id === id ? { ...art, rental_status: previous } : art));
                toast.error(res.error || '렌탈 상태 변경에 실패했습니다.');
            } else {
                toast.success('렌탈 상태가 변경되었습니다.');
            }
        } catch (error) {
            console.error(error);
            setArtworks(prev => prev.map(art => art._id === id ? { ...art, rental_status: previous } : art));
            toast.error('렌탈 상태 변경 중 오류가 발생했습니다.');
        }
    };

    const handleToggleCurated = async (id: string, isCurated: boolean) => {
        const res = await toggleArtworkCurated(id, isCurated);
        if (res.success) {
            setArtworks(prev => prev.map(art => art._id === id ? { ...art, isCurated } : art));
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
                setArtworks(prev => prev.filter(art => art._id !== artwork._id));
                toast.success('작품이 삭제되었습니다.');
            } else {
                toast.error('작품 삭제에 실패했습니다: ' + res.error);
            }
        } finally {
            setLoadingId(null);
        }
    };

    const exportToExcel = async () => {
        try {
            const ExcelJS = (await import('exceljs')).default;
            const workbook = new ExcelJS.Workbook();
            const worksheet = workbook.addWorksheet('작품목록');

            worksheet.columns = [
                { header: '작품명', key: 'title', width: 24 },
                { header: '작가', key: 'artist', width: 16 },
                { header: '카테고리', key: 'category', width: 16 },
                { header: '호수', key: 'size', width: 12 },
                { header: '제작연도', key: 'year', width: 10 },
                { header: '재료', key: 'material', width: 20 },
                { header: '판매가', key: 'price', width: 14 },
                { header: '월렌탈료', key: 'rental_price', width: 14 },
                { header: '렌탈상태', key: 'rental_status', width: 12 },
                { header: '상태', key: 'status', width: 10 },
                { header: '추천여부', key: 'isCurated', width: 10 },
                { header: '등록일', key: 'createdAt', width: 14 },
            ];

            filteredArtworks.forEach((art) => {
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
                    status: art.status === 'approved' ? '승인' : art.status === 'rejected' ? '거절' : '대기',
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
            a.download = `ArtsFactory_Admin_Artworks_${new Date().toISOString().split('T')[0]}.xlsx`;
            a.click();
            URL.revokeObjectURL(url);
            toast.success('엑셀 파일이 다운로드되었습니다.');
        } catch (err) {
            console.error('Excel export failed:', err);
            toast.error('엑셀 내보내기에 실패했습니다.');
        }
    };

    return (
        <div className="space-y-6 animate-in fade-in duration-500">
            {/* Control Bar */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="flex items-center gap-4 flex-1">
                    <div className="relative flex-1 max-w-md group">
                        <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600 group-focus-within:text-black transition-colors" />
                        <input
                            type="text"
                            placeholder="작품명 또는 작가명 검색"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="w-full pl-12 pr-4 py-3 bg-white border border-gray-100 rounded-2xl text-sm focus:outline-none focus:ring-2 focus:ring-black/5 focus:border-black transition-all shadow-sm"
                        />
                    </div>
                    <div className="relative">
                        <Filter className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                        <select
                            value={statusFilter}
                            onChange={(e) => setStatusFilter(e.target.value as IAdminArtwork['status'] | 'all')}
                            className="pl-12 pr-10 py-3 bg-white border border-gray-100 rounded-2xl text-sm focus:outline-none focus:border-black transition-all shadow-sm appearance-none cursor-pointer"
                            title="작품 상태 필터"
                        >
                            <option value="all">전체 상태</option>
                            <option value="pending">승인 대기</option>
                            <option value="approved">승인 완료</option>
                            <option value="rejected">거절됨</option>
                        </select>
                    </div>
                </div>

                <button
                    onClick={exportToExcel}
                    className="flex items-center gap-2 px-6 py-3 border border-gray-200 text-gray-600 rounded-xl text-sm font-bold hover:bg-gray-50 transition-all active:scale-95"
                >
                    <Download className="w-4 h-4" /> 엑셀 내보내기
                </button>
            </div>

            {/* Table Section */}
            <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm overflow-hidden">
                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                        <thead>
                            <tr className="bg-gray-50/50 border-b border-gray-50">
                                <th className="px-8 py-5 text-xs font-black text-gray-600 uppercase tracking-widest">작품 정보</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest">작가</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest">가격 정보 (판매/렌탈)</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest text-center">렌탈 상태</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest text-center">큐레이션</th>
                                <th className="px-6 py-5 text-xs font-black text-gray-600 uppercase tracking-widest">상태</th>
                                <th className="px-8 py-5 text-xs font-black text-gray-600 uppercase tracking-widest text-right">작업</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-50">
                            {filteredArtworks.map((art) => (
                                <tr key={art._id} className="hover:bg-gray-50/30 transition-colors group">
                                    <td className="px-8 py-5">
                                        <div className="flex items-center gap-4">
                                            <div className="w-14 h-14 rounded-xl overflow-hidden shadow-sm flex-shrink-0 bg-gray-50 border border-gray-100 relative">
                                                <Image src={art.firebase_image_url} alt={art.title} fill className="object-cover group-hover:scale-110 transition-transform duration-500" />
                                            </div>
                                            <div>
                                                <p className="font-bold text-gray-900 text-sm">{art.title}</p>
                                                <div className="flex items-center gap-2 mt-1">
                                                    <span className="text-xs text-gray-600 font-bold uppercase tracking-tighter">{art.category}</span>
                                                    <span className="w-1 h-1 bg-gray-200 rounded-full" />
                                                    <span className="text-xs text-gray-600 font-medium">{art.size}</span>
                                                </div>
                                            </div>
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 text-sm font-medium text-gray-600">
                                        {art.artist_id?.name || 'Unknown'}
                                    </td>
                                    <td className="px-6 py-5">
                                        <div className="space-y-0.5">
                                            <p className="text-sm font-black text-gray-900">₩{art.price?.toLocaleString()}</p>
                                            <p className="text-xs font-bold text-blue-500">월 ₩{art.rental_price?.toLocaleString()}</p>
                                        </div>
                                    </td>
                                    <td className="px-6 py-5 text-center">
                                        <select
                                            value={art.rental_status || 'available'}
                                            onChange={(e) => handleUpdateRentalStatus(art._id, e.target.value as IAdminArtwork['rental_status'] & string)}
                                            className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs font-bold focus:outline-none focus:border-black cursor-pointer"
                                            title="렌탈 상태 변경"
                                        >
                                            <option value="available">대여 가능</option>
                                            <option value="processing">대여 진행중</option>
                                            <option value="rented">대여 완료</option>
                                            <option value="unavailable">대여 불가</option>
                                        </select>
                                    </td>
                                    <td className="px-6 py-5 text-center">
                                        <button
                                            onClick={() => handleToggleCurated(art._id, !art.isCurated)}
                                            className={`p-2 rounded-xl transition-all shadow-sm mx-auto flex items-center justify-center ${art.isCurated
                                                ? 'bg-yellow-50 text-yellow-400 border border-yellow-100'
                                                : 'bg-gray-50 text-gray-500 border border-gray-100 hover:text-gray-700 hover:bg-gray-100'
                                                }`}
                                            title="큐레이션 추천 상태 변경"
                                        >
                                            <Star fill={art.isCurated ? "currentColor" : "none"} className="w-5 h-5" strokeWidth={art.isCurated ? 0 : 2} />
                                        </button>
                                    </td>
                                    <td className="px-6 py-5">
                                        <span className={`px-3 py-1 text-xs font-black uppercase tracking-widest rounded-full border ${art.status === 'approved' ? 'bg-green-50 text-green-600 border-green-100' :
                                            art.status === 'rejected' ? 'bg-red-50 text-red-600 border-red-100' :
                                                'bg-yellow-50 text-yellow-600 border-yellow-100'
                                            }`}>
                                            {art.status === 'approved' ? '승인됨' : art.status === 'rejected' ? '반려됨' : '대기 중'}
                                        </span>
                                        {art.status === 'rejected' && art.rejection_reason && (
                                            <p className="text-[11px] text-red-600 mt-1.5 max-w-[180px] line-clamp-2" title={art.rejection_reason}>
                                                사유: {art.rejection_reason}
                                            </p>
                                        )}
                                    </td>
                                    <td className="px-8 py-5 text-right">
                                        <div className="flex items-center justify-end gap-2 opacity-0 group-hover:opacity-100 transition-opacity">
                                            {art.status === 'pending' || art.status === 'rejected' ? (
                                                <button
                                                    onClick={() => handleUpdateStatus(art._id, 'approved')}
                                                    className="p-2 bg-green-50 text-green-600 rounded-lg hover:bg-green-600 hover:text-white transition-all shadow-sm"
                                                    title="승인"
                                                >
                                                    {loadingId === art._id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                                                </button>
                                            ) : null}
                                            {art.status === 'pending' || art.status === 'approved' ? (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setRejectTarget(art);
                                                        setRejectReason(art.rejection_reason || '');
                                                    }}
                                                    className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-600 hover:text-white transition-all shadow-sm"
                                                    title="반려(보완 요청)"
                                                >
                                                    <X className="w-4 h-4" />
                                                </button>
                                            ) : null}
                                            {onEdit && (
                                                <button
                                                    onClick={() => onEdit(art)}
                                                    className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-600 hover:text-white transition-all shadow-sm"
                                                    title="수정"
                                                >
                                                    <Edit3 className="w-4 h-4" />
                                                </button>
                                            )}
                                            <button
                                                onClick={() => handleDelete(art)}
                                                className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-600 hover:text-white transition-all shadow-sm"
                                                title="삭제"
                                                disabled={loadingId === art._id}
                                            >
                                                {loadingId === art._id ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash2 className="w-4 h-4" />}
                                            </button>
                                            <Link href={`/artwork/${art._id}`} target="_blank" className="p-2 bg-gray-50 text-gray-600 rounded-lg hover:bg-black hover:text-white transition-all shadow-sm" title="작품 상세 페이지 방문">
                                                <ExternalLink className="w-4 h-4" />
                                            </Link>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
                {filteredArtworks.length === 0 && (
                    <div className="py-32 text-center text-gray-500 font-medium">
                        조건에 맞는 작품이 없습니다.
                    </div>
                )}
            </div>

            {/* 작품 반려 사유 입력 모달 */}
            {rejectTarget && (
                <div className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl max-w-lg w-full p-6 sm:p-8 shadow-2xl space-y-5">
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
