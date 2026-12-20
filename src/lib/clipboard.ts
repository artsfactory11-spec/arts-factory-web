/**
 * 카카오톡 인앱 브라우저·구형 WebView에서도 안전하게 동작하는 클립보드 복사 유틸리티.
 * navigator.clipboard.writeText 실패 시 readonly textarea + execCommand('copy') 폴백을 시도합니다.
 */
export async function copyText(text: string): Promise<boolean> {
    if (typeof window === 'undefined' || !text) return false;

    try {
        if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
            await navigator.clipboard.writeText(text);
            return true;
        }
    } catch {
        // 인앱 브라우저 / 비보안 컨텍스트 등에서는 execCommand 폴백 시도
    }

    try {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        textarea.setAttribute('readonly', '');
        textarea.style.position = 'fixed';
        textarea.style.top = '-9999px';
        textarea.style.left = '-9999px';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);

        textarea.focus();
        textarea.select();
        textarea.setSelectionRange(0, text.length);

        const ok = document.execCommand('copy');
        document.body.removeChild(textarea);
        return ok;
    } catch {
        return false;
    }
}

const IN_APP_UA_REGEX = /KAKAOTALK|NAVER|Instagram|FBAN|FBAV|Line/i;

export function isInAppBrowser(): boolean {
    if (typeof navigator === 'undefined') return false;
    return IN_APP_UA_REGEX.test(navigator.userAgent || '');
}

export const IN_APP_PRINT_NOTICE =
    '카카오톡·인앱 브라우저에서는 인쇄/PDF 저장이 제한될 수 있습니다. 우측 상단 ⋮ → 외부 브라우저(Safari/Chrome)로 열어 이용해 주세요.';

export function triggerSafePrint(onInAppNotice?: (message: string) => void): void {
    if (typeof window === 'undefined') return;
    if (isInAppBrowser() && onInAppNotice) {
        onInAppNotice(IN_APP_PRINT_NOTICE);
    }
    window.print();
}
