'use client';

import React, { useState } from 'react';

interface CurrencyInputProps {
    id?: string;
    value: number;
    onChange: (val: number) => void;
    allowNegative?: boolean;
    placeholder?: string;
    className?: string;
    disabled?: boolean;
    'aria-label'?: string;
}

/**
 * 천단위 콤마(,)가 실시간으로 적용되는 정수 금액 입력 컴포넌트.
 * 포커스 중 전체 삭제("")나 음수 기호("-") 입력도 자연스럽게 유지되며,
 * 복사·붙여넣기("1,250,000원" 등)에서도 숫자만 안전하게 추출합니다.
 */
export default function CurrencyInput({
    id,
    value,
    onChange,
    allowNegative = false,
    placeholder,
    className,
    disabled,
    'aria-label': ariaLabel,
}: CurrencyInputProps) {
    const [focused, setFocused] = useState(false);
    const [draft, setDraft] = useState<string | null>(null);

    const formattedValue = Number.isFinite(value) ? Math.trunc(value).toLocaleString('ko-KR') : '0';
    const displayValue = focused && draft !== null ? draft : formattedValue;

    const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const raw = e.target.value;
        const trimmed = raw.trim();

        if (trimmed === '') {
            setDraft('');
            onChange(0);
            return;
        }

        if (allowNegative && trimmed === '-') {
            setDraft('-');
            onChange(0);
            return;
        }

        const isNeg = allowNegative && trimmed.startsWith('-');
        const digits = trimmed.replace(/[^0-9]/g, '');

        if (!digits) {
            setDraft(isNeg ? '-' : '');
            onChange(0);
            return;
        }

        const parsed = parseInt(digits, 10);
        if (!Number.isFinite(parsed)) return;

        const signed = isNeg ? -parsed : parsed;
        setDraft(signed.toLocaleString('ko-KR'));
        onChange(signed);
    };

    return (
        <input
            id={id}
            type="text"
            inputMode={allowNegative ? 'text' : 'numeric'}
            value={displayValue}
            disabled={disabled}
            placeholder={placeholder}
            aria-label={ariaLabel}
            onFocus={() => {
                setFocused(true);
                setDraft(formattedValue);
            }}
            onBlur={() => {
                setFocused(false);
                setDraft(null);
            }}
            onChange={handleChange}
            className={className}
        />
    );
}
