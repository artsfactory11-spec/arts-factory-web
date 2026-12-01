interface RateLimitEntry {
    count: number;
    resetAt: number;
}

const store = new Map<string, RateLimitEntry>();

/**
 * 경량 슬라이딩/고정 윈도우 Rate Limiter (브루트포스 및 스팸 방어)
 */
export function checkRateLimit(
    key: string,
    maxRequests: number,
    windowMs: number
): { allowed: boolean; retryAfterSec: number } {
    const now = Date.now();
    const existing = store.get(key);

    // 메모리 누수 방지를 위한 주기적 만료 정리
    if (store.size > 5000) {
        for (const [k, entry] of store.entries()) {
            if (entry.resetAt <= now) store.delete(k);
        }
    }

    if (!existing || existing.resetAt <= now) {
        store.set(key, { count: 1, resetAt: now + windowMs });
        return { allowed: true, retryAfterSec: 0 };
    }

    if (existing.count >= maxRequests) {
        return {
            allowed: false,
            retryAfterSec: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)),
        };
    }

    existing.count += 1;
    store.set(key, existing);
    return { allowed: true, retryAfterSec: 0 };
}
