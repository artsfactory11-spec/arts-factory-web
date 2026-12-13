'use client';

import { useEffect } from 'react';
import { RefreshCcw, Home, AlertTriangle, Phone } from 'lucide-react';
import Link from 'next/link';
import { motion } from 'framer-motion';

export default function Error({
    error,
    reset,
}: {
    error: Error & { digest?: string };
    reset: () => void;
}) {
    useEffect(() => {
        console.error(error);
    }, [error]);

    return (
        <main className="min-h-screen bg-white flex items-center justify-center px-6 py-20 overflow-hidden">
            <div className="max-w-xl w-full text-center relative">
                <div className="space-y-10">
                    <motion.div
                        initial={{ opacity: 0, y: 20 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.6 }}
                        className="space-y-6"
                    >
                        <div className="flex justify-center">
                            <div className="w-16 h-16 bg-red-500 rounded-3xl flex items-center justify-center text-white shadow-xl shadow-red-200">
                                <AlertTriangle className="w-8 h-8" />
                            </div>
                        </div>
                        <div className="space-y-3">
                            <span className="text-xs font-black tracking-[0.2em] text-red-500">일시적인 오류</span>
                            <h1 className="text-3xl md:text-5xl font-serif font-bold tracking-tighter text-black leading-tight">
                                화면을 불러오는 중 <br /> 문제가 발생했습니다.
                            </h1>
                            <p className="text-gray-600 text-base max-w-md mx-auto leading-relaxed">
                                잠시 후 다시 시도해 주세요. 문제가 계속되면 고객센터로 연락해 주시면 빠르게 도와드리겠습니다.
                            </p>
                        </div>
                    </motion.div>

                    <div className="flex flex-col sm:flex-row gap-3 justify-center pt-4">
                        <button
                            type="button"
                            onClick={() => reset()}
                            className="inline-flex items-center justify-center gap-3 px-8 py-4 bg-black text-white rounded-full text-sm font-bold hover:bg-zinc-800 transition-all active:scale-95 shadow-lg group"
                        >
                            <RefreshCcw className="w-4 h-4 transition-transform group-hover:rotate-180 duration-500" />
                            다시 시도하기
                        </button>
                        <Link
                            href="/"
                            className="inline-flex items-center justify-center gap-3 px-8 py-4 bg-gray-100 text-black rounded-full text-sm font-bold hover:bg-gray-200 transition-all active:scale-95"
                        >
                            <Home className="w-4 h-4" />
                            홈으로 이동
                        </Link>
                    </div>

                    <div className="pt-6 border-t border-gray-100 flex flex-wrap items-center justify-center gap-5 text-xs font-bold text-gray-600">
                        <a href="tel:062-224-0801" className="inline-flex items-center gap-1.5 hover:text-black transition-colors">
                            <Phone className="w-3.5 h-3.5 text-accent" />
                            고객센터 062-224-0801
                        </a>
                        <Link href="/inquiry" className="underline underline-offset-4 hover:text-black transition-colors">
                            1:1 문의하기
                        </Link>
                    </div>
                </div>
            </div>
        </main>
    );
}
