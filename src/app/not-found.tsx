'use client';

import Link from 'next/link';
import { ArrowLeft, Search } from 'lucide-react';
import { motion } from 'framer-motion';

export default function NotFound() {
    return (
        <main className="min-h-screen bg-white flex items-center justify-center px-6 py-20 overflow-hidden">
            <div className="max-w-4xl w-full text-center relative">
                {/* Background Large Text */}
                <motion.div
                    initial={{ opacity: 0, scale: 0.8 }}
                    animate={{ opacity: 1, scale: 1 }}
                    transition={{ duration: 1.2, ease: "easeOut" }}
                    className="absolute inset-0 flex items-center justify-center -z-10"
                >
                    <p aria-hidden="true" className="text-[25vw] font-serif font-black leading-none text-gray-50 select-none">404</p>
                </motion.div>

                <div className="space-y-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                        className="space-y-5"
                    >
                        <div className="flex justify-center">
                            <div className="w-16 h-16 bg-black rounded-3xl flex items-center justify-center text-white rotate-12">
                                <Search className="w-8 h-8" />
                            </div>
                        </div>
                        <h1 className="text-3xl md:text-5xl font-serif font-bold tracking-tighter text-black">
                            요청하신 페이지를 찾을 수 없습니다.
                        </h1>
                        <p className="text-gray-600 text-base sm:text-lg max-w-lg mx-auto leading-relaxed">
                            페이지 주소가 변경되었거나 삭제된 작품 경로일 수 있습니다. <br className="hidden md:block" />
                            아래 메뉴를 통해 원하시는 작품과 서비스를 탐색해 보세요.
                        </p>
                    </motion.div>

                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        transition={{ duration: 0.6, delay: 0.3 }}
                        className="flex flex-col items-center gap-8 pt-4"
                    >
                        <Link
                            href="/"
                            className="inline-flex items-center gap-3 px-9 py-4 bg-black text-white rounded-full text-sm font-bold hover:bg-zinc-800 transition-all active:scale-95 shadow-xl shadow-black/15 group"
                        >
                            <ArrowLeft className="w-4 h-4 transition-transform group-hover:-translate-x-1" />
                            홈으로 돌아가기
                        </Link>

                        <div className="flex flex-wrap justify-center gap-6 sm:gap-10">
                            {[
                                { label: '작품 갤러리', href: '/gallery' },
                                { label: '작가 소개', href: '/artists' },
                                { label: '아트물류', href: '/logistics' },
                                { label: '문의하기', href: '/inquiry' },
                            ].map((item) => (
                                <Link
                                    key={item.href}
                                    href={item.href}
                                    className="text-sm font-bold text-gray-600 hover:text-black transition-colors"
                                >
                                    {item.label}
                                </Link>
                            ))}
                        </div>
                    </motion.div>
                </div>

                <div className="mt-16 text-center">
                    <p className="text-xs font-bold tracking-[0.2em] text-gray-500 uppercase">
                        ARTS FACTORY
                    </p>
                </div>
            </div>
        </main>
    );
}
