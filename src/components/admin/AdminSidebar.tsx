"use client";

import React from 'react';
import { signOut } from 'next-auth/react';
import {
    LayoutDashboard,
    Palette,
    Users,
    UserCheck,
    Settings,
    LogOut,
    ChevronLeft,
    ChevronRight,
    Home,
    PlusCircle,
    UploadCloud,
    ShoppingBag,
    Repeat,
    UserPlus,
    Newspaper,
    MessageSquare,
    Bell,
    Truck,
    X,
} from 'lucide-react';
import Link from 'next/link';

export type AdminViewType =
    | 'home'
    | 'artworks'
    | 'artwork-edit'
    | 'upload'
    | 'bulk-upload'
    | 'artists'
    | 'members'
    | 'artist-register'
    | 'artist-edit'
    | 'settings'
    | 'magazine'
    | 'magazine-edit'
    | 'inquiries'
    | 'logistics'
    | 'orders'
    | 'subscriptions'
    | 'notices'
    | 'notice-edit';

interface SidebarItemProps {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    active: boolean;
    onClick: () => void;
    collapsed?: boolean;
    badgeCount?: number;
}

const SidebarItem = ({ icon: Icon, label, active, onClick, collapsed, badgeCount }: SidebarItemProps) => (
    <button
        type="button"
        onClick={onClick}
        title={collapsed ? label : undefined}
        aria-label={label}
        className={`relative w-full flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 group ${
            active
                ? 'bg-black text-white shadow-lg shadow-gray-200'
                : 'text-gray-700 hover:bg-gray-100 hover:text-black'
        }`}
    >
        <div className="flex items-center gap-3 min-w-0">
            <Icon className={`w-5 h-5 flex-shrink-0 ${active ? 'text-white' : 'group-hover:scale-110 transition-transform'}`} />
            {!collapsed && <span className="font-medium text-sm whitespace-nowrap truncate">{label}</span>}
        </div>
        {!collapsed && badgeCount !== undefined && badgeCount > 0 && (
            <span
                className={`flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full text-xs font-black ${
                    active ? 'bg-white text-black' : 'bg-red-500 text-white animate-pulse'
                }`}
            >
                {badgeCount > 99 ? '99+' : badgeCount}
            </span>
        )}
        {collapsed && badgeCount !== undefined && badgeCount > 0 && (
            <div className="absolute top-2 right-2 w-2 h-2 bg-red-500 rounded-full border border-white" />
        )}
    </button>
);

interface AdminSidebarProps {
    currentView: AdminViewType;
    setView: (view: AdminViewType) => void;
    isCollapsed: boolean;
    setIsCollapsed: (collapsed: boolean) => void;
    mobileOpen?: boolean;
    setMobileOpen?: (open: boolean) => void;
    pendingCounts: {
        artworks: number;
        artists: number;
        logistics: number;
        inquiries?: number;
        orders?: number;
        subscriptions?: number;
    };
}

interface MenuItem {
    id: AdminViewType;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    badge?: number;
}

