'use client';

import React from 'react';
import {
    LineChart,
    Line,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    ResponsiveContainer,
    AreaChart,
    Area
} from 'recharts';

export interface DailyTrendPoint {
    name: string;
    inquiries: number;
    artworks: number;
}

interface AnalyticsChartProps {
    data: DailyTrendPoint[];
    loading?: boolean;
}

export default function AnalyticsChart({ data, loading = false }: AnalyticsChartProps) {
    if (loading) {
        return (
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-10">
                {[0, 1].map((idx) => (
                    <div key={idx} className="bg-white p-10 rounded-[40px] border border-gray-100 shadow-sm h-[420px] animate-pulse">
                        <div className="h-4 w-32 bg-gray-100 rounded mb-3" />
                        <div className="h-3 w-48 bg-gray-100 rounded mb-8" />
                        <div className="h-[280px] bg-gray-50 rounded-2xl" />
                    </div>
                ))}
            </div>
        );
    }

    return (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-10">
            {/* Inquiry Trend Chart */}
            <div className="bg-white p-10 rounded-[40px] border border-gray-100 shadow-sm space-y-8">
                <div className="flex items-center justify-between">
                    <div className="space-y-1">
                        <h3 className="text-sm font-black uppercase tracking-widest text-black">Inquiry Trends</h3>
                        <p className="text-xs text-gray-600 uppercase font-bold tracking-tighter">최근 7일 실DB 문의 접수 추이</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <div className="w-2 h-2 rounded-full bg-black" />
                        <span className="text-xs font-black uppercase tracking-widest text-gray-600">Last 7 Days</span>
                    </div>
                </div>

                <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <AreaChart data={data}>
                            <defs>
                                <linearGradient id="colorInquiries" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="#000" stopOpacity={0.12} />
                                    <stop offset="95%" stopColor="#000" stopOpacity={0} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                            <XAxis
                                dataKey="name"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fontSize: 11, fontWeight: 700, fill: '#555555' }}
                                dy={10}
                            />
                            <YAxis
                                allowDecimals={false}
                                axisLine={false}
                                tickLine={false}
                                tick={{ fontSize: 11, fontWeight: 700, fill: '#555555' }}
                            />
                            <Tooltip
                                contentStyle={{ borderRadius: '20px', border: 'none', boxShadow: '0 10px 30px rgba(0,0,0,0.08)', fontSize: '12px', fontWeight: 'bold' }}
                            />
                            <Area type="monotone" name="문의 건수" dataKey="inquiries" stroke="#000" strokeWidth={3} fillOpacity={1} fill="url(#colorInquiries)" />
                        </AreaChart>
                    </ResponsiveContainer>
                </div>
            </div>

            {/* Artwork Registration Chart */}
            <div className="bg-white p-10 rounded-[40px] border border-gray-100 shadow-sm space-y-8">
                <div className="flex items-center justify-between">
                    <div className="space-y-1">
                        <h3 className="text-sm font-black uppercase tracking-widest text-black">Activity Overview</h3>
                        <p className="text-xs text-gray-600 uppercase font-bold tracking-tighter">작품 등록 vs 고객 문의 (최근 7일)</p>
                    </div>
                    <div className="flex gap-4">
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-accent" />
                            <span className="text-xs font-black uppercase tracking-widest text-gray-600">Artworks</span>
                        </div>
                        <div className="flex items-center gap-2">
                            <div className="w-2 h-2 rounded-full bg-black" />
                            <span className="text-xs font-black uppercase tracking-widest text-gray-600">Inquiries</span>
                        </div>
                    </div>
                </div>

                <div className="h-[300px] w-full">
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart data={data}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f0f0f0" />
                            <XAxis
                                dataKey="name"
                                axisLine={false}
                                tickLine={false}
                                tick={{ fontSize: 11, fontWeight: 700, fill: '#555555' }}
                                dy={10}
                            />
                            <YAxis
                                allowDecimals={false}
                                axisLine={false}
                                tickLine={false}
                                tick={{ fontSize: 11, fontWeight: 700, fill: '#555555' }}
                            />
                            <Tooltip
                                contentStyle={{ borderRadius: '20px', border: 'none', boxShadow: '0 10px 30px rgba(0,0,0,0.08)', fontSize: '12px', fontWeight: 'bold' }}
                            />
                            <Line type="monotone" name="작품 등록" dataKey="artworks" stroke="#C5A059" strokeWidth={4} dot={{ r: 4, fill: '#C5A059', strokeWidth: 0 }} activeDot={{ r: 6 }} />
                            <Line type="monotone" name="문의 건수" dataKey="inquiries" stroke="#000" strokeWidth={4} dot={{ r: 4, fill: '#000', strokeWidth: 0 }} activeDot={{ r: 6 }} />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            </div>
        </div>
    );
}
