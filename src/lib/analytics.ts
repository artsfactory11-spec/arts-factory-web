declare global {
    interface Window {
        gtag?: (command: 'event' | 'config' | 'js', action: string | Date, params?: Record<string, unknown>) => void;
    }
}

export function trackGaEvent(eventName: string, params?: Record<string, unknown>) {
    if (typeof window === 'undefined') return;
    try {
        if (typeof window.gtag === 'function') {
            window.gtag('event', eventName, params || {});
        }
    } catch {
        // ignore analytics failures
    }
}
