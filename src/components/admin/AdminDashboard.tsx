"use client";

import React, { useState } from 'react';
import dynamic from 'next/dynamic';
import { useRouter } from 'next/navigation';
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

interface AdminDashboardProps {
    initialArtworks: IAdminArtwork[];
    initialUsers: IArtist[];
    stats: AdminStatsData;
}

const AdminDashboard = ({ initialArtworks, initialUsers, stats }: AdminDashboardProps) => {
    const router = useRouter();
    const [currentView, setCurrentView] = useState<AdminViewType>('home');
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [editingMagazine, setEditingMagazine] = useState<IMagazine | undefined>(undefined);
    const [editingArtwork, setEditingArtwork] = useState<IAdminArtwork | undefined>(undefined);
    const [editingArtist, setEditingArtist] = useState<IArtist | undefined>(undefined);
    const [editingNotice, setEditingNotice] = useState<Partial<IBaseNotice> | undefined>(undefined);

    const refreshAndGo = (view: AdminViewType) => {
        router.refresh();
        setCurrentView(view);
    };

    const renderView = () => {
        switch (currentView) {
            case 'home':
                return <StatsView stats={stats} setView={setCurrentView} />;
            case 'artworks':
                return (
                    <AdminArtworkListView
                        initialArtworks={initialArtworks}
                        onEdit={(art) => {
                            setEditingArtwork(art);
                            setCurrentView('artwork-edit');
                        }}
                    />
                );
            case 'artwork-edit':
                return (
                    <AdminUploadView
                        users={initialUsers}
                        initialData={editingArtwork}
                        onBack={() => setCurrentView('artworks')}
                        onSuccess={() => refreshAndGo('artworks')}
                    />
                );
            case 'upload':
                return (
                    <AdminUploadView
                        users={initialUsers}
                        onSuccess={() => refreshAndGo('artworks')}
                    />
                );
            case 'bulk-upload':
                return <BulkUploadView users={initialUsers} />;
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
                return <AdminArtistRegisterView onSuccess={() => refreshAndGo('artists')} />;
            case 'artist-edit':
                return (
                    <AdminArtistRegisterView
                        initialData={editingArtist}
                        isEdit={true}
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
                        initialData={editingMagazine}
                        onBack={() => setCurrentView('magazine')}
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
                        initialData={editingNotice}
                        onBack={() => setCurrentView('notices')}
                        onSuccess={() => refreshAndGo('notices')}
                    />
                );
            default:
                return <StatsView stats={stats} setView={setCurrentView} />;
        }
    };

    return (
        <div className="flex min-h-screen bg-[#fafafa]">
            <AdminSidebar
                currentView={currentView}
                setView={setCurrentView}
                isCollapsed={isCollapsed}
                setIsCollapsed={setIsCollapsed}
                mobileOpen={mobileOpen}
                setMobileOpen={setMobileOpen}
                pendingCounts={{
                    artworks: stats.pendingArtworks || 0,
                    artists: stats.pendingArtists || 0,
                    logistics: stats.pendingLogistics || 0,
                }}
            />

            <main className={`flex-1 ml-0 ${isCollapsed ? 'lg:ml-20' : 'lg:ml-64'} min-h-screen bg-[#fcfcfc] overflow-y-auto transition-all duration-300 relative`}>
                {/* 상단 통합 헤더 */}
                <header className="sticky top-0 z-30 bg-white/80 backdrop-blur-md border-b border-gray-100 px-4 sm:px-8 py-4 sm:py-5 flex items-center justify-between">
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
                        <h1 className="text-base sm:text-lg font-black tracking-tighter text-black uppercase">
                            {currentView === 'home' && 'Management Dashboard'}
                            {currentView === 'artworks' && 'Artwork Management'}
                            {currentView === 'upload' && 'Register Artwork'}
                            {currentView === 'bulk-upload' && 'Bulk Upload'}
                            {currentView === 'magazine' && 'Magazine Editor'}
                            {currentView === 'artists' && 'Partner Artists'}
                            {currentView === 'settings' && 'Platform Settings'}
                            {currentView === 'inquiries' && 'B2B Inquiries'}
                            {currentView === 'logistics' && 'Art Logistics Management'}
                            {currentView === 'orders' && 'Order Management'}
                            {currentView === 'subscriptions' && 'Subscription Management'}
                            {currentView === 'notices' && 'Notice Management'}
                            {(currentView === 'artwork-edit' || currentView === 'magazine-edit' || currentView === 'artist-register' || currentView === 'artist-edit' || currentView === 'notice-edit') && 'Edit Content'}
                        </h1>
                    </div>

                    <div className="flex items-center gap-4 sm:gap-6">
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
};

export default AdminDashboard;
