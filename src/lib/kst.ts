/**
 * KST (Asia/Seoul, UTC+9) date utilities for consistent date bucketing
 * across Vercel UTC serverless runtimes and browser environments.
 */

export function getKstYmd(date: Date = new Date()): string {
    return new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Seoul',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    }).format(date);
}

export function getKstYmdCompact(date: Date = new Date()): string {
    return getKstYmd(date).replace(/-/g, '');
}

export function getKstMonthKey(date: Date = new Date()): string {
    return getKstYmd(date).slice(0, 7);
}

export function getKstMonthStartUtc(date: Date = new Date()): Date {
    const ym = getKstMonthKey(date);
    return new Date(`${ym}-01T00:00:00+09:00`);
}

export function getKstDayStartUtc(daysAgo = 0, date: Date = new Date()): Date {
    const todayYmd = getKstYmd(date);
    const todayStart = new Date(`${todayYmd}T00:00:00+09:00`);
    return new Date(todayStart.getTime() - daysAgo * 24 * 60 * 60 * 1000);
}

/**
 * Counts inclusive calendar months between two YYYY-MM strings (e.g. '2026-01'..'2026-03' => 3).
 */
export function countInclusiveCalendarMonths(startYm: string, endYm: string): number {
    if (!/^\d{4}-\d{2}$/.test(startYm) || !/^\d{4}-\d{2}$/.test(endYm)) return 0;
    const [sy, sm] = startYm.split('-').map(Number);
    const [ey, em] = endYm.split('-').map(Number);
    const diff = (ey - sy) * 12 + (em - sm) + 1;
    return Math.max(1, diff);
}
