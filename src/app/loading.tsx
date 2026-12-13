'use client';

import React from 'react';
import { motion } from 'framer-motion';

export default function Loading() {
    return (
        <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 py-20">
            {/* 상단 얇은 프로그레스 바 (네비게이션을 가리지 않음) */}
            <motion.div
                initial={{ scaleX: 0 }}
                animate={{ scaleX: 0.85 }}
                transition={{ duration: 1.8, ease: 'easeOut' }}
                className="fixed top-0 left-0 right-0 h-[3px] bg-accent origin-left z-[60] pointer-events-none"
            />
            <div className="flex flex-col items-center gap-4 text-center">
                <div className="w-9 h-9 rounded-full border-2 border-gray-200 border-t-black animate-spin" />
                <p className="text-sm font-medium text-gray-600">
                    페이지를 불러오는 중입니다...
                </p>
            </div>
        </div>
    );
}
