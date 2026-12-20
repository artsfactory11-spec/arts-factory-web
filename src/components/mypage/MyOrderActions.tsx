'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { Copy, Check, XCircle, Loader2 } from 'lucide-react';
import { cancelMyPendingOrder } from '@/app/actions/order';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import { copyText } from '@/lib/clipboard';

export default function MyOrderActions({
    orderId,
    bankInfo,
    depositorName,
}: {
    orderId: string;
    bankInfo?: { bankName?: string; accountNumber?: string; accountHolder?: string };
    depositorName?: string;
}) {
    const router = useRouter();
    const confirm = useConfirm();
    const toast = useToast();
    const [copied, setCopied] = useState(false);
    const [cancelling, setCancelling] = useState(false);

    const handleCopy = async () => {
        if (!bankInfo?.accountNumber) return;
        const ok = await copyText(bankInfo.accountNumber);
        if (ok) {
            setCopied(true);
            toast.success('입금 계좌번호가 복사되었습니다.');
            setTimeout(() => setCopied(false), 2000);
        } else {
            toast.error('복사에 실패했습니다. 길게 눌러 복사해 주세요.');
        }
    };

    const handleCancel = async () => {
        const ok = await confirm({
            title: '주문 취소',
            message: '입금 대기 중인 이 주문을 취소하시겠습니까?',
            confirmText: '주문 취소',
            danger: true,
        });
        if (!ok) return;

        setCancelling(true);
        const res = await cancelMyPendingOrder(orderId);
        if (res.success) {
            toast.success('주문이 취소되었습니다.');
            router.refresh();
        } else {
            toast.error(res.error || '주문 취소에 실패했습니다.');
        }
        setCancelling(false);
    };

    return (
        <div className="mt-4 pt-4 border-t border-gray-100 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-blue-50/60 p-4 rounded-xl border border-blue-100">
            <div className="text-xs text-blue-950 space-y-1">
                <p className="font-bold text-blue-800">입금 계좌 안내 (입금 확인 대기 중)</p>
                {bankInfo?.accountNumber ? (
                    <p className="font-medium">
                        {bankInfo.bankName} <strong className="font-mono">{bankInfo.accountNumber}</strong> (예금주: {bankInfo.accountHolder})
                        {depositorName ? ` · 입금자명: ${depositorName}` : ''}
                    </p>
                ) : (
                    <p>고객센터(062-224-0801)로 입금 계좌를 확인해 주세요.</p>
                )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
                {bankInfo?.accountNumber && (
                    <button
                        type="button"
                        onClick={handleCopy}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-blue-200 text-blue-900 text-xs font-bold hover:bg-blue-100 transition-colors"
                    >
                        {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                        {copied ? '복사됨' : '계좌 복사'}
                    </button>
                )}
                <button
                    type="button"
                    onClick={handleCancel}
                    disabled={cancelling}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-red-200 text-red-600 text-xs font-bold hover:bg-red-50 transition-colors disabled:opacity-50"
                >
                    {cancelling ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <XCircle className="w-3.5 h-3.5" />}
                    주문 취소
                </button>
            </div>
        </div>
    );
}
