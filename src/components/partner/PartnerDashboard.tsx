"use client";

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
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
    CheckCircle2,
} from 'lucide-react';

const ViewContainer = ({ children, title }: { children: React.ReactNode; title: string }) => (
    <div>
        <div className="mb-8">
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

const PartnerDashboard = ({ partnerName, partnerId, stats }: PartnerDashboardProps) => {
    const router = useRouter();
    const [currentView, setCurrentView] = useState<ViewType>('home');
    const [isCollapsed, setIsCollapsed] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [editingArtwork, setEditingArtwork] = useState<PartnerArtworkEditData | null>(null);

    const approvalRate = stats.total > 0 ? Math.round((stats.approved / stats.total) * 100) : 0;

    const renderView = () => {
        switch (currentView) {
            case 'home':
                return (
                    <div className="space-y-8">
                        <div className="flex items-center justify-between gap-4">
                            <div>
                                <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 tracking-tight">
                                    안녕하세요, {partnerName} 작가님!
                                </h2>
                                <p className="text-gray-700 mt-1 text-sm sm:text-base">오늘의 작품 등록 및 심사 현황을 확인해보세요.</p>
                            </div>
                            <div className="flex items-center gap-3">
                                <NotificationBell />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                            {[
                                { label: '전체 작품', value: stats.total, icon: HomeIcon, color: 'text-gray-700', bg: 'bg-gray-50' },
                                { label: '승인된 작품', value: stats.approved, icon: Palette, color: 'text-blue-500', bg: 'bg-blue-50' },
                                { label: '심사 대기', value: stats.pending, icon: Clock, color: 'text-orange-500', bg: 'bg-orange-50' },
                                { label: '반려된 작품', value: stats.rejected, icon: XCircle, color: 'text-red-500', bg: 'bg-red-50' },
                            ].map((stat, i) => (
                                <div key={i} className="bg-white p-5 sm:p-6 rounded-2xl border border-gray-100 shadow-sm hover:shadow-md transition-shadow">
                                    <div className={`${stat.bg} ${stat.color} w-11 h-11 rounded-xl flex items-center justify-center mb-4`}>
                                        <stat.icon className="w-5 h-5" />
                                    </div>
                                    <p className="text-xs sm:text-sm font-bold text-gray-700">{stat.label}</p>
                                    <h3 className="text-2xl sm:text-3xl font-black text-gray-900 mt-1">{stat.value}</h3>
                                </div>
                            ))}
                        </div>

                        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 sm:gap-8">
                            <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-100 shadow-sm p-6 sm:p-8">
                                <div className="flex items-center justify-between mb-6">
                                    <h3 className="font-bold text-xl">작품 관리 바로가기</h3>
                                    <button
                                        type="button"
                                        onClick={() => setCurrentView('artworks')}
                                        className="text-sm font-bold text-gray-600 hover:text-black flex items-center gap-1"
                                    >
                                        전체보기 <ChevronRight className="w-4 h-4" />
                                    </button>
                                </div>
                                <div className="flex flex-col items-center justify-center py-10 text-gray-600 text-center space-y-4">
                                    <Palette className="w-12 h-12 opacity-20" />
                                    <p className="text-sm">
                                        {stats.total > 0
                                            ? `현재 총 ${stats.total}점의 작품이 등록되어 있습니다. 작품 관리에서 검색·수정·삭제할 수 있습니다.`
                                            : '아직 등록된 작품이 없습니다. 첫 번째 작품을 등록해 보세요!'}
                                    </p>
                                    <button
                                        type="button"
                                        onClick={() => setCurrentView(stats.total > 0 ? 'artworks' : 'upload')}
                                        className="px-6 py-2.5 bg-black text-white rounded-xl text-xs font-bold hover:bg-gray-800 transition-colors"
                                    >
                                        {stats.total > 0 ? '내 작품 관리하기' : '새 작품 등록하기'}
                                    </button>
                                </div>
                            </div>

                            <div className="bg-black text-white rounded-2xl p-6 sm:p-8 flex flex-col justify-between shadow-xl shadow-gray-200">
                                <div>
                                    <h3 className="font-bold text-xl mb-3">작가 프로필 관리</h3>
                                    <p className="text-sm text-gray-300 leading-relaxed">
                                        작가 소개, 대표 사진, 서명, 전시 이력 및 SNS 채널을 최신 상태로 유지하면 큐레이션 노출과 문의 전환율이 높아집니다.
                                    </p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => setCurrentView('profile')}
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
                            artistId={partnerId}
                            onSuccess={() => {
                                router.refresh();
                                setCurrentView('artworks');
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
                                setCurrentView('artworks');
                            }}
                        />
                    </ViewContainer>
                );
            case 'artwork-edit':
                return (
                    <ViewContainer title="작품 정보 수정">
                        <UploadForm
                            artistId={partnerId}
                            initialData={editingArtwork}
                            onCancel={() => {
                                setEditingArtwork(null);
                                setCurrentView('artworks');
                            }}
                            onSuccess={() => {
                                setEditingArtwork(null);
                                router.refresh();
                                setCurrentView('artworks');
                            }}
                        />
                    </ViewContainer>
                );
            case 'artworks':
                return (
                    <ViewContainer title="작품 관리">
                        <ArtworkListView
                            artistId={partnerId}
                            onNewClick={() => setCurrentView('upload')}
                            onEdit={(art) => {
                                setEditingArtwork(art);
                                setCurrentView('artwork-edit');
                            }}
                        />
                    </ViewContainer>
                );
            case 'sales':
                return (
                    <ViewContainer title="판매/렌탈 현황">
                        <SalesStatusView partnerId={partnerId} />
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
                                    <div className="w-10 h-10 bg-green-50 text-green-600 rounded-xl flex items-center justify-center mb-4">
                                        <CheckCircle2 className="w-5 h-5" />
                                    </div>
                                    <p className="text-sm font-medium text-gray-600">반려 / 보완 필요</p>
                                    <h3 className="text-3xl font-black text-gray-900 mt-1">{stats.rejected}점</h3>
                                    <p className="text-xs text-gray-600 mt-2">작품 관리에서 정보를 수정해 보완할 수 있습니다</p>
                                </div>
                            </div>

                            <div className="bg-white p-8 rounded-2xl border border-gray-100 shadow-sm space-y-5">
                                <h3 className="font-bold text-lg text-gray-900">작품 심사 상태 분포</h3>
                                {[
                                    { label: '노출 중 (승인)', count: stats.approved, color: 'bg-green-500' },
                                    { label: '심사 대기', count: stats.pending, color: 'bg-orange-400' },
                                    { label: '반려됨', count: stats.rejected, color: 'bg-red-400' },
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

                            <SalesStatusView partnerId={partnerId} />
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
                currentView={currentView}
                setView={setCurrentView}
                isCollapsed={isCollapsed}
                setIsCollapsed={setIsCollapsed}
                mobileOpen={mobileOpen}
                setMobileOpen={setMobileOpen}
            />

            {/* 모바일 상단 바 */}
            <header className="lg:hidden sticky top-0 z-30 bg-white/90 backdrop-blur-md border-b border-gray-100 px-4 py-3 flex items-center justify-between">
                <button
                    type="button"
                    onClick={() => setMobileOpen(true)}
                    aria-label="파트너 메뉴 열기"
                    className="p-2 rounded-xl hover:bg-gray-100 text-gray-700"
                >
                    <Menu className="w-5 h-5" />
                </button>
                <span className="text-sm font-black tracking-tight text-black">ARTS FACTORY PARTNER</span>
                <NotificationBell />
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
};

export default PartnerDashboard;
