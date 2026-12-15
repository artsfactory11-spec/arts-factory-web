'use client';

import React from 'react';
import { createPortal } from 'react-dom';
import { ExternalLink, X } from 'lucide-react';
import { useFocusTrap } from '@/hooks/useFocusTrap';

export interface PreviewPhotoItem {
    url: string;
    caption?: string;
    categoryLabel?: string;
    uploadedBy?: string;
    uploadedAt?: string;
}

interface LogisticsPhotoLightboxModalProps {
    photo: PreviewPhotoItem | null;
    onClose: () => void;
}

export default function LogisticsPhotoLightboxModal({
    photo,
    onClose,
}: LogisticsPhotoLightboxModalProps) {
    const dialogRef = useFocusTrap<HTMLDivElement>(Boolean(photo), onClose);

    if (!photo || typeof document === 'undefined') return null;

    return createPortal(
        <div
            onClick={onClose}
            className="fixed inset-0 z-[130] bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 sm:p-8"
        >
            <div
                ref={dialogRef}
                tabIndex={-1}
                role="dialog"
                aria-modal="true"
                aria-label="첨부 사진 크게 보기"
                onClick={(e) => e.stopPropagation()}
                className="relative max-w-4xl w-full bg-[#121212] rounded-3xl overflow-hidden border border-white/15 shadow-2xl"
            >
                <div className="flex items-center justify-between gap-3 px-5 py-3.5 border-b border-white/10 text-white">
                    <div className="flex flex-wrap items-center gap-2 min-w-0">
                        {photo.categoryLabel && (
                            <span className="px-2.5 py-0.5 rounded-full bg-[#C5A059] text-black text-[11px] font-black shrink-0">
                                {photo.categoryLabel}
                            </span>
                        )}
                        <span className="text-xs sm:text-sm font-bold truncate">
                            {photo.caption || '첨부 사진'}
                        </span>
                        {photo.uploadedBy && (
                            <span className="text-[11px] text-gray-400 shrink-0">
                                · {photo.uploadedBy}
                                {photo.uploadedAt
                                    ? ` (${new Date(photo.uploadedAt).toLocaleDateString('ko-KR')})`
                                    : ''}
                            </span>
                        )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                        <a
                            href={photo.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white transition-colors"
                        >
                            원본 열기
                            <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                        <button
                            type="button"
                            onClick={onClose}
                            aria-label="사진 닫기"
                            className="p-1.5 rounded-full text-gray-300 hover:text-white hover:bg-white/10 transition-colors"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>
                <div className="bg-black flex items-center justify-center p-3 sm:p-5">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                        src={photo.url}
                        alt={photo.caption || '첨부 사진 확대'}
                        className="max-h-[75vh] max-w-full w-auto object-contain rounded-xl"
                    />
                </div>
            </div>
        </div>,
        document.body
    );
}
