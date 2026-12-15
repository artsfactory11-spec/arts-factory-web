export function getSiteBaseUrl(): string {
    return (process.env.NEXT_PUBLIC_BASE_URL || 'https://artsfactory.co.kr').replace(/\/+$/, '');
}

/**
 * Safely serializes JSON-LD object for inline <script type="application/ld+json">
 * Escapes '<' to prevent script tag breakout XSS.
 */
export function safeJsonLd(data: Record<string, unknown>): string {
    return JSON.stringify(data).replace(/</g, '\\u003c');
}
