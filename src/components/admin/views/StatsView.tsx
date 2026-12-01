"use client";

import React, { useEffect, useState } from 'react';
import {
    Palette,
    Users,
    Clock,
    TrendingUp,
    ChevronRight,
    ArrowUpRight,
    MessageSquare,
    Truck,
} from 'lucide-react';
import AnalyticsChart, { DailyTrendPoint } from '../AnalyticsChart';
import { AdminViewType } from '../AdminSidebar';
import { getAdminAnalytics } from '@/app/actions/admin';

export interface AdminStatsData {
    totalArtworks: number;
    pendingArtworks: number;
    totalArtists: number;
    pendingArtists?: number;
    pendingLogistics?: number;
    monthlyRevenue: number;
}

interface StatsViewProps {
    stats: AdminStatsData;
    setView: (view: AdminViewType) => void;
}

interface StatCardProps {
    title: string;
    value: number;
    icon: React.ComponentType<{ className?: string }>;
    unit?: string;
    color: string;
    onClick?: () => void;
}

interface RecentActivityItem {
    id: string;
    kind: 'artwork' | 'inquiry' | 'partner' | 'logistics';
    text: string;
    createdAt: string;
}

const StatCard = ({ title, value, icon: Icon, unit = "", color, onClick }: StatCardProps) => (
    <div
        onClick={onClick}
        className="bg-white p-8 rounded-3xl border border-gray-100 shadow-sm hover:shadow-md transition-all cursor-pointer group relative overflow-hidden"
    >
        <div className={`absolute top-0 right-0 w-32 h-32 -mr-8 -mt-8 bg-gradient-to-br ${color} opacity-[0.03] rounded-full group-hover:scale-110 transition-transform duration-500`} />

        <div className="flex items-start justify-between mb-6">
            <div className="p-4 rounded-2xl bg-gray-50 group-hover:bg-black group-hover:text-white transition-colors">
                <Icon className="w-6 h-6" />
            </div>
            <ArrowUpRight className="w-5 h-5 text-gray-500 opacity-0 group-hover:opacity-100 transition-opacity" />
        </div>

        <div className="space-y-1">
            <p className="text-xs sm:text-sm font-bold text-gray-600 uppercase tracking-widest">{title}</p>
            <div className="flex items-baseline gap-1">
                <span className="text-4xl font-black tracking-tighter text-black">{value.toLocaleString()}</span>
                <span className="text-sm font-bold text-gray-600">{unit}</span>
            </div>
        </div>
    </div>
);

