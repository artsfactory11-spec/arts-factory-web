export interface StatusMetaItem {
    label: string;
    badgeClass: string;
}

export const ORDER_STATUS_META: Record<string, StatusMetaItem> = {
    pending_deposit: {
        label: '입금 대기',
        badgeClass: 'bg-amber-100 text-amber-900',
    },
    paid: {
        label: '결제 완료',
        badgeClass: 'bg-emerald-100 text-emerald-900',
    },
    shipping: {
        label: '배송 중',
        badgeClass: 'bg-sky-100 text-sky-900',
    },
    completed: {
        label: '배송 완료',
        badgeClass: 'bg-emerald-100 text-emerald-900',
    },
    cancelled: {
        label: '취소됨',
        badgeClass: 'bg-red-100 text-red-800',
    },
};

export const LOGISTICS_STATUS_META: Record<string, StatusMetaItem> = {
    pending: {
        label: '접수 대기',
        badgeClass: 'bg-amber-100 text-amber-900',
    },
    reviewing: {
        label: '검토·실사 중',
        badgeClass: 'bg-sky-100 text-sky-900',
    },
    quoted: {
        label: '상세 견적 안내 완료',
        badgeClass: 'bg-indigo-100 text-indigo-900',
    },
    confirmed: {
        label: '배차·계약 확정',
        badgeClass: 'bg-emerald-100 text-emerald-900',
    },
    in_transit: {
        label: '운송·설치 진행 중',
        badgeClass: 'bg-purple-100 text-purple-900',
    },
    completed: {
        label: '운송·설치 완료',
        badgeClass: 'bg-gray-100 text-gray-800',
    },
    cancelled: {
        label: '취소됨',
        badgeClass: 'bg-red-100 text-red-800',
    },
};