const AdminSidebar = ({
    currentView,
    setView,
    isCollapsed,
    setIsCollapsed,
    mobileOpen = false,
    setMobileOpen,
    pendingCounts,
}: AdminSidebarProps) => {
    const effectiveCollapsed = isCollapsed && !mobileOpen;

    const menuItems: MenuItem[] = [
        { id: 'home', label: '관리자 홈', icon: Home },
        { id: 'inquiries', label: 'B2B 문의 내역', icon: MessageSquare, badge: pendingCounts.inquiries },
        { id: 'logistics', label: '아트물류 관리', icon: Truck, badge: pendingCounts.logistics },
        { id: 'orders', label: '주문 관리 (입금)', icon: ShoppingBag, badge: pendingCounts.orders },
        { id: 'subscriptions', label: '구독(렌탈) 관리', icon: Repeat, badge: pendingCounts.subscriptions },
        { id: 'artworks', label: '작품 승인 관리', icon: Palette, badge: pendingCounts.artworks },
        { id: 'upload', label: '작품 대리 등록', icon: PlusCircle },
        { id: 'bulk-upload', label: '작품 대량 업로드', icon: UploadCloud },
        { id: 'magazine', label: '매거진 관리', icon: Newspaper },
        { id: 'notices', label: '공지사항 관리', icon: Bell },
        { id: 'artists', label: '작가(파트너) 관리', icon: Users, badge: pendingCounts.artists },
        { id: 'members', label: '회원 관리', icon: UserCheck },
        { id: 'artist-register', label: '작가 신규 등록', icon: UserPlus },
        { id: 'settings', label: '플랫폼 설정', icon: Settings },
    ];

    const handleSelectView = (view: AdminViewType) => {
        setView(view);
        if (setMobileOpen) setMobileOpen(false);
    };

    const handleSignOut = () => {
        signOut({ callbackUrl: '/admin/login' });
    };

    return (
        <>
            {mobileOpen && (
                <div
                    className="fixed inset-0 bg-black/40 z-40 lg:hidden"
                    onClick={() => setMobileOpen?.(false)}
                    aria-hidden="true"
                />
            )}
            <aside
                className={`fixed left-0 top-0 h-screen bg-white border-r border-gray-100 transition-all duration-300 z-50 flex flex-col ${
                    isCollapsed ? 'lg:w-20' : 'lg:w-64'
                } w-64 ${mobileOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'}`}
            >
                {/* Logo Section */}
                <div className="p-6 pb-6 flex items-center justify-between flex-shrink-0">
                    {!effectiveCollapsed && (
                        <div className="flex flex-col">
                            <span className="text-2xl font-serif font-light tracking-tighter text-black italic leading-none">
                                Arts Factory
                            </span>
                            <div className="flex items-center gap-2 mt-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-red-500 animate-pulse" />
                                <span className="text-xs text-gray-600 font-black uppercase tracking-[0.2em]">
                                    Management
                                </span>
                            </div>
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsCollapsed(!isCollapsed)}
                        aria-label={isCollapsed ? '사이드바 펼치기' : '사이드바 접기'}
                        className={`hidden lg:flex p-2 hover:bg-black hover:text-white rounded-xl text-gray-500 transition-all duration-300 ${
                            isCollapsed ? 'mx-auto' : ''
                        }`}
                    >
                        {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
                    </button>
                    <button
                        type="button"
                        onClick={() => setMobileOpen?.(false)}
                        aria-label="메뉴 닫기"
                        className="lg:hidden p-2 hover:bg-gray-100 rounded-xl text-gray-600"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Navigation section with scroll support */}
                <nav className="flex-1 overflow-y-auto px-4 space-y-1.5 pb-4">
                    {!effectiveCollapsed && (
                        <p className="px-4 mb-3 text-xs font-black text-gray-500 uppercase tracking-[0.25em]">
                            Main Menu
                        </p>
                    )}

                    {menuItems.map((item) => {
                        const parentMatch =
                            currentView === item.id ||
                            (item.id === 'artworks' && currentView === 'artwork-edit') ||
                            (item.id === 'artists' && currentView === 'artist-edit') ||
                            (item.id === 'magazine' && currentView === 'magazine-edit') ||
                            (item.id === 'notices' && currentView === 'notice-edit');
                        return (
                            <SidebarItem
                                key={item.id}
                                icon={item.icon}
                                label={item.label}
                                active={parentMatch}
                                onClick={() => handleSelectView(item.id)}
                                collapsed={effectiveCollapsed}
                                badgeCount={item.badge}
                            />
                        );
                    })}

                    <div className="pt-6 pb-2">
                        <div className="h-px bg-gray-100 mx-4 mb-4" />
                        <Link href="/" className="group block" title={effectiveCollapsed ? 'Public Site' : undefined}>
                            <div
                                className={`flex items-center gap-3 px-4 py-3 rounded-xl transition-all hover:bg-gray-100 ${
                                    effectiveCollapsed ? 'lg:justify-center' : ''
                                }`}
                            >
                                <LayoutDashboard className="w-5 h-5 text-gray-600 group-hover:text-black transition-colors" />
                                {!effectiveCollapsed && (
                                    <span className="text-sm font-bold text-gray-600 group-hover:text-black">
                                        공개 사이트
                                    </span>
                                )}
                            </div>
                        </Link>
                    </div>
                </nav>

                {/* Footer Section */}
                <div className="p-4 border-t border-gray-100 flex-shrink-0">
                    <button
                        type="button"
                        onClick={handleSignOut}
                        title={effectiveCollapsed ? '로그아웃' : undefined}
                        className={`w-full flex items-center gap-3 px-5 py-3.5 bg-gray-50 text-gray-700 hover:bg-red-500 hover:text-white rounded-2xl transition-all duration-300 group ${
                            effectiveCollapsed ? 'lg:justify-center lg:px-0' : ''
                        }`}
                    >
                        <LogOut className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                        {!effectiveCollapsed && <span className="font-black text-xs uppercase tracking-widest">로그아웃</span>}
                    </button>
                </div>
            </aside>
        </>
    );
};

export default AdminSidebar;
