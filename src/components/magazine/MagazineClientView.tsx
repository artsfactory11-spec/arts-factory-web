'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Clock, Eye, ChevronRight } from 'lucide-react';
import { getNoticeById } from '@/app/actions/notice';
import NoticeListView from '@/components/notice/NoticeListView';
import NoticeDetailView from '@/components/notice/NoticeDetailView';
import type { IBaseNotice } from '@/models/Notice';

export interface SerializedMagazine {
    _id: string;
    title: string;
    content: string;
    category: string;
    thumbnail_url: string;
    view_count?: number;
    createdAt: string;
}

interface MagazineClientViewProps {
    initialMagazines: SerializedMagazine[];
    initialNotices: IBaseNotice[];
    initialSelectedNotice: IBaseNotice | null;
    initialTab: 'magazine' | 'notice';
}

function MagazineList({ magazines }: { magazines: SerializedMagazine[] }) {
    if (!magazines.length) {
        return (
            <div className="py-32 text-center text-gray-500">
                <p className="text-xl font-light font-serif italic">발행된 소식이 없습니다.</p>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-20">
            {magazines.map((mag) => (
                <Link key={mag._id} href={`/magazine/${mag._id}`} className="group block">
                    <div className="aspect-[21/10] overflow-hidden rounded-[40px] mb-8 bg-gray-50 border border-gray-100 shadow-sm transition-all duration-700 group-hover:shadow-2xl group-hover:shadow-black/10 group-hover:-translate-y-2">
                        <div className="relative w-full h-full">
                            <Image
                                src={mag.thumbnail_url}
                                alt={mag.title}
                                fill
                                sizes="(max-width: 768px) 100vw, 50vw"
                                className="object-cover transition-transform duration-1000 group-hover:scale-110"
                            />
                        </div>
                    </div>
                    <div className="px-4 space-y-4">
                        <div className="flex items-center gap-4">
                            <span className="px-4 py-1.5 bg-black text-white text-xs font-black rounded-full uppercase tracking-tighter shadow-xl shadow-black/10">
                                {mag.category}
                            </span>
                            <div className="flex items-center gap-4 text-gray-600 text-xs font-bold uppercase tracking-widest">
                                <span className="flex items-center gap-1.5">
                                    <Clock className="w-3.5 h-3.5" /> {new Date(mag.createdAt).toLocaleDateString('ko-KR')}
                                </span>
                                <span className="flex items-center gap-1.5">
                                    <Eye className="w-3.5 h-3.5" /> {mag.view_count || 0}
                                </span>
                            </div>
                        </div>
                        <h3 className="text-3xl font-bold tracking-tighter text-black group-hover:text-gray-600 transition-colors leading-tight">
                            {mag.title}
                        </h3>
                        <p className="text-gray-600 font-light line-clamp-2 text-lg leading-relaxed">
                            {(mag.content || '').replace(/<[^>]*>/g, '').substring(0, 160)}...
                        </p>
                        <div className="flex items-center gap-2 text-black font-black text-xs uppercase tracking-[0.2em] pt-2 group-hover:translate-x-2 transition-transform">
                            기사 읽기 <ChevronRight className="w-4 h-4" />
                        </div>
                    </div>
                </Link>
            ))}
        </div>
    );
}

export default function MagazineClientView({
    initialMagazines,
    initialNotices,
    initialSelectedNotice,
    initialTab,
}: MagazineClientViewProps) {
    const router = useRouter();
    const [tab, setTab] = useState<'magazine' | 'notice'>(initialTab);
    const [selectedNotice, setSelectedNotice] = useState<IBaseNotice | null>(initialSelectedNotice);

    useEffect(() => {
        setTab(initialTab);
    }, [initialTab]);

    useEffect(() => {
        setSelectedNotice(initialSelectedNotice);
    }, [initialSelectedNotice]);

    const handleTabChange = (newTab: 'magazine' | 'notice') => {
        setTab(newTab);
        if (newTab === 'magazine') setSelectedNotice(null);
        router.push(`/magazine?tab=${newTab}`);
    };

    const handleNoticeSelect = async (id: string) => {
        router.push(`/magazine?tab=notice&id=${id}`);
        const res = await getNoticeById(id);
        if (res.success && res.notice) {
            setSelectedNotice(res.notice);
        }
    };

    const handleBackToList = () => {
        setSelectedNotice(null);
        router.push(`/magazine?tab=notice`);
    };

    return (
        <div className="space-y-20">
            {/* Tab Switcher */}
            <div className="flex justify-center border-b border-gray-100">
                <div className="flex gap-20" role="tablist" aria-label="매거진 및 공지사항 전환">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'magazine'}
                        onClick={() => handleTabChange('magazine')}
                        className={`pb-8 text-xs font-black uppercase tracking-[0.3em] transition-all relative ${
                            tab === 'magazine' ? 'text-black' : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        Magazines
                        {tab === 'magazine' && (
                            <div className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-black animate-in fade-in duration-500" />
                        )}
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'notice'}
                        onClick={() => handleTabChange('notice')}
                        className={`pb-8 text-xs font-black uppercase tracking-[0.3em] transition-all relative ${
                            tab === 'notice' ? 'text-black' : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        Notices
                        {tab === 'notice' && (
                            <div className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-black animate-in fade-in duration-500" />
                        )}
                    </button>
                </div>
            </div>

            <div className="animate-in fade-in slide-in-from-bottom-4 duration-700">
                {tab === 'magazine' ? (
                    <MagazineList magazines={initialMagazines} />
                ) : selectedNotice ? (
                    <NoticeDetailView notice={selectedNotice} onBack={handleBackToList} />
                ) : (
                    <NoticeListView notices={initialNotices} onSelect={handleNoticeSelect} />
                )}
            </div>
        </div>
    );
}
