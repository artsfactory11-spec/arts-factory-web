'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import { useState, useEffect } from 'react';
import { Menu, X, User, Heart, LogOut, ShieldCheck } from 'lucide-react';
import NotificationBell from './NotificationBell';
import { useSession, signOut } from 'next-auth/react';

function UserActions() {
    const { data: session } = useSession();

    if (!session) {
        return (
            <Link
                href="/login"
                className="text-sm font-bold text-gray-700 hover:text-charcoal transition-colors uppercase tracking-widest"
            >
                로그인
            </Link>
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
                onClick={() => signOut({ callbackUrl: '/' })}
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
    { name: '작품', href: '/gallery' },
    { name: '작가', href: '/artists' },
    { name: '매거진', href: '/magazine' },
    { name: '아트물류', href: '/logistics' },
    { name: '파트너', href: '/partner' },
];

export default function Navbar() {
    const pathname = usePathname();
    const { data: session } = useSession();
    const [scrolled, setScrolled] = useState(false);
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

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

    // 대시보드 전용 라우트(/admin, /partner 메인)에서는 전역 Navbar 숨김 (로그인/신청 페이지는 유지)
    const isDashboardRoute =
        (pathname?.startsWith('/admin') && pathname !== '/admin/login') ||
        pathname === '/partner';

    if (isDashboardRoute) {
        return null;
    }

    return (
        <nav
            className={`fixed top-0 left-0 right-0 z-50 transition-all duration-500 ${
                scrolled
                    ? 'py-4 bg-white/80 backdrop-blur-xl border-b border-gray-100 shadow-[0_4px_30px_rgba(0,0,0,0.04)]'
                    : 'py-6 bg-white/50 backdrop-blur-md'
            }`}
        >
            <div className="max-w-7xl mx-auto px-6 lg:px-12 flex justify-between items-center">
                <Link href="/" className="group">
                    <span className="text-2xl font-serif font-bold tracking-tighter text-charcoal transition-colors duration-500">
                        ARTS FACTORY
                    </span>
                    <div className="h-px w-0 group-hover:w-full bg-accent transition-all duration-500 mt-0.5" />
                </Link>

                {/* Desktop Menu */}
                <div className="hidden md:flex items-center gap-8 lg:gap-10">
                    {navItems.map((item) => (
                        <Link
                            key={item.href}
                            href={item.href}
                            className={`text-sm lg:text-[15px] font-bold tracking-tight transition-colors relative ${
                                pathname === item.href ? 'text-charcoal' : 'text-gray-700 hover:text-charcoal'
                            }`}
                        >
                            {item.name}
                            {pathname === item.href && (
                                <motion.div
                                    layoutId="nav-underline"
                                    className="absolute -bottom-2 left-0 right-0 h-[2px] bg-accent"
                                    transition={{ type: "spring", stiffness: 380, damping: 30 }}
                                />
                            )}
                        </Link>
                    ))}
                    <div className="flex items-center gap-5">
                        <UserActions />
                        <Link
                            href="/gallery/wishlist"
                            className="text-gray-600 hover:text-charcoal transition-colors"
                            title="찜한 작품 보기"
                            aria-label="찜한 작품 보기"
                        >
                            <Heart className="w-5 h-5" />
                        </Link>
                        <NotificationBell />
                        <Link
                            href="/inquiry"
                            className="px-7 py-2.5 bg-charcoal text-white text-sm font-bold hover:bg-accent transition-all duration-500 shadow-lg shadow-charcoal/10 rounded-full"
                        >
                            문의하기
                        </Link>
                    </div>
                </div>

                {/* Mobile Quick Actions + Toggle */}
                <div className="flex items-center gap-3 md:hidden">
                    <NotificationBell />
                    <Link
                        href="/gallery/wishlist"
                        className="text-gray-700 hover:text-charcoal p-1.5"
                        aria-label="찜한 작품 보기"
                    >
                        <Heart className="w-5 h-5" />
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

            {/* Mobile Menu */}
            <AnimatePresence>
                {mobileMenuOpen && (
                    <motion.div
                        initial={{ opacity: 0, y: -20 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -20 }}
                        className="absolute top-full left-0 right-0 bg-white border-t border-gray-100 flex flex-col p-6 md:hidden shadow-2xl max-h-[85vh] overflow-y-auto"
                    >
                        {navItems.map((item) => (
                            <Link
                                key={item.href}
                                href={item.href}
                                className={`py-4 text-xl font-serif tracking-tight border-b border-gray-50 ${
                                    pathname === item.href ? 'text-black font-semibold' : 'text-gray-600'
                                }`}
                            >
                                {item.name}
                            </Link>
                        ))}

                        {/* Mobile Auth & Account Section */}
                        <div className="py-5 border-b border-gray-100 flex flex-col gap-3">
                            {session ? (
                                <>
                                    <div className="text-xs font-bold text-gray-500">
                                        {session.user?.name} ({session.user?.email})
                                    </div>
                                    <div className="flex flex-wrap gap-2">
                                        <Link
                                            href="/mypage"
                                            className="flex-1 py-2.5 px-4 bg-gray-100 text-charcoal text-center font-bold text-sm rounded-xl"
                                        >
                                            마이페이지
                                        </Link>
                                        {session.user?.role === 'admin' && (
                                            <Link
                                                href="/admin"
                                                className="flex-1 py-2.5 px-4 bg-black text-white text-center font-bold text-sm rounded-xl"
                                            >
                                                관리자
                                            </Link>
                                        )}
                                        <button
                                            type="button"
                                            onClick={() => signOut({ callbackUrl: '/' })}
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
        </nav>
    );
}