const StatsView = ({ stats, setView }: StatsViewProps) => {
    const [loadingAnalytics, setLoadingAnalytics] = useState(true);
    const [dailyTrends, setDailyTrends] = useState<DailyTrendPoint[]>([]);
    const [activities, setActivities] = useState<RecentActivityItem[]>([]);
    const [growthRate, setGrowthRate] = useState(0);
    const [thisMonthArtworks, setThisMonthArtworks] = useState(0);

    useEffect(() => {
        let active = true;
        const load = async () => {
            const res = await getAdminAnalytics();
            if (!active) return;
            if (res.success) {
                setDailyTrends(res.dailyTrends || []);
                setActivities(res.activities || []);
                setGrowthRate(res.growthRate ?? 0);
                setThisMonthArtworks(res.thisMonthArtworks ?? 0);
            }
            setLoadingAnalytics(false);
        };
        load();
        return () => {
            active = false;
        };
    }, []);

    const getActivityTargetView = (kind: RecentActivityItem['kind']): AdminViewType => {
        if (kind === 'artwork') return 'artworks';
        if (kind === 'partner') return 'artists';
        if (kind === 'logistics') return 'logistics';
        return 'inquiries';
    };

    return (
        <div className="space-y-10 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {/* Header Section */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-6 bg-white p-10 rounded-[40px] border border-gray-100 shadow-sm relative overflow-hidden">
                <div className="absolute top-0 right-0 w-64 h-full bg-gradient-to-l from-gray-50/50 to-transparent -z-0" />
                <div className="relative z-10">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase mb-3 block">System Overview</span>
                    <h2 className="text-4xl font-black tracking-tighter leading-tight text-black">
                        안녕하세요, <br /> 관리자님.
                    </h2>
                    <p className="text-gray-600 mt-3 font-medium text-sm">
                        현재 플랫폼은 안정적으로 운영되고 있습니다. <br className="hidden md:block" /> 오늘 처리해야 할 업무를 확인해 보세요.
                    </p>
                </div>

                <div className="relative z-10 flex flex-col items-end gap-3">
                    <div className="flex gap-2">
                        <div className="px-4 py-2 bg-gray-50 rounded-full border border-gray-100 text-xs font-bold text-gray-700 uppercase tracking-widest">
                            Server Status: Online
                        </div>
                        {stats.pendingArtworks > 0 && (
                            <div className="px-4 py-2 bg-black text-white rounded-full text-xs font-bold uppercase tracking-widest">
                                승인 대기 {stats.pendingArtworks}건
                            </div>
                        )}
                        {(stats.pendingLogistics ?? 0) > 0 && (
                            <button
                                type="button"
                                onClick={() => setView('logistics')}
                                className="px-4 py-2 bg-[#C5A059] text-black rounded-full text-xs font-bold uppercase tracking-widest hover:bg-[#b58e44] transition-colors"
                            >
                                물류 견적 대기 {stats.pendingLogistics}건
                            </button>
                        )}
                    </div>
                    <button
                        type="button"
                        onClick={() => setView('artworks')}
                        className="px-8 py-4 bg-black text-white rounded-2xl text-xs font-black uppercase tracking-widest hover:bg-gray-800 transition-all flex items-center gap-3 shadow-lg shadow-gray-200 group"
                    >
                        Pending Reviews{' '}
                        <div className="w-5 h-5 rounded-full bg-white/20 flex items-center justify-center group-hover:bg-accent transition-colors">
                            <ChevronRight className="w-3 h-3" />
                        </div>
                    </button>
                </div>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                <StatCard
                    title="Total Artworks"
                    value={stats.totalArtworks}
                    unit="pcs"
                    icon={Palette}
                    color="from-blue-500 to-cyan-500"
                    onClick={() => setView('artworks')}
                />
                <StatCard
                    title="Waiting Approval"
                    value={stats.pendingArtworks}
                    unit="cases"
                    icon={Clock}
                    color="from-orange-500 to-yellow-500"
                    onClick={() => setView('artworks')}
                />
                <StatCard
                    title="Active Artists"
                    value={stats.totalArtists}
                    unit="ppl"
                    icon={Users}
                    color="from-purple-500 to-indigo-500"
                    onClick={() => setView('artists')}
                />
                <StatCard
                    title="Monthly Revenue"
                    value={stats.monthlyRevenue}
                    unit="KRW"
                    icon={TrendingUp}
                    color="from-green-500 to-emerald-500"
                    onClick={() => setView('orders')}
                />
            </div>

            {/* Analytics Visualization */}
            <AnalyticsChart data={dailyTrends} loading={loadingAnalytics} />

            {/* Middle Section: Activities & Growth */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                <div className="lg:col-span-2 bg-white rounded-[40px] border border-gray-100 p-10 shadow-sm space-y-8">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <div className="w-2 h-2 rounded-full bg-black" />
                            <h3 className="text-sm font-black uppercase tracking-widest">Recent Activities</h3>
                        </div>
                        <button
                            type="button"
                            onClick={() => setView('inquiries')}
                            className="text-xs sm:text-sm font-bold text-gray-600 hover:text-black transition-colors uppercase tracking-widest"
                        >
                            View All
                        </button>
                    </div>

                    {loadingAnalytics ? (
                        <div className="space-y-4">
                            {[0, 1, 2].map((i) => (
                                <div key={i} className="h-16 bg-gray-50 rounded-2xl animate-pulse" />
                            ))}
                        </div>
                    ) : activities.length === 0 ? (
                        <div className="py-12 text-center text-gray-600 text-sm">
                            최근 7일간 신규 활동 기록이 없습니다.
                        </div>
                    ) : (
                        <div className="space-y-4">
                            {activities.map((item) => (
                                <button
                                    key={item.id}
                                    type="button"
                                    onClick={() => setView(getActivityTargetView(item.kind))}
                                    className="w-full text-left flex items-center justify-between py-4 border-b border-gray-50 last:border-0 group hover:bg-gray-50/70 px-4 -mx-4 rounded-2xl transition-all"
                                >
                                    <div className="flex items-center gap-5">
                                        <div className="w-12 h-12 rounded-2xl bg-gray-50 flex items-center justify-center text-gray-700 group-hover:bg-black group-hover:text-white transition-all shrink-0">
                                            {item.kind === 'artwork' ? (
                                                <Palette className="w-5 h-5" />
                                            ) : item.kind === 'partner' ? (
                                                <Users className="w-5 h-5" />
                                            ) : item.kind === 'logistics' ? (
                                                <Truck className="w-5 h-5" />
                                            ) : (
                                                <MessageSquare className="w-5 h-5" />
                                            )}
                                        </div>
                                        <div>
                                            <p className="text-sm font-bold text-black group-hover:translate-x-1 transition-transform">
                                                {item.text}
                                            </p>
                                            <p className="text-xs text-gray-600 mt-1 font-medium">
                                                {new Date(item.createdAt).toLocaleString('ko-KR')}
                                            </p>
                                        </div>
                                    </div>
                                    <ArrowUpRight className="w-4 h-4 text-gray-500 group-hover:text-black transition-colors shrink-0" />
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="flex flex-col gap-8">
                    <div className="bg-black rounded-[40px] p-8 text-white relative overflow-hidden group h-full">
                        <div className="absolute top-0 right-0 w-32 h-32 bg-white/5 rounded-full -mr-16 -mt-16 group-hover:scale-125 transition-transform duration-700" />
                        <h3 className="text-lg font-bold mb-3 z-10 relative">System Policy</h3>
                        <p className="text-gray-300 text-xs mb-6 z-10 relative leading-relaxed">
                            작품 승인 심사 기준 및 플랫폼 운영 설정을 확인하고 관리할 수 있습니다.
                        </p>
                        <button
                            type="button"
                            onClick={() => setView('settings')}
                            className="z-10 relative px-6 py-3 bg-white text-black rounded-xl text-xs sm:text-sm font-bold uppercase tracking-widest hover:bg-gray-100 transition-colors"
                        >
                            플랫폼 설정
                        </button>
                    </div>

                    <div className="bg-gray-50 rounded-[40px] p-8 border border-gray-100 flex flex-col justify-center text-center">
                        <p className="text-gray-600 text-xs font-bold uppercase tracking-widest mb-2">
                            이번 달 작품 증가율 (전월 대비)
                        </p>
                        <h4 className="text-3xl font-black text-black mb-1">
                            {growthRate > 0 ? `+${growthRate}%` : `${growthRate}%`}
                        </h4>
                        <div className="flex items-center justify-center gap-1">
                            <p className="text-xs text-gray-700 font-bold">
                                이번 달 신규 등록 {thisMonthArtworks}점
                            </p>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default StatsView;
