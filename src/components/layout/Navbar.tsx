'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect } from 'react';
import { Menu, X, User, Heart, LogOut, ShieldCheck, Palette, Search, ShoppingBag } from 'lucide-react';
import NotificationBell from './NotificationBell';
import { useSession, signOut } from 'next-auth/react';
import { useCart } from '@/context/CartContext';
import { useWishlist } from '@/context/WishlistContext';

function UserActions({ onSignOut }: { onSignOut: () => void }) {
    const { data: session } = useSession();

    if (!session?.user?.id) {
        return (
            <div className="flex items-center gap-3.5">
                <Link
                    href="/orders/track"
                    className="text-xs font-bold text-gray-600 hover:text-charcoal transition-colors tracking-tight"
                >
                    주문조회
                </Link>
                <Link
                    href="/login"
                    className="text-sm font-bold text-gray-700 hover:text-charcoal transition-colors tracking-tight"
                >
                    로그인
                </Link>
            </div>
        );
    }

    return (
        <div className="flex items-center gap-4">
            {session.user?.role === 'admin' && (
                <Link
                    href="/admin"
                    className="text-gray-600 hover:text-accent transition-colors"
                    title="관리자 대시보드"
                    aria-label="관리자 대시보드"
                >
                    <ShieldCheck className="w-5 h-5" />
                </Link>
            )}
            {session.user?.role === 'partner' && session.user?.status === 'approved' && (
                <Link
                    href="/partner"
                    className="text-gray-600 hover:text-accent transition-colors"
                    title="파트너 대시보드"
                    aria-label="파트너 대시보드"
                >
                    <Palette className="w-5 h-5" />
                </Link>
            )}
            <Link
                href="/mypage"
                className="text-gray-600 hover:text-charcoal transition-colors"
                title="마이 페이지"
                aria-label="마이 페이지"
            >
                <User className="w-5 h-5" />
            </Link>
            <button
                type="button"
                onClick={onSignOut}
                className="text-gray-600 hover:text-red-600 transition-colors"
                title="로그아웃"
                aria-label="로그아웃"
            >
                <LogOut className="w-5 h-5" />
            </button>
        </div>
    );
}

const navItems = [
    { name: '작품', href: '/gallery', matchPrefixes: ['/gallery', '/artwork'] },
    { name: '작가', href: '/artists', matchPrefixes: ['/artists'] },
    { name: '매거진·소식', href: '/magazine', matchPrefixes: ['/magazine'] },
    { name: '아트물류', href: '/logistics', matchPrefixes: ['/logistics'] },
    { name: '파트너', href: '/partner', matchPrefixes: ['/partner'] },
];

function isItemActive(pathname: string | null, prefixes: string[]) {
    if (!pathname) return false;
    return prefixes.some((p) => pathname === p || pathname.startsWith(`${p}/`));
}

