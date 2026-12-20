'use client';

import { Calendar, Bell, ChevronLeft } from 'lucide-react';
import Image from 'next/image';
import { IBaseNotice } from '@/models/Notice';

interface NoticeDetailViewProps {
    notice: IBaseNotice;
    onBack: () => void;
}

export default function NoticeDetailView({ notice, onBack }: NoticeDetailViewProps) {
    return (
        <div className="max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-4 duration-700">
            <button
                type="button"
                onClick={onBack}
                className="inline-flex items-center gap-2 text-gray-600 hover:text-black transition-colors mb-12 group"
            >
                <ChevronLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
                <span className="text-xs sm:text-sm font-bold">목록으로 돌아가기</span>
            </button>

            <article className="space-y-12">
                <header className="space-y-6">
                    <div className="flex items-center gap-4">
                        <span className="px-3 py-1 bg-gray-900 text-white text-xs font-bold rounded-full">
                            공지사항
                        </span>
                        <div className="flex items-center gap-2 text-xs sm:text-sm text-gray-600 font-bold">
                            <Calendar className="w-3 h-3" />
                            {notice.createdAt ? new Date(notice.createdAt).toLocaleDateString('ko-KR') : '-'}
                        </div>
                    </div>

                    <h2 className="text-3xl sm:text-4xl md:text-6xl font-serif italic text-black leading-tight tracking-tight">
                        {notice.title}
                    </h2>
                </header>

                {/* Image Gallery */}
                {notice.images && notice.images.length > 0 && (
                    <div className="space-y-8">
                        {notice.images.map((img, idx) => (
                            <div key={idx} className="relative aspect-[16/9] w-full rounded-2xl sm:rounded-3xl overflow-hidden bg-gray-50 shadow-sm border border-gray-100">
                                <Image
                                    src={img.url}
                                    alt={`${notice.title} 첨부 이미지 ${idx + 1}`}
                                    fill
                                    sizes="(max-width: 1024px) 100vw, 896px"
                                    className="object-cover"
                                />
                            </div>
                        ))}
                    </div>
                )}

                <div className="max-w-none space-y-6">
                    <p className="text-lg sm:text-xl text-gray-700 leading-loose whitespace-pre-wrap font-normal">
                        {notice.content}
                    </p>
                </div>
            </article>

            {/* Footer Section */}
            <div className="mt-32 pt-16 border-t border-gray-100 text-center">
                <div className="w-16 h-16 bg-gray-50 rounded-full flex items-center justify-center mx-auto mb-8 text-gray-400">
                    <Bell className="w-8 h-8" />
                </div>
                <p className="text-sm text-gray-600 font-serif italic">Arts Factory: Where Art Meets Life</p>
            </div>
        </div>
    );
}
