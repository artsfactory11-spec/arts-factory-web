'use client';

import React, { useEffect, useRef, useState } from 'react';
import { RotateCcw } from 'lucide-react';

interface SignaturePadProps {
    onSign: (dataUrl: string | null) => void;
    disabled?: boolean;
}

export default function SignaturePad({ onSign, disabled = false }: SignaturePadProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isDrawingRef = useRef(false);
    const [isEmpty, setIsEmpty] = useState(true);
    const isEmptyRef = useRef(true);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const syncCanvasSize = () => {
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const nextW = Math.max(1, Math.floor(rect.width * dpr));
            const nextH = Math.max(1, Math.floor(rect.height * dpr));

            if (canvas.width === nextW && canvas.height === nextH) return;

            // 기존 서명이 있으면 화면 회전/리사이즈 시 백업 후 복원
            const prevDataUrl = !isEmptyRef.current && canvas.width > 0 && canvas.height > 0
                ? canvas.toDataURL('image/png')
                : null;

            canvas.width = nextW;
            canvas.height = nextH;

            const ctx = canvas.getContext('2d');
            if (ctx) {
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                ctx.lineWidth = 2.5;
                ctx.strokeStyle = '#121212';

                if (prevDataUrl) {
                    const img = new Image();
                    img.onload = () => {
                        ctx.drawImage(img, 0, 0, rect.width, rect.height);
                    };
                    img.src = prevDataUrl;
                }
            }
        };

        syncCanvasSize();
        const observer = new ResizeObserver(() => syncCanvasSize());
        observer.observe(canvas);
        return () => observer.disconnect();
    }, []);

    const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        return {
            x: e.clientX - rect.left,
            y: e.clientY - rect.top,
        };
    };

    const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (disabled) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        const coords = getCoords(e);
        if (!coords) return;
        const ctx = canvasRef.current?.getContext('2d');
        if (!ctx) return;
        isDrawingRef.current = true;
        ctx.beginPath();
        ctx.moveTo(coords.x, coords.y);
    };

    const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
        if (!isDrawingRef.current || disabled) return;
        const coords = getCoords(e);
        if (!coords) return;
        const ctx = canvasRef.current?.getContext('2d');
        if (!ctx) return;
        ctx.lineTo(coords.x, coords.y);
        ctx.stroke();
        if (isEmptyRef.current) {
            isEmptyRef.current = false;
            setIsEmpty(false);
        }
    };

    const handlePointerUp = () => {
        if (!isDrawingRef.current) return;
        isDrawingRef.current = false;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        ctx?.closePath();
        if (canvas && !isEmptyRef.current) {
            onSign(canvas.toDataURL('image/png'));
        }
    };

    const handleClear = () => {
        if (disabled) return;
        const canvas = canvasRef.current;
        const ctx = canvas?.getContext('2d');
        if (canvas && ctx) {
            ctx.save();
            ctx.setTransform(1, 0, 0, 1, 0, 0);
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.restore();
        }
        isEmptyRef.current = true;
        setIsEmpty(true);
        onSign(null);
    };

    return (
        <div className="space-y-2.5">
            <div className="relative rounded-2xl border-2 border-dashed border-gray-300 bg-white overflow-hidden">
                {isEmpty && (
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs sm:text-sm font-medium text-gray-400">
                        여기에 마우스 또는 손가락으로 정자 서명해 주세요
                    </div>
                )}
                <canvas
                    ref={canvasRef}
                    onPointerDown={handlePointerDown}
                    onPointerMove={handlePointerMove}
                    onPointerUp={handlePointerUp}
                    onPointerCancel={handlePointerUp}
                    aria-label="고객 자필 서명 입력 영역"
                    className={`w-full h-[180px] touch-none ${
                        disabled ? 'cursor-not-allowed bg-gray-50' : 'cursor-crosshair'
                    }`}
                />
            </div>
            <div className="flex justify-end">
                <button
                    type="button"
                    disabled={disabled || isEmpty}
                    onClick={handleClear}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-40 transition-colors"
                >
                    <RotateCcw className="w-3.5 h-3.5" />
                    지우기 / 다시 서명
                </button>
            </div>
        </div>
    );
}
