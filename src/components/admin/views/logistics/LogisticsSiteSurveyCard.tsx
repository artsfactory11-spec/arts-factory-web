'use client';

import React from 'react';
import { Ruler } from 'lucide-react';
import { WALL_TYPE_LABELS, type LogisticsSiteSurvey } from '@/lib/logistics-pricing';

interface LogisticsSiteSurveyCardProps {
    siteSurvey?: LogisticsSiteSurvey;
}

export default function LogisticsSiteSurveyCard({ siteSurvey }: LogisticsSiteSurveyCardProps) {
    if (
        !siteSurvey ||
        !(
            siteSurvey.origin_floor ||
            siteSurvey.origin_ev_width_cm ||
            siteSurvey.origin_door_width_cm ||
            siteSurvey.dest_floor ||
            siteSurvey.dest_ev_width_cm ||
            siteSurvey.dest_door_width_cm ||
            siteSurvey.dest_wall_type ||
            siteSurvey.survey_memo
        )
    ) {
        return null;
    }

    return (
        <div
            id="section-manifest"
            className="scroll-mt-24 bg-white p-6 rounded-3xl border border-amber-200 shadow-sm space-y-4"
        >
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                <h3 className="text-sm font-black text-black flex items-center gap-2">
                    <Ruler className="w-4 h-4 text-[#C5A059]" />
                    현장 동선 실측 데이터 (E/V · 출입문 · 벽면)
                </h3>
                <span className="text-xs text-gray-500">
                    {siteSurvey.surveyed_at ? `실사일: ${siteSurvey.surveyed_at}` : ''}
                    {siteSurvey.surveyed_by ? ` · 담당: ${siteSurvey.surveyed_by}` : ''}
                </span>
            </div>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-xs">
                <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-1.5">
                    <p className="font-black text-black">출발지 실측</p>
                    <p className="text-gray-700">
                        층수: <strong>{siteSurvey.origin_floor || '-'}</strong> · E/V(폭×깊이×높이):{' '}
                        <strong>
                            {siteSurvey.origin_ev_width_cm || '-'}×
                            {siteSurvey.origin_ev_depth_cm || '-'}×
                            {siteSurvey.origin_ev_height_cm || '-'}cm
                        </strong>
                    </p>
                    <p className="text-gray-700">
                        적재중량:{' '}
                        <strong>{siteSurvey.origin_ev_load_kg ? `${siteSurvey.origin_ev_load_kg}kg` : '-'}</strong> ·
                        출입문 폭:{' '}
                        <strong>
                            {siteSurvey.origin_door_width_cm ? `${siteSurvey.origin_door_width_cm}cm` : '-'}
                        </strong>{' '}
                        · 하역고:{' '}
                        <strong>{siteSurvey.origin_dock_height_m ? `${siteSurvey.origin_dock_height_m}m` : '-'}</strong>
                    </p>
                    {siteSurvey.origin_stair_note && (
                        <p className="text-gray-600">동선 메모: {siteSurvey.origin_stair_note}</p>
                    )}
                </div>
                <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-1.5">
                    <p className="font-black text-black">도착지 실측</p>
                    <p className="text-gray-700">
                        층수: <strong>{siteSurvey.dest_floor || '-'}</strong> · E/V(폭×깊이×높이):{' '}
                        <strong>
                            {siteSurvey.dest_ev_width_cm || '-'}×
                            {siteSurvey.dest_ev_depth_cm || '-'}×
                            {siteSurvey.dest_ev_height_cm || '-'}cm
                        </strong>
                    </p>
                    <p className="text-gray-700">
                        적재중량:{' '}
                        <strong>{siteSurvey.dest_ev_load_kg ? `${siteSurvey.dest_ev_load_kg}kg` : '-'}</strong> ·
                        출입문 폭:{' '}
                        <strong>{siteSurvey.dest_door_width_cm ? `${siteSurvey.dest_door_width_cm}cm` : '-'}</strong> ·
                        설치 벽면:{' '}
                        <strong>{siteSurvey.dest_wall_type ? WALL_TYPE_LABELS[siteSurvey.dest_wall_type] : '-'}</strong>
                    </p>
                    {siteSurvey.dest_stair_note && (
                        <p className="text-gray-600">동선 메모: {siteSurvey.dest_stair_note}</p>
                    )}
                </div>
            </div>
            {(siteSurvey.night_or_weekend || siteSurvey.overnight_trip || siteSurvey.survey_memo) && (
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 text-xs text-amber-950 space-y-1">
                    <div className="flex flex-wrap gap-2">
                        {siteSurvey.night_or_weekend && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-200/80 font-bold">야간·주말 작업</span>
                        )}
                        {siteSurvey.overnight_trip && (
                            <span className="px-2 py-0.5 rounded-full bg-amber-200/80 font-bold">1박 2일 출장</span>
                        )}
                        {siteSurvey.partner_vehicle_needed && (
                            <span className="px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 font-bold">
                                협력 용차 필요
                            </span>
                        )}
                    </div>
                    {siteSurvey.survey_memo && <p className="whitespace-pre-wrap">{siteSurvey.survey_memo}</p>}
                </div>
            )}
        </div>
    );
}
