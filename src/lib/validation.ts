import { isValidObjectId, sanitizeSafeUrl } from './auth-guards';

export type ValidationResult<T> =
    | { ok: true; data: T }
    | { ok: false; error: string };

export type FieldValidator<T> = (raw: unknown, fieldName: string) => ValidationResult<T>;

export function vString(options?: {
    required?: boolean;
    min?: number;
    max?: number;
    label?: string;
}): FieldValidator<string> {
    return (raw, fieldName) => {
        const label = options?.label || fieldName;
        if (raw === undefined || raw === null || raw === '') {
            if (options?.required) {
                return { ok: false, error: `${label}을(를) 입력해 주세요.` };
            }
            return { ok: true, data: '' };
        }
        if (typeof raw !== 'string') {
            return { ok: false, error: `${label} 형식이 올바르지 않습니다.` };
        }
        const trimmed = raw.trim();
        if (options?.required && trimmed.length === 0) {
            return { ok: false, error: `${label}을(를) 입력해 주세요.` };
        }
        if (options?.min && trimmed.length < options.min) {
            return { ok: false, error: `${label}은(는) 최소 ${options.min}자 이상이어야 합니다.` };
        }
        const maxLen = options?.max ?? 2000;
        return { ok: true, data: trimmed.slice(0, maxLen) };
    };
}

export function vEmail(options?: { required?: boolean; label?: string }): FieldValidator<string> {
    const base = vString({ required: options?.required, max: 200, label: options?.label || '이메일' });
    const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    return (raw, fieldName) => {
        const res = base(raw, fieldName);
        if (!res.ok || !res.data) return res;
        const normalized = res.data.toLowerCase();
        if (!emailRe.test(normalized)) {
            return { ok: false, error: '올바른 이메일 형식이 아닙니다.' };
        }
        return { ok: true, data: normalized };
    };
}

export function vNumber(options?: {
    required?: boolean;
    min?: number;
    max?: number;
    label?: string;
}): FieldValidator<number> {
    return (raw, fieldName) => {
        const label = options?.label || fieldName;
        if (raw === undefined || raw === null || raw === '') {
            if (options?.required) return { ok: false, error: `${label}을(를) 입력해 주세요.` };
            return { ok: true, data: 0 };
        }
        const n = typeof raw === 'number' ? raw : Number(String(raw).replace(/,/g, '').trim());
        if (!Number.isFinite(n)) {
            return { ok: false, error: `${label}은(는) 숫자여야 합니다.` };
        }
        if (options?.min !== undefined && n < options.min) {
            return { ok: false, error: `${label}은(는) ${options.min} 이상이어야 합니다.` };
        }
        if (options?.max !== undefined && n > options.max) {
            return { ok: false, error: `${label}은(는) ${options.max} 이하여야 합니다.` };
        }
        return { ok: true, data: n };
    };
}

export function vEnum<const T extends readonly string[]>(
    allowed: T,
    options?: { required?: boolean; defaultValue?: T[number]; label?: string }
): FieldValidator<T[number]> {
    return (raw, fieldName) => {
        const label = options?.label || fieldName;
        if ((raw === undefined || raw === null || raw === '') && options?.defaultValue !== undefined) {
            return { ok: true, data: options.defaultValue };
        }
        if (typeof raw !== 'string' || !allowed.includes(raw)) {
            return { ok: false, error: `유효하지 않은 ${label} 값입니다.` };
        }
        return { ok: true, data: raw as T[number] };
    };
}

export function vObjectId(options?: { required?: boolean; label?: string }): FieldValidator<string | undefined> {
    return (raw, fieldName) => {
        const label = options?.label || fieldName;
        if (raw === undefined || raw === null || raw === '') {
            if (options?.required) return { ok: false, error: `${label}이(가) 필요합니다.` };
            return { ok: true, data: undefined };
        }
        if (!isValidObjectId(raw)) {
            return { ok: false, error: `유효하지 않은 ${label} 형식입니다.` };
        }
        return { ok: true, data: raw };
    };
}

export function vUrl(options?: { required?: boolean; label?: string }): FieldValidator<string | undefined> {
    return (raw, fieldName) => {
        const label = options?.label || fieldName;
        if (raw === undefined || raw === null || raw === '') {
            if (options?.required) return { ok: false, error: `${label}을(를) 입력해 주세요.` };
            return { ok: true, data: undefined };
        }
        const safe = sanitizeSafeUrl(raw);
        if (safe === undefined) {
            return { ok: false, error: `유효하지 않은 ${label} 주소입니다.` };
        }
        return { ok: true, data: safe };
    };
}

export function vBoolean(defaultValue = false): FieldValidator<boolean> {
    return (raw) => ({
        ok: true,
        data: raw === undefined ? defaultValue : Boolean(raw),
    });
}

export function validateSchema<S extends Record<string, FieldValidator<unknown>>>(
    input: unknown,
    schema: S
): ValidationResult<{ [K in keyof S]: S[K] extends FieldValidator<infer R> ? R : never }> {
    if (!input || typeof input !== 'object' || Array.isArray(input)) {
        return { ok: false, error: '요청 데이터 형식이 올바르지 않습니다.' };
    }
    const record = input as Record<string, unknown>;
    const out: Record<string, unknown> = {};

    for (const key of Object.keys(schema)) {
        const res = schema[key](record[key], key);
        if (!res.ok) return res;
        out[key] = res.data;
    }

    return {
        ok: true,
        data: out as { [K in keyof S]: S[K] extends FieldValidator<infer R> ? R : never },
    };
}
