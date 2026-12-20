'use client';

import { useState } from 'react';
import { Copy, Check } from 'lucide-react';
import { copyText } from '@/lib/clipboard';

export default function CopyAccountButton({ text }: { text: string }) {
    const [copied, setCopied] = useState(false);

    const handleCopy = async () => {
        const ok = await copyText(text);
        if (ok) {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        }
    };

    return (
        <button
            type="button"
            onClick={handleCopy}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white/10 hover:bg-accent hover:text-charcoal text-gray-200 text-[11px] font-bold transition-colors"
            title="계좌번호 복사"
            aria-label="계좌번호 복사"
        >
            {copied ? (
                <>
                    <Check className="w-3 h-3" />
                    복사됨
                </>
            ) : (
                <>
                    <Copy className="w-3 h-3" />
                    복사
                </>
            )}
        </button>
    );
}
