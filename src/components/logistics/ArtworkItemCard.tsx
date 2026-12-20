'use client';

import React, { useState } from 'react';
import { Trash2, AlertCircle, RotateCcw, Camera, ImagePlus } from 'lucide-react';
import { motion } from 'framer-motion';
import {
    ArtworkItem,
    FRAME_MATERIAL_LABELS,
    FrameMaterial,
    formatKoreanCurrency,
} from '@/lib/logistics-pricing';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';

interface ArtworkItemCardProps {
    art: ArtworkItem;
    index: number;
    canRemove: boolean;
    onRemove: (id: string) => void;
    onUpdate: <K extends keyof ArtworkItem>(id: string, field: K, value: ArtworkItem[K]) => void;
    onAddDeclaredValue: (id: string, deltaManwon: number) => void;
}

export default function ArtworkItemCard({
    art,
    index,
    canRemove,
    onRemove,
    onUpdate,
    onAddDeclaredValue,
}: ArtworkItemCardProps) {
    const isHighValue = (Number(art.declaredValue) || 0) >= 100000;
    const prefix = `logistics-art-${art.id}`;
    const photos = art.photos || [];
    const [uploading, setUploading] = useState(false);
    const [uploadProgressText, setUploadProgressText] = useState('');
    const [uploadError, setUploadError] = useState('');
    const [sizeMap, setSizeMap] = useState<Record<string, number>>({});

    const handleUploadArtworkPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = Array.from(e.target.files || []);
        if (files.length === 0) return;
        const remaining = Math.max(0, 3 - photos.length);
        if (remaining === 0) {
            e.target.value = '';
            return;
        }
        const targets = files.slice(0, remaining);
        setUploading(true);
        setUploadError('');
        try {
            const newUrls: string[] = [];
            const newSizes: Record<string, number> = {};
            for (let i = 0; i < targets.length; i += 1) {
                const file = targets[i];
                setUploadProgressText(
                    targets.length > 1
                        ? `WebP 압축 중 (${i + 1}/${targets.length})...`
                        : 'WebP 압축 중...'
                );
                const { downloadURL, compressedSize } = await uploadImageAsWebP(file, 'logistics', {
                    maxSizeMB: 0.8,
                    maxWidthOrHeight: 1600,
                    initialQuality: 0.82,
                });
                newUrls.push(downloadURL);
                newSizes[downloadURL] = Math.max(1, Math.round(compressedSize / 1024));
            }
            setSizeMap((prev) => ({ ...prev, ...newSizes }));
            onUpdate(art.id, 'photos', [...photos, ...newUrls]);
        } catch (err) {
            setUploadError(err instanceof Error ? err.message : '사진 업로드 중 오류가 발생했습니다.');
        } finally {
            setUploading(false);
            setUploadProgressText('');
            e.target.value = '';
        }
    };

    const handleRemovePhoto = (targetIdx: number) => {
        const targetUrl = photos[targetIdx];
        if (targetUrl) void deleteStorageFileByUrl(targetUrl);
        onUpdate(
            art.id,
            'photos',
            photos.filter((_, i) => i !== targetIdx)
        );
    };

    return (
        <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.25 }}
            className="p-6 rounded-2xl bg-[#F4F1EE]/50 border border-gray-200 space-y-5"
        >
            {/* Card Header */}
            <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 flex-grow max-w-sm">
                    <span className="text-xs font-bold text-gray-600">#{index + 1}</span>
                    <input
                        id={`${prefix}-title`}
                        aria-label={`작품 ${index + 1} 제목`}
                        type="text"
                        value={art.title}
                        onChange={(e) => onUpdate(art.id, 'title', e.target.value)}
                        placeholder="작품명 (선택 입력)"
                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-1.5 text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                    />
                </div>
                {canRemove && (
                    <button
                        type="button"
                        onClick={() => onRemove(art.id)}
                        className="text-gray-500 hover:text-red-500 p-1.5 rounded-lg transition-colors"
                        title="작품 삭제"
                        aria-label={`작품 ${index + 1} 삭제`}
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                )}
            </div>

            {/* Primary Parameters */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-4">
                <div className="sm:col-span-4">
                    <label htmlFor={`${prefix}-type`} className="text-xs font-bold text-gray-700 mb-1.5 block">
                        작품 유형
                    </label>
                    <select
                        id={`${prefix}-type`}
                        value={art.type}
                        onChange={(e) => {
                            const nextType = e.target.value as ArtworkItem['type'];
                            onUpdate(art.id, 'type', nextType);
                            // 유리/아크릴 액자 유형 선택 시 모순된 무액자 상태 자동 동기화
                            if (nextType === 'glass_frame' && (art.frameMaterial === 'none' || art.frameMaterial === 'frame_only' || !art.frameMaterial)) {
                                onUpdate(art.id, 'frameMaterial', 'glass');
                            } else if (nextType === 'sculpture' || nextType === 'installation') {
                                // 입체/설치 전환 시 숨겨진 액자 재질 할증 제거
                                onUpdate(art.id, 'frameMaterial', 'none');
                            }
                        }}
                        className="w-full h-10 truncate bg-white border border-gray-200 rounded-xl px-3 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                    >
                        <option value="painting">평면 회화 (캔버스/판넬)</option>
                        <option value="glass_frame">유리 / 아크릴 액자</option>
                        <option value="sculpture">도자 · 입체 조각</option>
                        <option value="installation">대형 / 설치 미술</option>
                    </select>
                </div>

                <div className="sm:col-span-2">
                    <label htmlFor={`${prefix}-qty`} className="text-xs font-bold text-gray-700 mb-1.5 block">
                        수량 (점)
                    </label>
                    <input
                        id={`${prefix}-qty`}
                        type="number"
                        min={1}
                        max={100}
                        value={art.quantity === 0 ? '' : art.quantity}
                        onChange={(e) => {
                            const raw = e.target.value;
                            if (raw === '') {
                                onUpdate(art.id, 'quantity', 0);
                                return;
                            }
                            const n = parseInt(raw, 10);
                            if (Number.isFinite(n)) onUpdate(art.id, 'quantity', Math.min(100, Math.max(0, n)));
                        }}
                        onBlur={() => {
                            if (!art.quantity || art.quantity < 1) onUpdate(art.id, 'quantity', 1);
                        }}
                        className="w-full h-10 bg-white border border-gray-200 rounded-xl px-3 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                    />
                </div>

                <div className="sm:col-span-6">
                    <div className="flex items-center justify-between mb-1.5">
                        <label htmlFor={`${prefix}-value`} className="text-xs font-bold text-gray-700">
                            항목 총 평가액 (합산, 만 원)
                        </label>
                        <span className="text-xs font-bold text-[#C5A059]">
                            = {formatKoreanCurrency(Number(art.declaredValue) || 0)}
                        </span>
                    </div>
                    <input
                        id={`${prefix}-value`}
                        type="number"
                        min={0}
                        step={50}
                        value={art.declaredValue}
                        onChange={(e) => onUpdate(art.id, 'declaredValue', Math.max(0, parseInt(e.target.value, 10) || 0))}
                        placeholder="예: 1400 (1,400만 원)"
                        className={`w-full h-10 bg-white border rounded-xl px-3 text-xs sm:text-sm font-medium focus:outline-none ${
                            isHighValue
                                ? 'border-amber-500 focus:ring-1 focus:ring-amber-500 text-amber-900 bg-amber-50/30'
                                : 'border-gray-200 focus:ring-1 focus:ring-[#C5A059]'
                        }`}
                    />

                    <div className="flex flex-wrap items-center gap-1.5 mt-2">
                        {[
                            { delta: 100, label: '+100만' },
                            { delta: 500, label: '+500만' },
                            { delta: 1000, label: '+1,000만' },
                        ].map((btn) => (
                            <button
                                key={btn.delta}
                                type="button"
                                onClick={() => onAddDeclaredValue(art.id, btn.delta)}
                                className="px-2 py-0.5 bg-white hover:bg-gray-100 text-gray-700 text-xs font-bold rounded-md border border-gray-200 transition-colors"
                            >
                                {btn.label}
                            </button>
                        ))}
                        <button
                            type="button"
                            onClick={() => onAddDeclaredValue(art.id, 0)}
                            className="px-2 py-0.5 bg-gray-100 hover:bg-gray-200 text-gray-600 text-xs font-bold rounded-md transition-colors flex items-center gap-1"
                            title="금액 초기화"
                        >
                            <RotateCcw className="w-3 h-3" />
                            초기화
                        </button>
                    </div>

                    {isHighValue && (
                        <p className="text-xs text-amber-800 font-bold mt-1.5 flex items-center gap-1 bg-amber-50 p-1.5 rounded-lg border border-amber-200">
                            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                            ※ 입력 단위는 &apos;만원&apos;입니다. 1,400만 원의 경우 1400을 입력해 주세요. (현재: {formatKoreanCurrency(Number(art.declaredValue))})
                        </p>
                    )}
                </div>
            </div>

            {/* Type-Specific Dimensions */}
            <div className="pt-2 border-t border-gray-200/80 space-y-4">
                {(art.type === 'painting' || art.type === 'glass_frame') && (
                    <div>
                        <span className="text-xs font-bold text-gray-700 mb-1.5 block">
                            액자 / 표면 재질 구분 (현장 파손 방지·포장 산정 기준)
                        </span>
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                            {(Object.entries(FRAME_MATERIAL_LABELS) as [FrameMaterial, string][])
                                .filter(([key]) =>
                                    art.type === 'glass_frame' ? key === 'glass' || key === 'acrylic' : true
                                )
                                .map(([key, label]) => {
                                const currentMat: FrameMaterial =
                                    art.frameMaterial ?? (art.type === 'glass_frame' ? 'glass' : 'none');
                                const selected = currentMat === key;
                                return (
                                    <button
                                        key={key}
                                        type="button"
                                        onClick={() => onUpdate(art.id, 'frameMaterial', key)}
                                        className={`px-2.5 py-2 rounded-xl border text-xs font-bold transition-all ${
                                            selected
                                                ? key === 'glass'
                                                    ? 'bg-amber-900 text-white border-amber-900'
                                                    : 'bg-[#121212] text-white border-[#121212]'
                                                : 'bg-white text-gray-700 border-gray-200 hover:border-gray-400'
                                        }`}
                                    >
                                        {label}
                                    </button>
                                );
                            })}
                        </div>
                    </div>
                )}

                {art.type === 'painting' && (
                    <div className="space-y-3">
                        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                            <div>
                                <label htmlFor={`${prefix}-tier`} className="text-xs font-bold text-gray-700 mb-1.5 block">
                                    표준 호수
                                </label>
                                <select
                                    id={`${prefix}-tier`}
                                    value={art.sizeTier}
                                    onChange={(e) => onUpdate(art.id, 'sizeTier', e.target.value as ArtworkItem['sizeTier'])}
                                    className="w-full h-10 truncate bg-white border border-gray-200 rounded-xl px-3 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                >
                                    <option value="10">10호 이하 (~53cm)</option>
                                    <option value="30">30호 (~90cm)</option>
                                    <option value="50">50호 (~116cm)</option>
                                    <option value="100">100호 (~162cm)</option>
                                    <option value="120">120호+ (200cm+)</option>
                                </select>
                            </div>
                            <div>
                                <label htmlFor={`${prefix}-w`} className="text-xs font-bold text-gray-700 mb-1.5 block">실측 가로 (cm)</label>
                                <input
                                    id={`${prefix}-w`}
                                    type="number"
                                    placeholder="예: 116"
                                    value={art.width || ''}
                                    onChange={(e) => onUpdate(art.id, 'width', parseFloat(e.target.value) || undefined)}
                                    className="w-full h-10 bg-white border border-gray-200 rounded-xl px-3 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label htmlFor={`${prefix}-h`} className="text-xs font-bold text-gray-700 mb-1.5 block">실측 세로 (cm)</label>
                                <input
                                    id={`${prefix}-h`}
                                    type="number"
                                    placeholder="예: 91"
                                    value={art.height || ''}
                                    onChange={(e) => onUpdate(art.id, 'height', parseFloat(e.target.value) || undefined)}
                                    className="w-full h-10 bg-white border border-gray-200 rounded-xl px-3 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label htmlFor={`${prefix}-d`} className="text-xs font-bold text-gray-700 mb-1.5 block">캔버스 두께 (cm)</label>
                                <input
                                    id={`${prefix}-d`}
                                    type="number"
                                    placeholder="예: 3"
                                    value={art.depth || ''}
                                    onChange={(e) => onUpdate(art.id, 'depth', parseFloat(e.target.value) || undefined)}
                                    className="w-full h-10 bg-white border border-gray-200 rounded-xl px-3 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                        </div>
                        <p className="text-xs text-gray-600">
                            ※ 캔버스 실측 치수를 기입하시면 특수 차량 적재 공간과 맞춤 완충 포장재가 정밀하게 배정됩니다.
                        </p>
                    </div>
                )}

                {art.type === 'glass_frame' && (
                    <div className="space-y-2">
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                            <div>
                                <label htmlFor={`${prefix}-gw`} className="text-xs font-bold text-gray-700 mb-1.5 block">외곽 가로 (cm)</label>
                                <input
                                    id={`${prefix}-gw`}
                                    type="number"
                                    placeholder="예: 130"
                                    value={art.width || ''}
                                    onChange={(e) => onUpdate(art.id, 'width', parseFloat(e.target.value) || undefined)}
                                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label htmlFor={`${prefix}-gh`} className="text-xs font-bold text-gray-700 mb-1.5 block">외곽 세로 (cm)</label>
                                <input
                                    id={`${prefix}-gh`}
                                    type="number"
                                    placeholder="예: 100"
                                    value={art.height || ''}
                                    onChange={(e) => onUpdate(art.id, 'height', parseFloat(e.target.value) || undefined)}
                                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label htmlFor={`${prefix}-gd`} className="text-xs font-bold text-gray-700 mb-1.5 block">프레임 두께/깊이 (cm)</label>
                                <input
                                    id={`${prefix}-gd`}
                                    type="number"
                                    placeholder="예: 6"
                                    value={art.depth || ''}
                                    onChange={(e) => onUpdate(art.id, 'depth', parseFloat(e.target.value) || undefined)}
                                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                        </div>
                        <p className="text-xs text-gray-600">
                            ※ 프레임 외곽 돌출부와 유리 파손 방지를 위해 글라스 전용 코너캡 및 대전방지 완충재가 자동 적용됩니다.
                        </p>
                    </div>
                )}

                {art.type === 'sculpture' && (
                    <div className="space-y-2">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div>
                                <label htmlFor={`${prefix}-sw`} className="text-xs font-bold text-gray-700 mb-1.5 block">지름/가로 (cm)</label>
                                <input
                                    id={`${prefix}-sw`}
                                    type="number"
                                    placeholder="예: 50"
                                    value={art.width || ''}
                                    onChange={(e) => onUpdate(art.id, 'width', parseFloat(e.target.value) || undefined)}
                                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label htmlFor={`${prefix}-sh`} className="text-xs font-bold text-gray-700 mb-1.5 block">폭/세로 (cm)</label>
                                <input
                                    id={`${prefix}-sh`}
                                    type="number"
                                    placeholder="예: 50"
                                    value={art.height || ''}
                                    onChange={(e) => onUpdate(art.id, 'height', parseFloat(e.target.value) || undefined)}
                                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label htmlFor={`${prefix}-sd`} className="text-xs font-bold text-gray-700 mb-1.5 block">높이 (cm)</label>
                                <input
                                    id={`${prefix}-sd`}
                                    type="number"
                                    placeholder="예: 80"
                                    value={art.depth || ''}
                                    onChange={(e) => onUpdate(art.id, 'depth', parseFloat(e.target.value) || undefined)}
                                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label htmlFor={`${prefix}-wt`} className="text-xs font-bold text-gray-700 mb-1.5 block">무게 (kg, 선택)</label>
                                <input
                                    id={`${prefix}-wt`}
                                    type="number"
                                    placeholder="예: 25"
                                    value={art.weight || ''}
                                    onChange={(e) => onUpdate(art.id, 'weight', parseFloat(e.target.value) || undefined)}
                                    className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-xs sm:text-sm font-medium focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                                />
                            </div>
                        </div>
                        <p className="text-xs text-gray-600">
                            ※ 조각 좌대 및 파손 취약 부위를 고려하여 고정 하네스 및 맞춤 폼이 적용됩니다.
                        </p>
                    </div>
                )}

                {art.type === 'installation' && (
                    <div className="space-y-3 p-4 rounded-xl bg-amber-50/70 border border-amber-200/80">
                        <div className="flex items-start gap-2.5">
                            <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                            <div>
                                <p className="text-xs font-bold text-amber-900">
                                    대형·설치 작품은 현장 실측 후 정확한 견적 산출이 가능합니다.
                                </p>
                                <p className="text-xs text-amber-800 mt-0.5 leading-relaxed">
                                    공간 구조, 천장 하중, 전원 연결, 분해/조립 구조에 따라 전문 테크니션 팀이 사전 실사를 진행합니다.
                                </p>
                            </div>
                        </div>
                        <textarea
                            id={`${prefix}-details`}
                            aria-label="대형 설치 작품 특이사항"
                            rows={2}
                            value={art.details || ''}
                            onChange={(e) => onUpdate(art.id, 'details', e.target.value)}
                            placeholder="작품 구성, 설치 현장 특이사항 (예: 3단 분해형 철재 조형물, 전시장 출입문 높이 2.4m 확인 필요 등)"
                            className="w-full bg-white border border-amber-200 rounded-xl p-2.5 text-xs sm:text-sm text-gray-800 placeholder-gray-500 focus:ring-1 focus:ring-[#C5A059] focus:outline-none"
                        />
                    </div>
                )}

                {/* 작품별 참고 사진 첨부 (선택 사항 · WebP 자동 압축) */}
                <div className="pt-3 border-t border-gray-200/80 space-y-2.5">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                        <div>
                            <span className="text-xs font-bold text-gray-700 block">
                                작품 사진 첨부 <span className="text-gray-500 font-medium">(선택 사항 · 최대 3장)</span>
                            </span>
                            <span className="text-[11px] text-gray-500">
                                사진을 올려주시면 액자·포장·설치 견적이 더욱 정확해집니다. (WebP 자동 경량 압축)
                            </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {photos.length < 3 ? (
                                <>
                                    <label
                                        className={`group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#121212] hover:bg-[#C5A059] hover:text-[#121212] text-white text-xs font-bold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                                            uploading ? 'opacity-60 pointer-events-none' : ''
                                        }`}
                                        title="모바일에서 카메라를 바로 실행해 촬영하며 WebP로 자동 압축됩니다"
                                    >
                                        <Camera className="w-3.5 h-3.5 text-[#C5A059] group-hover:text-[#121212] transition-colors" />
                                        {uploading ? uploadProgressText || '압축 중...' : '사진 촬영'}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            capture="environment"
                                            disabled={uploading}
                                            onChange={handleUploadArtworkPhotos}
                                            className="sr-only"
                                        />
                                    </label>
                                    <label
                                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-gray-300 hover:border-[#C5A059] text-[#121212] text-xs font-bold cursor-pointer transition-colors focus-within:ring-2 focus-within:ring-[#8C6D2E] focus-within:ring-offset-2 ${
                                            uploading ? 'opacity-60 pointer-events-none' : ''
                                        }`}
                                        title="기기에 저장된 작품 사진을 선택하며 WebP로 자동 압축됩니다"
                                    >
                                        <ImagePlus className="w-3.5 h-3.5 text-[#C5A059]" />
                                        파일 선택 ({photos.length}/3)
                                        <input
                                            type="file"
                                            accept="image/*"
                                            multiple
                                            disabled={uploading}
                                            onChange={handleUploadArtworkPhotos}
                                            className="sr-only"
                                        />
                                    </label>
                                </>
                            ) : (
                                <span className="inline-flex items-center px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-700">
                                    사진 첨부 완료 (3/3)
                                </span>
                            )}
                        </div>
                    </div>

                    {uploadError && (
                        <p role="alert" className="text-xs font-bold text-red-600">
                            {uploadError}
                        </p>
                    )}

                    {photos.length > 0 && (
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                            {photos.map((url, idx) => (
                                <div
                                    key={`${url}-${idx}`}
                                    className="relative rounded-xl overflow-hidden border border-gray-200 bg-white"
                                >
                                    {/* eslint-disable-next-line @next/next/no-img-element */}
                                    <img
                                        src={url}
                                        alt={`${art.title || `작품 ${index + 1}`} 첨부 사진 ${idx + 1}`}
                                        className="w-full h-16 object-cover"
                                    />
                                    {sizeMap[url] && (
                                        <span className="absolute bottom-1 left-1 px-1 py-0.5 rounded bg-black/70 text-[9px] font-mono text-white">
                                            WebP·{sizeMap[url]}KB
                                        </span>
                                    )}
                                    <button
                                        type="button"
                                        aria-label="작품 사진 삭제"
                                        onClick={() => handleRemovePhoto(idx)}
                                        className="absolute top-1 right-1 p-1.5 rounded-full bg-black/75 text-white hover:bg-red-600 transition-colors"
                                    >
                                        <Trash2 className="w-3.5 h-3.5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </motion.div>
    );
}
