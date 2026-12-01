'use client';

import { useEffect } from 'react';

/**
 * 작품 이미지 보호 컴포넌트
 * - 텍스트 선택/복사(입금 계좌번호, 연락처, 관리자 데이터 등)는 방해하지 않고
 *   이미지(<img>) 요소에 대한 우클릭 및 드래그 저장만 선택적으로 방지합니다.
 */
export default function ImageProtection() {
    useEffect(() => {
        const isImageTarget = (target: EventTarget | null): boolean => {
            if (!(target instanceof HTMLElement)) return false;
            return target.tagName === 'IMG' || Boolean(target.closest('img'));
        };

        const handleContextMenu = (e: MouseEvent) => {
            if (isImageTarget(e.target)) {
                e.preventDefault();
            }
        };

        const handleDragStart = (e: DragEvent) => {
            if (isImageTarget(e.target)) {
                e.preventDefault();
            }
        };

        document.addEventListener('contextmenu', handleContextMenu);
        document.addEventListener('dragstart', handleDragStart);

        return () => {
            document.removeEventListener('contextmenu', handleContextMenu);
            document.removeEventListener('dragstart', handleDragStart);
        };
    }, []);

    return (
        <style
            dangerouslySetInnerHTML={{
                __html: `
            img {
                -webkit-touch-callout: none;
                -webkit-user-drag: none;
                user-select: none;
            }
            `,
            }}
        />
    );
}
