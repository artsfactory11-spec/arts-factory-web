'use client';

import { useEffect } from 'react';

let lockCount = 0;
let savedOverflow = '';

/**
 * 참조 카운트 기반 바디 스크롤 잠금 훅.
 * 중첩 모달(예: 견적 모달 위 Confirm 다이얼로그) 환경에서도 모든 모달이 닫힐 때만 원래 overflow 값을 복원합니다.
 */
export function useBodyScrollLock(locked: boolean) {
    useEffect(() => {
        if (!locked || typeof document === 'undefined') return;

        if (lockCount === 0) {
            savedOverflow = document.body.style.overflow;
            document.body.style.overflow = 'hidden';
        }
        lockCount += 1;

        return () => {
            lockCount = Math.max(0, lockCount - 1);
            if (lockCount === 0) {
                document.body.style.overflow = savedOverflow;
                savedOverflow = '';
            }
        };
    }, [locked]);
}
