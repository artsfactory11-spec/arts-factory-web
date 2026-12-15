'use client';

import React from 'react';
import { Clock, Users } from 'lucide-react';
import type { LogisticsQuoteStatus } from '@/models/LogisticsQuote';
import type { SerializedStatusHistory } from '../AdminLogisticsDetailPanel';

interface LogisticsStatusHistoryCardProps {
    history: SerializedStatusHistory[];
    statusMeta: Record<LogisticsQuoteStatus, { label: string; badgeClass: string; activeClass: string }>;
}

export default function LogisticsStatusHistoryCard({
    history,
    statusMeta,
}: LogisticsStatusHistoryCardProps) {
    return (
        <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm space-y-4">
            <h3 className="text-sm font-black text-black flex items-center gap-2">
                <Clock className="w-4 h-4 text-[#C5A059]" />
                처리 이력 타임라인 (DB 기록)
            </h3>
            {history.length === 0 ? (
                <p className="text-xs text-gray-500">기록된 처리 이력이 없습니다.</p>
            ) : (
                <ol className="space-y-3">
                    {[...history].reverse().map((entry, idx) => (
                        <li
                            key={`${entry.createdAt}-${idx}`}
                            className="flex flex-wrap items-center justify-between gap-2 p-3.5 rounded-2xl bg-gray-50 border border-gray-100 text-xs"
                        >
                            <div className="flex items-center gap-2.5">
                                <span
                                    className={`px-2 py-0.5 rounded-full font-bold border ${
                                        statusMeta[entry.status]?.badgeClass ||
                                        'bg-gray-100 text-gray-700 border-gray-200'
                                    }`}
                                >
                                    {statusMeta[entry.status]?.label || entry.status}
                                </span>
                                <span className="font-bold text-black">{entry.note || '상태 변경'}</span>
                            </div>
                            <div className="flex items-center gap-3 text-gray-600">
                                <span className="inline-flex items-center gap-1 font-medium">
                                    <Users className="w-3 h-3" />
                                    {entry.actor}
                                </span>
                                <span className="font-mono">
                                    {new Date(entry.createdAt).toLocaleString('ko-KR')}
                                </span>
                            </div>
                        </li>
                    ))}
                </ol>
            )}
        </div>
    );
}
