'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { useRouter } from 'next/navigation';
import { Clock, Eye, ChevronRight, ArrowUpRight, Heart, MessageCircle } from 'lucide-react';
import { getNoticeById } from '@/app/actions/notice';
import NoticeListView from '@/components/notice/NoticeListView';
import NoticeDetailView from '@/components/notice/NoticeDetailView';
import ShareButton from '@/components/magazine/ShareButton';
import type { IBaseNotice } from '@/models/Notice';

export interface SerializedMagazine {
    _id: string;
    title: string;
    content: string;
    summary?: string;
    layoutType?: 'article' | 'image_magazine';
    defaultViewMode?: 'vertical' | 'slide';
    pages?: { url: string; storagePath?: string; caption?: string }[];
    category: string;
    thumbnail_url: string;
    view_count?: number;
    like_count?: number;
    comment_count?: number;
    createdAt: string;
}

function getMagazineCardExcerpt(mag: SerializedMagazine): string {
    const cleanSummary = (mag.summary || '').trim();
    if (cleanSummary) return cleanSummary.slice(0, 160);
    const stripped = (mag.content || '')
        .replace(/<[^>]*>/g, ' ')
        .replace(/&nbsp;/g, ' ')
        .replace(/&quot;/g, '"')
        .replace(/&#39;/g, "'")
        .replace(/&amp;/g, '&')
        .replace(/\s+/g, ' ')
        .trim();
    if (!stripped) return '';
    return stripped.length > 160 ? `${stripped.slice(0, 160)}...` : stripped;
}

interface MagazineClientViewProps {
    initialMagazines: SerializedMagazine[];
    initialNotices: IBaseNotice[];
    initialSelectedNotice: IBaseNotice | null;
    initialTab: 'magazine' | 'notice';
}

function MagazineList({
    magazines,
    hasNotices,
    onSwitchToNotice,
}: {
    magazines: SerializedMagazine[];
    hasNotices: boolean;
    onSwitchToNotice: () => void;
}) {
    if (!magazines.length) {
        return (
            <div className="py-20 px-6 text-center max-w-xl mx-auto bg-gray-50/70 rounded-[32px] border border-gray-100 space-y-6">
                <p className="text-xl font-serif text-charcoal">새로운 매거진 기사를 준비 중입니다.</p>
                <p className="text-sm text-gray-600 leading-relaxed">
                    작가 인터뷰와 전시 칼럼이 곧 발행될 예정입니다. 그동안 2,000여 점의 엄선된 작품과 아트물류 서비스를 먼저 둘러보세요.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                    {hasNotices && (
                        <button
                            type="button"
                            onClick={onSwitchToNotice}
                            className="px-6 py-3 rounded-full bg-black text-white text-xs font-bold hover:bg-accent hover:text-charcoal transition-colors"
                        >
                            공지사항 보기
                        </button>
                    )}
                    <Link
                        href="/gallery"
                        className="inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-white border border-gray-200 text-xs font-bold text-charcoal hover:border-black transition-colors"
                    >
                        작품 갤러리 <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                    <Link
                        href="/logistics"
                        className="inline-flex items-center gap-1.5 px-6 py-3 rounded-full bg-white border border-gray-200 text-xs font-bold text-charcoal hover:border-black transition-colors"
                    >
                        아트물류 안내 <ArrowUpRight className="w-3.5 h-3.5" />
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-x-12 gap-y-20">
            {magazines.map((mag) => {
                const isImageMag = mag.layoutType === 'image_magazine';
                const pageCount = Array.isArray(mag.pages) ? mag.pages.length : 0;
                const excerpt = getMagazineCardExcerpt(mag);

                return (
                    <article key={mag._id} className="group flex flex-col">
                        <Link href={`/magazine/${mag._id}`} className="block">
                            <div
                                className={`overflow-hidden rounded-[40px] mb-8 border border-gray-100 shadow-sm transition-all duration-700 group-hover:shadow-2xl group-hover:shadow-black/10 group-hover:-translate-y-2 relative ${
                                    isImageMag ? 'aspect-[16/9] bg-[#F7F6F3]' : 'aspect-[21/10] bg-gray-50'
                                }`}
                            >
                                <div className="relative w-full h-full">
                                    <Image
                                        src={mag.thumbnail_url}
                                        alt={mag.title}
                                        fill
                                        sizes="(max-width: 768px) 100vw, 50vw"
                                        className={`${isImageMag ? 'object-contain' : 'object-cover'} transition-transform duration-1000 group-hover:scale-105`}
                                    />
                                </div>
                                {isImageMag && pageCount > 0 && (
                                    <span className="absolute top-4 right-4 px-3 py-1 bg-black/75 backdrop-blur-sm text-white text-xs font-bold rounded-full tabular-nums">
                                        이미지 매거진 · {pageCount}p
                                    </span>
                                )}
                            </div>
                            <div className="px-4 space-y-4">
                                <div className="flex items-center gap-4">
                                    <span className="px-4 py-1.5 bg-black text-white text-xs font-black rounded-full uppercase tracking-tighter shadow-xl shadow-black/10">
                                        {mag.category}
                                    </span>
                                    <div className="flex flex-wrap items-center gap-3 text-gray-600 text-xs font-bold">
                                        <span className="flex items-center gap-1.5">
                                            <Clock className="w-3.5 h-3.5" /> {new Date(mag.createdAt).toLocaleDateString('ko-KR')}
                                        </span>
                                        <span className="flex items-center gap-1 tabular-nums">
                                            <Eye className="w-3.5 h-3.5" /> {mag.view_count || 0}
                                        </span>
                                        <span className="flex items-center gap-1 tabular-nums">
                                            <Heart className="w-3.5 h-3.5 text-rose-500" /> {mag.like_count || 0}
                                        </span>
                                        <span className="flex items-center gap-1 tabular-nums">
                                            <MessageCircle className="w-3.5 h-3.5" /> {mag.comment_count || 0}
                                        </span>
                                    </div>
                                </div>
                                <h3 className="text-3xl font-bold tracking-tighter text-black group-hover:text-gray-600 transition-colors leading-tight">
                                    {mag.title}
                                </h3>
                                {excerpt && (
                                    <p className="text-gray-600 font-light line-clamp-2 text-lg leading-relaxed">
                                        {excerpt}
                                    </p>
                                )}
                            </div>
                        </Link>
                        <div className="px-4 pt-5 mt-auto flex items-center justify-between gap-3">
                            <Link
                                href={`/magazine/${mag._id}`}
                                className="inline-flex items-center gap-2 text-black font-black text-xs tracking-wider hover:translate-x-1 transition-transform"
                            >
                                {isImageMag ? '매거진 보기' : '기사 읽기'} <ChevronRight className="w-4 h-4" />
                            </Link>
                            <ShareButton
                                title={mag.title}
                                summary={excerpt || mag.title}
                                path={`/magazine/${mag._id}`}
                                variant="card"
                            />
                        </div>
                    </article>
                );
            })}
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
        <div className="space-y-14 sm:space-y-20">
            {/* Tab Switcher */}
            <div className="flex justify-center border-b border-gray-100">
                <div className="flex gap-12 sm:gap-20" role="tablist" aria-label="매거진 및 공지사항 전환">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'notice'}
                        onClick={() => handleTabChange('notice')}
                        className={`pb-6 text-sm font-black tracking-wide transition-all relative flex items-center gap-2 ${
                            tab === 'notice' ? 'text-black' : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        <span>공지사항</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                            {initialNotices.length}
                        </span>
                        {tab === 'notice' && (
                            <div className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-black" />
                        )}
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={tab === 'magazine'}
                        onClick={() => handleTabChange('magazine')}
                        className={`pb-6 text-sm font-black tracking-wide transition-all relative flex items-center gap-2 ${
                            tab === 'magazine' ? 'text-black' : 'text-gray-500 hover:text-gray-700'
                        }`}
                    >
                        <span>매거진</span>
                        <span className="text-[11px] px-2 py-0.5 rounded-full bg-gray-100 text-gray-700">
                            {initialMagazines.length}
                        </span>
                        {tab === 'magazine' && (
                            <div className="absolute bottom-[-1px] left-0 right-0 h-[2px] bg-black" />
                        )}
                    </button>
                </div>
            </div>

            <div className="animate-in fade-in slide-in-from-bottom-4 duration-500">
                {tab === 'magazine' ? (
                    <MagazineList
                        magazines={initialMagazines}
                        hasNotices={initialNotices.length > 0}
                        onSwitchToNotice={() => handleTabChange('notice')}
                    />
                ) : selectedNotice ? (
                    <NoticeDetailView notice={selectedNotice} onBack={handleBackToList} />
                ) : (
                    <NoticeListView notices={initialNotices} onSelect={handleNoticeSelect} />
                )}
            </div>
        </div>
    );
}
