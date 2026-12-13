"use client";

import React, { useState, Suspense, useMemo } from 'react';
import dynamic from 'next/dynamic';
import { useRouter, useSearchParams } from 'next/navigation';
import { Menu } from 'lucide-react';
import AdminSidebar, { AdminViewType } from './AdminSidebar';
import AdminArtworkListView, { IAdminArtwork } from './views/AdminArtworkListView';
import AdminArtistListView, { IArtist } from './views/AdminArtistListView';
import AdminArtistRegisterView from './views/AdminArtistRegisterView';
import AdminMagazineListView from './views/AdminMagazineListView';
import AdminInquiryListView from './views/AdminInquiryListView';
import OrderManagementView from './views/OrderManagementView';
import SubscriptionManagementView from './views/SubscriptionManagementView';
import AdminNoticeListView from './views/AdminNoticeListView';
import NotificationBell from '../layout/NotificationBell';
import type { AdminStatsData } from './views/StatsView';
import type { IMagazine } from './views/AdminMagazineEditorView';
import type { IBaseNotice } from '@/models/Notice';

const ViewFallback = () => (
    <div className="w-full py-24 flex items-center justify-center text-gray-600 text-sm font-medium">
        화면을 불러오는 중...
    </div>
);

const StatsView = dynamic(() => import('./views/StatsView'), { loading: ViewFallback });
const AdminUploadView = dynamic(() => import('./views/AdminUploadView'), { loading: ViewFallback });
const BulkUploadView = dynamic(() => import('./views/BulkUploadView'), { loading: ViewFallback });
const SettingsView = dynamic(() => import('./views/SettingsView'), { loading: ViewFallback });
const AdminMagazineEditorView = dynamic(() => import('./views/AdminMagazineEditorView'), { loading: ViewFallback });
const AdminNoticeEditorView = dynamic(() => import('./views/AdminNoticeEditorView'), { loading: ViewFallback });
const AdminLogisticsView = dynamic(() => import('./views/AdminLogisticsView'), { loading: ViewFallback });
const AdminMemberListView = dynamic(() => import('./views/AdminMemberListView'), { loading: ViewFallback });

const URL_SYNCABLE_VIEWS: AdminViewType[] = [
    'home',
    'inquiries',
    'logistics',
    'orders',
    'subscriptions',
    'artworks',
    'upload',
    'bulk-upload',
    'magazine',
    'notices',
    'artists',
    'members',
    'artist-register',
    'settings',
];

const VIEW_TITLES: Record<AdminViewType, string> = {
    home: '관리자 대시보드',
    artworks: '작품 승인 관리',
    'artwork-edit': '작품 정보 수정',
    upload: '작품 대리 등록',
    'bulk-upload': '작품 대량 업로드',
    magazine: '매거진 관리',
    'magazine-edit': '매거진 편집',
    artists: '작가(파트너) 관리',
    members: '회원 관리',
    'artist-register': '작가 신규 등록',
    'artist-edit': '작가 정보 수정',
    settings: '플랫폼 설정',
    inquiries: '1:1 · B2B 문의 관리',
    logistics: '아트물류 관리',
    orders: '주문 관리 (입금 · 배송)',
    subscriptions: '구독(렌탈) 관리',
    notices: '공지사항 관리',
    'notice-edit': '공지사항 편집',
};

interface ExtendedAdminStats extends AdminStatsData {
    pendingInquiries?: number;
    pendingOrders?: number;
    overdueSubscriptions?: number;
}

interface AdminDashboardProps {
    initialArtworks: IAdminArtwork[];
    initialUsers: IArtist[];
    stats: ExtendedAdminStats;
}