export default function Navbar() {
    const pathname = usePathname();
    const { data: session } = useSession();
    const isAuthenticated = Boolean(session?.user?.id);
    const { items: cartItems, clearCart } = useCart();
    const cartCount = cartItems.length;
    const { count: wishlistBadgeCount } = useWishlist();
    const [scrolled, setScrolled] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    const handleSignOut = () => {
        clearCart();
        signOut({ callbackUrl: '/' });
    };

    useEffect(() => {
        if (!mobileMenuOpen) return;
        const prevOverflow = document.body.style.overflow;
        document.body.style.overflow = 'hidden';
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape') setMobileMenuOpen(false);
        };
        window.addEventListener('keydown', onKeyDown);
        return () => {
            document.body.style.overflow = prevOverflow;
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [mobileMenuOpen]);

    useEffect(() => {
        const handleScroll = () => {
            setScrolled(window.scrollY > 50);
        };
        window.addEventListener('scroll', handleScroll);
        return () => window.removeEventListener('scroll', handleScroll);
    }, []);

    useEffect(() => {
        const timer = setTimeout(() => {
            setMobileMenuOpen(false);
        }, 0);
        return () => clearTimeout(timer);
    }, [pathname]);

    // 대시보드 전용 라우트(/admin, 승인된 파트너의 /partner)에서는 전역 Navbar 숨김
    const isPartnerDashboard =
        pathname === '/partner' &&
        (session?.user?.role === 'admin' ||
            (session?.user?.role === 'partner' && session?.user?.status === 'approved'));
    const isDashboardRoute =
        (pathname?.startsWith('/admin') && pathname !== '/admin/login') ||
        isPartnerDashboard;

    if (isDashboardRoute) {
        return null;
    }

    return (
        <>
        <nav
            aria-label="주 메뉴"
            className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
                scrolled
                    ? 'py-4 bg-white/85 backdrop-blur-xl border-b border-gray-100 shadow-[0_4px_30px_rgba(0,0,0,0.04)]'
                    : 'py-6 bg-white/60 backdrop-blur-md'
            }`}
        >
            <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-12 flex justify-between items-center">
                <Link href="/" className="group shrink-0">
                    <span className="text-lg sm:text-2xl font-serif font-bold tracking-tighter text-charcoal transition-colors duration-500 whitespace-nowrap">
                        ARTS FACTORY
                    </span>
                    <div className="h-px w-0 group-hover:w-full bg-accent transition-all duration-500 mt-0.5" />
                </Link>

                {/* Desktop Menu (lg 이상에서만 가로 전개 — 768~1023px 태블릿 과밀 방지) */}
                <div className="hidden lg:flex items-center gap-7 xl:gap-9">
                    {navItems.map((item) => {
                        const active = isItemActive(pathname, item.matchPrefixes);
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                aria-current={active ? 'page' : undefined}
                                className={`text-sm lg:text-[15px] font-bold tracking-tight transition-colors relative ${
                                    active ? 'text-charcoal' : 'text-gray-700 hover:text-charcoal'
                                }`}
                            >
                                {item.name}
                                {active && (
                                    <motion.div
                                        layoutId="nav-underline"
                                        className="absolute -bottom-2 left-0 right-0 h-[2px] bg-accent"
                                        transition={{ type: "spring", stiffness: 380, damping: 30 }}
                                    />
                                )}
                            </Link>
                        );
                    })}
                    <div className="flex items-center gap-4">
                        <Link
                            href="/gallery?focus=search"
                            className="text-gray-600 hover:text-charcoal transition-colors"
                            title="작품 검색"
                            aria-label="작품 검색"
                        >
                            <Search className="w-5 h-5" />
                        </Link>
                        <UserActions onSignOut={handleSignOut} />
                        <Link
                            href="/cart"
                            className="relative text-gray-600 hover:text-charcoal transition-colors"
                            title="장바구니"
                            aria-label="장바구니"
                        >
                            <ShoppingBag className="w-5 h-5" />
                            {cartCount > 0 && (
                                <span className="absolute -top-1.5 -right-2 min-w-[17px] h-[17px] px-1 rounded-full bg-accent text-charcoal text-[10px] font-black flex items-center justify-center">
                                    {cartCount > 9 ? '9+' : cartCount}
                                </span>
                            )}
                        </Link>
                        <Link
                            href="/gallery/wishlist"
                            className="relative text-gray-600 hover:text-charcoal transition-colors"
                            title="찜한 작품 보기"
                            aria-label="찜한 작품 보기"
                        >
                            <Heart className="w-5 h-5" />
                            {wishlistBadgeCount > 0 && (
                                <span className="absolute -top-1.5 -right-2 min-w-[17px] h-[17px] px-1 rounded-full bg-charcoal text-white text-[10px] font-black flex items-center justify-center">
                                    {wishlistBadgeCount > 9 ? '9+' : wishlistBadgeCount}
                                </span>
                            )}
                        </Link>
                        <NotificationBell />
                        <Link
                            href="/inquiry"
                            className="px-6 py-2.5 bg-charcoal text-white text-sm font-bold hover:bg-accent hover:text-charcoal transition-all duration-500 shadow-lg shadow-charcoal/10 rounded-full"
                        >
                            문의하기
                        </Link>
                    </div>
                </div>

                {/* Mobile & Tablet Quick Actions + Toggle */}
                <div className="flex items-center gap-1 sm:gap-2 lg:hidden">
                    <Link
                        href="/gallery?focus=search"
                        className="text-gray-700 hover:text-charcoal p-1.5"
                        aria-label="작품 검색"
                    >
                        <Search className="w-5 h-5" />
                    </Link>
                    <NotificationBell />
                    <Link
                        href="/cart"
                        className="relative text-gray-700 hover:text-charcoal p-1.5"
                        aria-label="장바구니"
                    >
                        <ShoppingBag className="w-5 h-5" />
                        {cartCount > 0 && (
                            <span className="absolute top-0 right-0 min-w-[16px] h-[16px] px-1 rounded-full bg-accent text-charcoal text-[10px] font-black flex items-center justify-center">
                                {cartCount > 9 ? '9+' : cartCount}
                            </span>
                        )}
                    </Link>
                    <Link
                        href="/gallery/wishlist"
                        className="relative text-gray-700 hover:text-charcoal p-1.5"
                        aria-label="찜한 작품 보기"
                    >
                        <Heart className="w-5 h-5" />
                        {wishlistBadgeCount > 0 && (
                            <span className="absolute top-0 right-0 min-w-[16px] h-[16px] px-1 rounded-full bg-charcoal text-white text-[10px] font-black flex items-center justify-center">
                                {wishlistBadgeCount > 9 ? '9+' : wishlistBadgeCount}
                            </span>
                        )}
                    </Link>
                    <button
                        type="button"
                        className="text-black p-2"
                        onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
                        aria-label={mobileMenuOpen ? '메뉴 닫기' : '메뉴 열기'}
                        aria-expanded={mobileMenuOpen}
                    >
                        {mobileMenuOpen ? <X size={24} /> : <Menu size={24} />}
                    </button>
                </div>
            </div>
        </nav>

        {/* Mobile/Tablet Menu — backdrop-blur가 적용된 <nav> 바깥에 렌더링해 fixed 백드롭 높이 0px 붕괴 방지 */}
        <AnimatePresence>
            {mobileMenuOpen && (
                <motion.div
                    key="mobile-nav-backdrop"
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    onClick={() => setMobileMenuOpen(false)}
                    aria-hidden="true"
                    className={`fixed inset-x-0 bottom-0 ${
                        scrolled ? 'top-[73px]' : 'top-[88px]'
                    } bg-black/45 backdrop-blur-[1px] lg:hidden z-40 transition-[top] duration-500`}
                />
            )}
            {mobileMenuOpen && (
                <motion.div
                    key="mobile-nav-drawer"
                    initial={{ opacity: 0, y: -16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                    className={`fixed z-50 ${
                        scrolled ? 'top-[73px] max-h-[calc(100dvh-73px)]' : 'top-[88px] max-h-[calc(100dvh-88px)]'
                    } left-0 right-0 bg-white border-t border-gray-100 flex flex-col p-6 lg:hidden shadow-2xl overflow-y-auto overscroll-contain transition-[top] duration-500`}
                >
                        {navItems.map((item) => {
                            const active = isItemActive(pathname, item.matchPrefixes);
                            return (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    aria-current={active ? 'page' : undefined}
                                    className={`py-4 text-xl font-serif tracking-tight border-b border-gray-50 ${
                                        active ? 'text-black font-semibold' : 'text-gray-600'
                                    }`}
                                >
                                    {item.name}
                                </Link>
                            );
                        })}
                        <Link
                            href="/about"
                            className={`py-4 text-lg font-serif tracking-tight border-b border-gray-50 ${
                                pathname === '/about' ? 'text-black font-semibold' : 'text-gray-600'
                            }`}
                        >
                            아트팩토리 소개
                        </Link>
                        <div className="py-3 border-b border-gray-50 flex gap-2">
                            <Link
                                href="/orders/track"
                                className="flex-1 py-2 px-3 bg-gray-50 text-gray-700 text-center text-xs font-bold rounded-xl"
                            >
                                비회원 주문 조회
                            </Link>
                            <Link
                                href="/logistics/track"
                                className="flex-1 py-2 px-3 bg-gray-50 text-gray-700 text-center text-xs font-bold rounded-xl"
                            >
                                물류 견적 조회
                            </Link>
                        </div>

                        {/* Mobile Auth & Account Section */}
                        <div className="py-5 border-b border-gray-100 flex flex-col gap-3">
                            {isAuthenticated ? (
                                <>
                                    <div className="text-xs font-bold text-gray-500">
                                        {session?.user?.name} ({session?.user?.email})
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Link
                                            href="/mypage"
                                            className="flex-1 py-2.5 px-4 bg-gray-100 text-charcoal text-center font-bold text-sm rounded-xl"
                                        >
                                            마이페이지
                                        </Link>
                                        {session?.user?.role === 'partner' && session?.user?.status === 'approved' && (
                                            <Link
                                                href="/partner"
                                                className="flex-1 py-2.5 px-4 bg-accent text-charcoal text-center font-bold text-sm rounded-xl"
                                            >
                                                파트너 대시보드
                                            </Link>
                                        )}
                                        {session?.user?.role === 'admin' && (
                                            <Link
                                                href="/admin"
                                                className="flex-1 py-2.5 px-4 bg-black text-white text-center font-bold text-sm rounded-xl"
                                            >
                                                관리자
                                            </Link>
                                        )}
                                        <button
                                            type="button"
                                            onClick={handleSignOut}
                                            className="py-2.5 px-4 bg-red-50 text-red-600 font-bold text-sm rounded-xl flex items-center justify-center gap-1.5"
                                        >
                                            <LogOut className="w-4 h-4" />
                                            로그아웃
                                        </button>
                                    </div>
                                </>
                            ) : (
                                <div className="flex gap-3">
                                    <Link
                                        href="/login"
                                        className="flex-1 py-3 bg-gray-100 text-charcoal text-center font-bold text-sm rounded-xl"
                                    >
                                        로그인
                                    </Link>
                                    <Link
                                        href="/signup"
                                        className="flex-1 py-3 border border-gray-200 text-charcoal text-center font-bold text-sm rounded-xl"
                                    >
                                        회원가입
                                    </Link>
                                </div>
                            )}
                        </div>

                        <div className="pt-5">
                            <Link
                                href="/inquiry"
                                className="w-full py-3.5 bg-charcoal text-white text-center font-bold text-sm rounded-full block"
                            >
                                문의하기
                            </Link>
                        </div>
                        </motion.div>
                )}
            </AnimatePresence>
        </>
    );
}
