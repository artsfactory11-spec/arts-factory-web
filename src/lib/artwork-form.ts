export const ARTWORK_CATEGORIES = [
    '회화',
    '판화 및 에디션',
    '드로잉 및 스케치',
    '사진',
    '조각 및 설치',
    '디지털 아트',
    '기타',
] as const;

export const ARTWORK_STYLES = [
    '추상',
    '구상/재현',
    '팝 아트',
    '미니멀리즘',
    '인상주의',
    '초현실주의',
    '기타',
] as const;

export const ARTWORK_SUBJECTS = [
    '풍경',
    '인물',
    '정물',
    '동물',
    '기하학',
    '일상/사회',
    '기타',
] as const;

export const ARTWORK_SPACES = [
    '거실용',
    '침실용',
    '아이방',
    '사무실/카페',
] as const;

export function formatPriceInput(value: string): string {
    const numeric = value.replace(/[^0-9]/g, '');
    return numeric ? Number(numeric).toLocaleString() : '';
}

export function parsePriceInput(value: string | number | undefined): number {
    if (value === undefined || value === null || value === '') return 0;
    const parsed = Number(String(value).replace(/,/g, '').trim());
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
}
