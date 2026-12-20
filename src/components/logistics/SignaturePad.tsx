'use client';

import React, { useEffect, useRef, useState } from 'react';
import { Keyboard, PenTool, RotateCcw } from 'lucide-react';

interface SignaturePadProps {
    onSign: (dataUrl: string | null) => void;
    disabled?: boolean;
}

export default function SignaturePad({ onSign, disabled = false }: SignaturePadProps) {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const isDrawingRef = useRef(false);
    const [mode, setMode] = useState<'draw' | 'type'>('draw');
    const [typedName, setTypedName] = useState('');
    const [isEmpty, setIsEmpty] = useState(true);
    const isEmptyRef = useRef(true);

    useEffect(() => {
        if (mode !== 'draw') return;
        const canvas = canvasRef.current;
        if (!canvas) return;

        const syncCanvasSize = () => {
            const rect = canvas.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, 2);
            const nextW = Math.max(1, Math.floor(rect.width * dpr));
            const nextH = Math.max(1, Math.floor(rect.height * dpr));

            if (canvas.width === nextW && canvas.height === nextH) return;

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
    }, [mode]);

    const renderTypedSignature = (name: string) => {
        const trimmed = name.trim();
        if (!trimmed) {
            isEmptyRef.current = true;
            setIsEmpty(true);
            onSign(null);
            return;
        }
        const off = document.createElement('canvas');
        off.width = 640;
        off.height = 200;
        const ctx = off.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, off.width, off.height);
        ctx.fillStyle = '#121212';
        ctx.font = 'italic 64px "Noto Serif KR", "Cormorant Garamond", Georgia, serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(trimmed, off.width / 2, off.height / 2);
        isEmptyRef.current = false;
        setIsEmpty(false);
        onSign(off.toDataURL('image/png'));
    };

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
        if (mode === 'draw') {
            const canvas = canvasRef.current;
            const ctx = canvas?.getContext('2d');
            if (canvas && ctx) {
                ctx.save();
                ctx.setTransform(1, 0, 0, 1, 0, 0);
                ctx.clearRect(0, 0, canvas.width, canvas.height);
                ctx.restore();
            }
        } else {
            setTypedName('');
        }
        isEmptyRef.current = true;
        setIsEmpty(true);
        onSign(null);
    };

    const switchMode = (nextMode: 'draw' | 'type') => {
        if (disabled || nextMode === mode) return;
        setMode(nextMode);
        setTypedName('');
        isEmptyRef.current = true;
        setIsEmpty(true);
        onSign(null);
    };

    return (
        <div className="space-y-2.5">
            <div className="flex items-center gap-1.5" role="tablist" aria-label="서명 입력 방식">
                <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'draw'}
                    disabled={disabled}
                    onClick={() => switchMode('draw')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        mode === 'draw'
                            ? 'bg-[#121212] text-white border-[#121212]'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-black'
                    }`}
                >
                    <PenTool className="w-3.5 h-3.5" />
                    직접 서명
                </button>
                <button
                    type="button"
                    role="tab"
                    aria-selected={mode === 'type'}
                    disabled={disabled}
                    onClick={() => switchMode('type')}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors ${
                        mode === 'type'
                            ? 'bg-[#121212] text-white border-[#121212]'
                            : 'bg-white text-gray-700 border-gray-200 hover:border-black'
                    }`}
                >
                    <Keyboard className="w-3.5 h-3.5" />
                    키보드 서명
                </button>
            </div>

            {mode === 'draw' ? (
                <div className="relative rounded-2xl border-2 border-dashed border-gray-300 bg-white overflow-hidden">
                    {isEmpty && (
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-xs sm:text-sm font-medium text-gray-500 px-4 text-center">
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
            ) : (
                <div className="space-y-3 rounded-2xl border-2 border-dashed border-gray-300 bg-white p-4">
                    <div>
                        <label htmlFor="typed-signature-input" className="block text-xs font-bold text-gray-700 mb-1.5">
                            서명할 성함 입력 (키보드 서명)
                        </label>
                        <input
                            id="typed-signature-input"
                            type="text"
                            autoComplete="name"
                            disabled={disabled}
                            value={typedName}
                            onChange={(e) => {
                                const val = e.target.value;
                                setTypedName(val);
                                renderTypedSignature(val);
                            }}
                            placeholder="예: 홍길동"
                            className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 text-sm focus:border-black outline-none"
                        />
                    </div>
                    <div className="h-[100px] rounded-xl bg-gray-50 border border-gray-200 flex items-center justify-center overflow-hidden px-4">
                        {typedName.trim() ? (
                            <span className="font-serif italic text-4xl sm:text-5xl text-[#121212] truncate">
                                {typedName.trim()}
                            </span>
                        ) : (
                            <span className="text-xs text-gray-500">성함을 입력하면 서명 미리보기가 표시됩니다</span>
                        )}
                    </div>
                </div>
            )}

            <div className="flex justify-end">
                <button
                    type="button"
                    disabled={disabled || isEmpty}
                    onClick={handleClear}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-gray-200 text-xs font-bold text-gray-700 hover:bg-gray-100 disabled:opacity-40 transition-colors"
                >
                    <RotateCcw className="w-3.5 h-3.5" />
                    지우기 / 다시 서명
                </button>
            </div>
        </div>
    );
}
