'use client';

import { useState } from 'react';
import { Search, Loader2 } from 'lucide-react';
import { useToast } from '@/components/common/UIProvider';

interface DaumPostcodeData {
    zonecode: string;
    roadAddress: string;
    jibunAddress: string;
    buildingName?: string;
}

declare global {
    interface Window {
        daum?: {
            Postcode: new (opts: {
                oncomplete: (data: DaumPostcodeData) => void;
            }) => { open: () => void };
        };
    }
}

let postcodeScriptPromise: Promise<void> | null = null;

function loadDaumPostcodeScript(): Promise<void> {
    if (typeof window === 'undefined') return Promise.reject(new Error('브라우저 환경이 아닙니다.'));
    if (window.daum?.Postcode) return Promise.resolve();
    if (postcodeScriptPromise) return postcodeScriptPromise;

    postcodeScriptPromise = new Promise<void>((resolve, reject) => {
        const script = document.createElement('script');
        script.src = 'https://t1.daumcdn.net/mapjsapi/bundle/postcode/prod/postcode.v2.js';
        script.async = true;
        script.onload = () => resolve();
        script.onerror = () => {
            postcodeScriptPromise = null;
            reject(new Error('우편번호 검색 스크립트를 불러오지 못했습니다.'));
        };
        document.head.appendChild(script);
    });
    return postcodeScriptPromise;
}

export default function AddressSearchButton({
    onSelect,
    className = '',
}: {
    onSelect: (result: { zipCode: string; address: string }) => void;
    className?: string;
}) {
    const toast = useToast();
    const [loading, setLoading] = useState(false);

    const handleOpen = async () => {
        setLoading(true);
        try {
            await loadDaumPostcodeScript();
            if (!window.daum?.Postcode) throw new Error('우편번호 검색기를 초기화할 수 없습니다.');
            new window.daum.Postcode({
                oncomplete: (data) => {
                    const baseAddr = data.roadAddress || data.jibunAddress || '';
                    const extra = data.buildingName ? ` (${data.buildingName})` : '';
                    onSelect({
                        zipCode: data.zonecode || '',
                        address: `${baseAddr}${extra}`.trim(),
                    });
                },
            }).open();
        } catch (err) {
            console.error(err);
            toast.error('우편번호 검색 창을 열지 못했습니다. 주소를 직접 입력해 주세요.');
        } finally {
            setLoading(false);
        }
    };

    return (
        <button
            type="button"
            onClick={handleOpen}
            disabled={loading}
            className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-charcoal text-white text-xs font-bold hover:bg-accent hover:text-charcoal transition-colors disabled:opacity-50 shrink-0 ${className}`}
        >
            {loading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
            <span>주소 검색</span>
        </button>
    );
}
