"use client";

import React, { useState, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import PartnerSidebar, { ViewType } from './PartnerSidebar';
import UploadForm, { PartnerArtworkEditData } from '../upload/UploadForm';
import ArtworkListView from './views/ArtworkListView';
import ProfileView from './views/ProfileView';
import SalesStatusView from './views/SalesStatusView';
import PartnerBulkUploadView from './views/PartnerBulkUploadView';
import PartnerInquirySummaryWidget from './views/PartnerInquirySummaryWidget';
import NotificationBell from '../layout/NotificationBell';
import {
    Home as HomeIcon,
    Palette,
    ChevronRight,
    Clock,
    XCircle,
    Menu,
    BarChart3,
    AlertCircle,
    PlusCircle,
    Layers,
} from 'lucide-react';

const ViewContainer = ({ children, title }: { children: React.ReactNode; title: string }) => (
    <div>
        <div className="mb-8 print:hidden">
            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">{title}</h2>
        </div>
        {children}
    </div>
);

interface PartnerDashboardProps {
    partnerName: string;
    partnerId: string;
    stats: {
        total: number;
        approved: number;
        pending: number;
        rejected: number;
    };
}

const VALID_TABS: ViewType[] = ['home', 'artworks', 'upload', 'bulk-upload', 'sales', 'profile', 'analytics'];

function PartnerDashboardInner({ partnerName, partnerId, stats }: PartnerDashboardProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlTab = searchParams.get('tab') as ViewType | null;
    const initialTab: ViewType = urlTab && VALID_TABS.includes(urlTab) ? urlTab : 'home';

    const [currentView, setCurrentView] = useState<ViewType>(initialTab);
    const [artworkStatusFilter, setArtworkStatusFilter] = useState<'all' | 'approved' | 'pending' | 'rejected'>('all');
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [editingArtwork, setEditingArtwork] = useState<PartnerArtworkEditData | null>(null);

    // URL ?tab= 변경(예: 알림 종 링크 클릭, 뒤로가기) 시 대시보드 탭 동기화
    React.useEffect(() => {
        if (urlTab && VALID_TABS.includes(urlTab)) {
            setCurrentView((prev) => (prev === urlTab ? prev : urlTab));
        } else if (!urlTab) {
            setCurrentView((prev) => (prev === 'artwork-edit' ? prev : 'home'));
        }
    }, [urlTab]);

    const navigateTab = (view: ViewType, filterStatus?: 'all' | 'approved' | 'pending' | 'rejected') => {
        if (filterStatus) setArtworkStatusFilter(filterStatus);
        setCurrentView(view);
        if (VALID_TABS.includes(view)) {
            const nextUrl = view === 'home' ? '/partner' : `/partner?tab=${view}`;
            router.replace(nextUrl, { scroll: false });
        }
    };

    const approvalRate = stats.total > 0 ? Math.round((stats.approved / stats.total) * 100) : 0;

    const renderView = () => {
        switch (currentView) {
            case 'home':
                return (
                    <div className="space-y-8">
                        <div>
                            <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
                                안녕하세요, {partnerName} 작가님!
                            </h2>
                            <p className="text-gray-700 mt-1 text-sm sm:text-base">오늘의 작품 등록 및 심사 현황을 확인해보세요.</p>
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                            {[
                                { label: '전체 작품', value: stats.total, filter: 'all' as const, icon: HomeIcon, color: 'text-gray-700', bg: 'bg-gray-50' },
                                { label: '승인된 작품', value: stats.approved, filter: 'approved' as const, icon: Palette, color: 'text-blue-500', bg: 'bg-blue-50' },
                                { label: '심사 대기', value: stats.pending, filter: 'pending' as const, icon: Clock, color: 'text-orange-500', bg: 'bg-orange-50' },
                                { label: '반려된 작품', value: stats.rejected, filter: 'rejected' as const, icon: XCircle, color: 'text-red-500', bg: 'bg-red-50' },
                            ].map((stat) => (
                                <button
                                    key={stat.label}
                                    type="button"
                                    onClick={() => navigateTab('artworks', stat.filter)}
                                    className="text-left bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md hover:border-gray-300 transition-all"
                                >
                                    <div className={`${stat.bg} ${stat.color} w-11 h-11 rounded-xl flex items-center justify-center mb-4`}>
                                        <stat.icon className="w-5 h-5" />
                                    </div>
                                    <p className="text-xs sm:text-sm font-bold text-gray-700">{stat.label}</p>
                                    <h3 className="text-2xl sm:text-3xl font-black text-gray-900 mt-1">{stat.value}</h3>
                                </button>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
                            <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-8">
                                <div className="flex items-center justify-between mb-6">
                                    <h3 className="font-bold text-xl">작품 관리 바로가기</h3>
                                    <button
                                        type="button"
                                        onClick={() => navigateTab('artworks', 'all')}
                                        className="text-sm font-bold text-gray-600 hover:text-black flex items-center gap-1"
                                    >
                                        전체보기 <ChevronRight className="w-4 h-4" />
                                    </button>
                                </div>
                                <div className="flex flex-col items-center justify-center py-8 text-gray-600 text-center space-y-5">
                                    <Palette className="w-12 h-12 opacity-20" />
                                    <p className="text-sm">
                                        {stats.total > 0
                                            ? `현재 총 ${stats.total}점의 작품이 등록되어 있습니다. 작품 관리에서 검색·수정·재심사 요청을 할 수 있습니다.`
                                            : '아직 등록된 작품이 없습니다. 첫 번째 작품을 등록해 보세요!'}
                                    </p>
                                    <div className="flex flex-wrap justify-center gap-2.5">
                                        <button
                                            type="button"
                                            onClick={() => navigateTab('upload')}
                                            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-black text-white rounded-xl text-xs font-bold hover:bg-gray-800 transition-colors"
                                        >
                                            <PlusCircle className="w-3.5 h-3.5" /> 새 작품 등록
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => navigateTab('bulk-upload')}
                                            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-gray-100 text-gray-800 rounded-xl text-xs font-bold hover:bg-gray-200 transition-colors"
                                        >
                                            <Layers className="w-3.5 h-3.5" /> 작품 대량 등록
                                        </button>
                                        {stats.total > 0 && (
                                            <button
                                                type="button"
                                                onClick={() => navigateTab('artworks', 'all')}
                                                className="px-5 py-2.5 border border-gray-200 text-gray-800 rounded-xl text-xs font-bold hover:border-black transition-colors"
                                            >
                                                내 작품 목록
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="bg-black text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between shadow-xl shadow-gray-200">
                                <div>
                                    <h3 className="font-bold text-xl mb-3">작가 프로필 · 정산 계좌</h3>
                                    <p className="text-sm text-gray-300 leading-relaxed">
                                        작가 소개, 대표 사진, 서명, 전시 이력 및 정산 계좌를 최신 상태로 유지하면 큐레이션 노출과 신속한 정산에 도움이 됩니다.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => navigateTab('profile')}
                                    className="w-full py-4 bg-white text-black rounded-xl font-bold mt-8 hover:bg-gray-100 transition-colors active:scale-95 shadow-lg shadow-white/10"
                                >
                                    프로필 · 정산 계좌 업데이트
                                </button>
                            </div>
                        </div>

                        <PartnerInquirySummaryWidget partnerId={partnerId} />
                    </div>
                );
            case 'upload':
                return (
                    <ViewContainer title="새 작품 등록">
                        <UploadForm
                            key="new-artwork"
                            artistId={partnerId}
                            hideTitle
                            onSuccess={() => {
                                router.refresh();
                                navigateTab('artworks', 'all');
                            }}
                        />
                    </ViewContainer>
                );
            case 'bulk-upload':
                return (
                    <ViewContainer title="작품 대량 등록">
                        <PartnerBulkUploadView
                            artistId={partnerId}
                            onAllDone={() => {
                                router.refresh();
                                navigateTab('artworks', 'all');
                            }}
                        />
                    </ViewContainer>
                );
            case 'artwork-edit':
                return (
                    <ViewContainer title="작품 정보 수정">
                        <UploadForm
                            key={editingArtwork?._id || 'edit-artwork'}
                            artistId={partnerId}
                            initialData={editingArtwork}
                            hideTitle
                            onCancel={() => {
                                setEditingArtwork(null);
                                navigateTab('artworks');
                            }}
                            onSuccess={() => {
                                setEditingArtwork(null);
                                router.refresh();
                                navigateTab('artworks');
                            }}
                        />
                    </ViewContainer>
                );
            case 'artworks':
                return (
                    <ViewContainer title="작품 관리">
                        <ArtworkListView
                            artistId={partnerId}
                            initialStatusFilter={artworkStatusFilter}
                            onNewClick={() => navigateTab('upload')}
                            onEdit={(art) => {
                                setEditingArtwork(art);
                                setCurrentView('artwork-edit');
                            }}
                        />
                    </ViewContainer>
                );
            case 'sales':
                return (
                    <ViewContainer title="판매/렌탈 정산">
                        <SalesStatusView
                            partnerId={partnerId}
                            onGoProfile={() => navigateTab('profile')}
                        />
                    </ViewContainer>
                );
            case 'profile':
                return (
                    <ViewContainer title="작가 프로필 관리">
                        <ProfileView artistId={partnerId} />
                    </ViewContainer>
                );
            case 'analytics':
                return (
                    <ViewContainer title="활동 통계">
                        <div className="space-y-8">
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                                    <div className="w-10 h-10 bg-gray-100 text-black rounded-xl flex items-center justify-center mb-4">
                                        <BarChart3 className="w-5 h-5" />
                                    </div>
                                    <p className="text-sm font-medium text-gray-600">등록 작품 승인률</p>
                                    <h3 className="text-3xl font-black text-gray-900 mt-1">{approvalRate}%</h3>
                                    <p className="text-xs text-gray-600 mt-2">
                                        총 {stats.total}점 중 {stats.approved}점 갤러리 노출 중
                                    </p>
                                </div>
                                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                                    <div className="w-10 h-10 bg-orange-50 text-orange-600 rounded-xl flex items-center justify-center mb-4">
                                        <Clock className="w-5 h-5" />
                                    </div>
                                    <p className="text-sm font-medium text-gray-600">심사 대기 작품</p>
                                    <h3 className="text-3xl font-black text-gray-900 mt-1">{stats.pending}점</h3>
                                    <p className="text-xs text-gray-600 mt-2">관리자 검토 완료 시 자동 게시됩니다</p>
                                </div>
                                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                                    <div className="w-10 h-10 bg-red-50 text-red-600 rounded-xl flex items-center justify-center mb-4">
                                        <AlertCircle className="w-5 h-5" />
                                    </div>
                                    <p className="text-sm font-medium text-gray-600">반려 / 보완 필요</p>
                                    <h3 className="text-3xl font-black text-gray-900 mt-1">{stats.rejected}점</h3>
                                    <p className="text-xs text-gray-600 mt-2">작품 관리에서 보완 사유를 확인해 재심사를 요청할 수 있습니다</p>
                                </div>
                            </div>

                            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-5">
                                <h3 className="font-bold text-lg text-gray-900">작품 심사 상태 분포</h3>
                                {[
                                    { label: '노출 중 (승인)', count: stats.approved, color: 'bg-green-500' },
                                    { label: '심사 대기', count: stats.pending, color: 'bg-orange-400' },
                                    { label: '보완 요청(반려)', count: stats.rejected, color: 'bg-red-400' },
                                ].map((row) => {
                                    const pct = stats.total > 0 ? Math.round((row.count / stats.total) * 100) : 0;
                                    return (
                                        <div key={row.label} className="space-y-1.5">
                                            <div className="flex justify-between text-xs font-bold text-gray-700">
                                                <span>{row.label}</span>
                                                <span>{row.count}점 ({pct}%)</span>
                                            </div>
                                            <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                                                <div className={`h-full rounded-full ${row.color}`} style={{ width: `${pct}%` }} />
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="bg-white p-6 sm:p-8 rounded-2xl border border-gray-100 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                                <div>
                                    <h3 className="font-bold text-lg text-gray-900">판매 · 렌탈 매출 및 정산 명세서</h3>
                                    <p className="text-xs sm:text-sm text-gray-600 mt-1">
                                        월별 확정 매출, 원천징수 참고 계산 및 정산 명세서 인쇄/PDF 출력은 전용 정산 메뉴에서 확인하세요.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => navigateTab('sales')}
                                    className="px-6 py-3 bg-black text-white rounded-xl text-xs sm:text-sm font-bold hover:bg-gray-800 transition-colors shrink-0"
                                >
                                    판매/렌탈 정산 보기 →
                                </button>
                            </div>
                        </div>
                    </ViewContainer>
                );
            default:
                return null;
        }
    };

    return (
        <div className="min-h-screen bg-[#fafafa]">
            <PartnerSidebar
                partnerId={partnerId}
                currentView={currentView}
                setView={(v) => navigateTab(v, v === 'artworks' ? 'all' : undefined)}
                isCollapsed={isCollapsed}
                setIsCollapsed={setIsCollapsed}
                mobileOpen={mobileOpen}
                setMobileOpen={setMobileOpen}
            />

            {/* 단일 통합 상단 바 (모바일/데스크톱 공통 NotificationBell 1개만 마운트, 인쇄 시 숨김) */}
            <header
                className={`sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-gray-100 px-4 sm:px-8 py-3 flex items-center justify-between print:hidden transition-all duration-300 ${
                    isCollapsed ? 'lg:pl-24' : 'lg:pl-68'
                }`}
            >
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => setMobileOpen(true)}
                        aria-label="파트너 메뉴 열기"
                        className="lg:hidden p-2 rounded-xl hover:bg-gray-100 text-gray-700"
                    >
                        <Menu className="w-5 h-5" />
                    </button>
                    <span className="text-xs sm:text-sm font-black tracking-tight text-black">
                        ARTS FACTORY 파트너 포털
                    </span>
                </div>
                <div className="flex items-center gap-3">
                    <NotificationBell />
                </div>
            </header>

            <main
                className={`transition-all duration-300 min-h-screen p-4 sm:p-8 lg:p-12 ${
                    isCollapsed ? 'lg:pl-28' : 'lg:pl-72'
                }`}
            >
                <div className="max-w-6xl mx-auto">{renderView()}</div>
            </main>
        </div>
    );
}

const PartnerDashboard = (props: PartnerDashboardProps) => (
    <Suspense fallback={<div className="min-h-screen bg-[#fafafa] flex items-center justify-center text-sm text-gray-500">파트너 포털을 불러오는 중...</div>}>
        <PartnerDashboardInner {...props} />
    </Suspense>
);

export default PartnerDashboard;