function AdminDashboardInner({ initialArtworks, initialUsers, stats }: AdminDashboardProps) {
    const router = useRouter();
    const searchParams = useSearchParams();
    const urlTab = searchParams.get('tab') as AdminViewType | null;
    const initialTab: AdminViewType =
        urlTab && URL_SYNCABLE_VIEWS.includes(urlTab) ? urlTab : 'home';

    const [currentView, setCurrentView] = useState<AdminViewType>(initialTab);
    const [prevUrlTab, setPrevUrlTab] = useState(urlTab);
    if (prevUrlTab !== urlTab) {
        setPrevUrlTab(urlTab);
        if (urlTab && URL_SYNCABLE_VIEWS.includes(urlTab)) {
            setCurrentView(urlTab);
        } else if (!urlTab) {
            setCurrentView('home');
        }
    }

    const [isCollapsed, setIsCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [editingMagazine, setEditingMagazine] = useState<IMagazine | undefined>(undefined);
    const [editingArtwork, setEditingArtwork] = useState<IAdminArtwork | undefined>(undefined);
    const [editingArtist, setEditingArtist] = useState<IArtist | undefined>(undefined);
    const [editingNotice, setEditingNotice] = useState<Partial<IBaseNotice> | undefined>(undefined);

    const approvedPartners = useMemo(
        () => initialUsers.filter((u) => u.role === 'partner' && u.status === 'approved'),
        [initialUsers]
    );

    const navigateView = (view: AdminViewType) => {
        setCurrentView(view);
        if (URL_SYNCABLE_VIEWS.includes(view)) {
            const nextUrl = view === 'home' ? '/admin' : `/admin?tab=${view}`;
            router.replace(nextUrl, { scroll: false });
        }
    };

    const refreshAndGo = (view: AdminViewType) => {
        router.refresh();
        navigateView(view);
    };

    const renderView = () => {
        switch (currentView) {
            case 'home':
                return <StatsView stats={stats} setView={navigateView} />;
            case 'artworks':
                return (
                    <AdminArtworkListView
                        initialArtworks={initialArtworks}
                        initialTotalCount={stats.totalArtworks}
                        onEdit={(art) => {
                            setEditingArtwork(art);
                            setCurrentView('artwork-edit');
                        }}
                    />
                );
            case 'artwork-edit':
                return (
                    <AdminUploadView
                        key={editingArtwork?._id || 'edit-artwork'}
                        users={approvedPartners}
                        initialData={editingArtwork}
                        onBack={() => navigateView('artworks')}
                        onSuccess={() => refreshAndGo('artworks')}
                    />
                );
            case 'upload':
                return (
                    <AdminUploadView
                        key="new-artwork"
                        users={approvedPartners}
                        onSuccess={() => refreshAndGo('artworks')}
                    />
                );
            case 'bulk-upload':
                return <BulkUploadView users={approvedPartners} />;
            case 'artists':
                return (
                    <AdminArtistListView
                        users={initialUsers}
                        onEdit={(artist) => {
                            setEditingArtist(artist);
                            setCurrentView('artist-edit');
                        }}
                    />
                );
            case 'members':
                return <AdminMemberListView />;
            case 'artist-register':
                return (
                    <AdminArtistRegisterView
                        key="new-artist"
                        onSuccess={() => refreshAndGo('artists')}
                    />
                );
            case 'artist-edit':
                return (
                    <AdminArtistRegisterView
                        key={editingArtist?._id || 'edit-artist'}
                        initialData={editingArtist}
                        isEdit={true}
                        onBack={() => navigateView('artists')}
                        onSuccess={() => refreshAndGo('artists')}
                    />
                );
            case 'settings':
                return <SettingsView />;
            case 'magazine':
                return (
                    <AdminMagazineListView
                        onEdit={(mag) => {
                            setEditingMagazine(mag);
                            setCurrentView('magazine-edit');
                        }}
                        onCreate={() => {
                            setEditingMagazine(undefined);
                            setCurrentView('magazine-edit');
                        }}
                    />
                );
            case 'magazine-edit':
                return (
                    <AdminMagazineEditorView
                        key={editingMagazine?._id || 'new-magazine'}
                        initialData={editingMagazine}
                        onBack={() => navigateView('magazine')}
                        onSuccess={() => refreshAndGo('magazine')}
                    />
                );
            case 'inquiries':
                return <AdminInquiryListView />;
            case 'logistics':
                return <AdminLogisticsView />;
            case 'orders':
                return <OrderManagementView />;
            case 'subscriptions':
                return <SubscriptionManagementView />;
            case 'notices':
                return (
                    <AdminNoticeListView
                        onEdit={(notice) => {
                            setEditingNotice(notice);
                            setCurrentView('notice-edit');
                        }}
                        onCreate={() => {
                            setEditingNotice(undefined);
                            setCurrentView('notice-edit');
                        }}
                    />
                );
            case 'notice-edit':
                return (
                    <AdminNoticeEditorView
                        key={editingNotice?._id ? String(editingNotice._id) : 'new-notice'}
                        initialData={editingNotice}
                        onBack={() => navigateView('notices')}
                        onSuccess={() => refreshAndGo('notices')}
                    />
                );
            default:
                return <StatsView stats={stats} setView={navigateView} />;
        }
    };

    return (
        <div className="flex min-h-screen bg-[#fafafa]">
            <AdminSidebar
                currentView={currentView}
                setView={navigateView}
                isCollapsed={isCollapsed}
                setIsCollapsed={setIsCollapsed}
                mobileOpen={mobileOpen}
                setMobileOpen={setMobileOpen}
                pendingCounts={{
                    artworks: stats.pendingArtworks || 0,
                    artists: stats.pendingArtists || 0,
                    logistics: stats.pendingLogistics || 0,
                    inquiries: stats.pendingInquiries || 0,
                    orders: stats.pendingOrders || 0,
                    subscriptions: stats.overdueSubscriptions || 0,
                }}
            />

            <main className={`flex-1 ml-0 ${isCollapsed ? 'lg:ml-20' : 'lg:ml-64'} min-h-screen bg-[#fcfcfc] overflow-y-auto transition-all duration-300 relative`}>
                {/* 상단 통합 헤더 */}
                <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-gray-100 px-4 sm:px-8 py-4 sm:py-5 flex items-center justify-between print:hidden">
                    <div className="flex items-center gap-3 sm:gap-4">
                        <button
                            type="button"
                            onClick={() => setMobileOpen(true)}
                            aria-label="관리자 메뉴 열기"
                            className="lg:hidden p-2 rounded-xl hover:bg-gray-100 text-gray-700"
                        >
                            <Menu className="w-5 h-5" />
                        </button>
                        <div className="w-1 h-6 bg-black rounded-full hidden sm:block" />
                        <h1 className="text-base sm:text-lg font-black tracking-tighter text-black">
                            {VIEW_TITLES[currentView] || '관리자 콘솔'}
                        </h1>
                    </div>

                    <div className="flex items-center gap-3 sm:gap-5">
                        <NotificationBell />
                        <div className="hidden sm:flex flex-col items-end">
                            <span className="text-xs font-black text-black leading-none">MASTER ADMIN</span>
                            <span className="text-xs text-gray-600 font-bold uppercase tracking-widest mt-1">Status: Online</span>
                        </div>
                        <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-2xl bg-black flex items-center justify-center text-white text-xs font-black">
                            AF
                        </div>
                    </div>
                </header>

                <div className="max-w-7xl mx-auto p-4 sm:p-8 lg:p-12">
                    {renderView()}
                </div>
            </main>
        </div>
    );
}

const AdminDashboard = (props: AdminDashboardProps) => (
    <Suspense fallback={<ViewFallback />}>
        <AdminDashboardInner {...props} />
    </Suspense>
);

export default AdminDashboard;
