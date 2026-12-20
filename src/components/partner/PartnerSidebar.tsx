"use client";

import React from 'react';
import Link from 'next/link';
import { signOut } from 'next-auth/react';
import { useCart } from '@/context/CartContext';
import {
    LayoutDashboard,
    Palette,
    PlusCircle,
    CreditCard,
    User,
    BarChart3,
    LogOut,
    ChevronLeft,
    ChevronRight,
    Home,
    X,
    Layers,
    ExternalLink,
    UserCircle,
} from 'lucide-react';

export type ViewType = 'home' | 'artworks' | 'artwork-edit' | 'upload' | 'bulk-upload' | 'sales' | 'profile' | 'analytics';

interface SidebarItemProps {
    icon: React.ComponentType<{ className?: string }>;
    label: string;
    active: boolean;
    onClick: () => void;
    collapsed?: boolean;
}

const SidebarItem = ({ icon: Icon, label, active, onClick, collapsed }: SidebarItemProps) => (
    <button
        type="button"
        onClick={onClick}
        title={collapsed ? label : undefined}
        aria-label={label}
        className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-200 group ${
            active
                ? 'bg-black text-white shadow-lg shadow-gray-200'
                : 'text-gray-700 hover:bg-gray-100 hover:text-black'
        }`}
    >
        <Icon className={`w-5 h-5 flex-shrink-0 ${active ? 'text-white' : 'group-hover:scale-110 transition-transform'}`} />
        {!collapsed && <span className="font-medium text-sm whitespace-nowrap">{label}</span>}
    </button>
);

interface PartnerSidebarProps {
    partnerId: string;
    currentView: ViewType;
    setView: (view: ViewType) => void;
    isCollapsed?: boolean;
    setIsCollapsed?: (collapsed: boolean) => void;
    mobileOpen?: boolean;
    setMobileOpen?: (open: boolean) => void;
}

const PartnerSidebar = ({
    partnerId,
    currentView,
    setView,
    isCollapsed: controlledCollapsed,
    setIsCollapsed: setControlledCollapsed,
    mobileOpen = false,
    setMobileOpen,
}: PartnerSidebarProps) => {
    const { clearCart } = useCart();
    const [internalCollapsed, setInternalCollapsed] = React.useState(false);
    const isCollapsed = controlledCollapsed ?? internalCollapsed;
    const effectiveCollapsed = isCollapsed && !mobileOpen;
    const setIsCollapsed = setControlledCollapsed ?? setInternalCollapsed;

    const menuItems: { id: ViewType; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
        { id: 'home', label: '홈', icon: LayoutDashboard },
        { id: 'artworks', label: '작품 관리', icon: Palette },
        { id: 'upload', label: '새 작품 등록', icon: PlusCircle },
        { id: 'bulk-upload', label: '작품 대량 등록', icon: Layers },
        { id: 'sales', label: '판매/렌탈 정산', icon: CreditCard },
        { id: 'profile', label: '작가 프로필', icon: User },
        { id: 'analytics', label: '활동 통계', icon: BarChart3 },
    ];

    const handleSelectView = (view: ViewType) => {
        setView(view);
        if (setMobileOpen) setMobileOpen(false);
    };

    const handleLogout = () => {
        clearCart();
        signOut({ callbackUrl: '/partner/login' });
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
                } w-64 ${mobileOpen ? 'translate-x-0 visible' : '-translate-x-full invisible lg:translate-x-0 lg:visible'}`}
            >
                {/* Logo Section */}
                <div className="p-6 flex items-center justify-between flex-shrink-0">
                    {!effectiveCollapsed && (
                        <div className="flex flex-col">
                            <span className="text-xl font-black tracking-tighter text-black">ARTS FACTORY</span>
                            <span className="text-xs text-gray-600 font-bold tracking-wider leading-none mt-1">
                                파트너 포털
                            </span>
                        </div>
                    )}
                    <button
                        type="button"
                        onClick={() => setIsCollapsed(!isCollapsed)}
                        aria-label={isCollapsed ? '사이드바 펼치기' : '사이드바 접기'}
                        className="hidden lg:flex p-1.5 hover:bg-gray-100 rounded-lg text-gray-600 transition-colors"
                    >
                        {isCollapsed ? <ChevronRight className="w-5 h-5" /> : <ChevronLeft className="w-5 h-5" />}
                    </button>
                    <button
                        type="button"
                        onClick={() => setMobileOpen?.(false)}
                        aria-label="메뉴 닫기"
                        className="lg:hidden p-1.5 hover:bg-gray-100 rounded-lg text-gray-600"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Navigation section */}
                <nav className="flex-1 overflow-y-auto px-4 py-4 space-y-2">
                    {menuItems.map((item) => (
                        <SidebarItem
                            key={item.id}
                            icon={item.icon}
                            label={item.label}
                            active={currentView === item.id || (item.id === 'artworks' && currentView === 'artwork-edit')}
                            onClick={() => handleSelectView(item.id)}
                            collapsed={effectiveCollapsed}
                        />
                    ))}

                    <div className="pt-4 space-y-1">
                        <div className="h-px bg-gray-100 mx-2 mb-3" />
                        <Link
                            href={`/artists/${partnerId}`}
                            target="_blank"
                            title={effectiveCollapsed ? '내 공개 페이지' : undefined}
                            className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-100 hover:text-black rounded-xl transition-all"
                        >
                            <ExternalLink className="w-4 h-4 flex-shrink-0" />
                            {!effectiveCollapsed && <span className="font-medium text-sm">내 공개 페이지</span>}
                        </Link>
                        <Link
                            href="/mypage"
                            title={effectiveCollapsed ? '내 계정(마이페이지)' : undefined}
                            className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-100 hover:text-black rounded-xl transition-all"
                        >
                            <UserCircle className="w-4 h-4 flex-shrink-0" />
                            {!effectiveCollapsed && <span className="font-medium text-sm">마이페이지</span>}
                        </Link>
                        <Link
                            href="/"
                            title={effectiveCollapsed ? '사이트 홈으로' : undefined}
                            className="w-full flex items-center gap-3 px-4 py-2.5 text-gray-600 hover:bg-gray-100 hover:text-black rounded-xl transition-all"
                        >
                            <Home className="w-4 h-4 flex-shrink-0" />
                            {!effectiveCollapsed && <span className="font-medium text-sm">사이트 홈으로</span>}
                        </Link>
                    </div>
                </nav>

                {/* Footer Section (Logout) */}
                <div className="p-4 border-t border-gray-100 flex-shrink-0">
                    <button
                        type="button"
                        onClick={handleLogout}
                        title={effectiveCollapsed ? '로그아웃' : undefined}
                        className={`w-full flex items-center gap-3 px-4 py-3 text-gray-700 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all duration-200 group ${
                            effectiveCollapsed ? 'lg:justify-center' : ''
                        }`}
                    >
                        <LogOut className="w-5 h-5 group-hover:-translate-x-1 transition-transform" />
                        {!effectiveCollapsed && <span className="font-medium text-sm">로그아웃</span>}
                    </button>
                </div>
            </aside>
        </>
    );
};

export default PartnerSidebar;
