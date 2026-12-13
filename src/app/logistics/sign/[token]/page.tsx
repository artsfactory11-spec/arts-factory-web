export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { getLogisticsQuoteBySignToken } from '@/app/actions/logistics';
import LogisticsSignClient from '@/components/logistics/LogisticsSignClient';

export const metadata: Metadata = {
    title: '비대면 아트물류 전자계약 서명',
    robots: {
        index: false,
        follow: false,
    },
};

export default async function LogisticsSignPage({
    params,
}: {
    params: Promise<{ token: string }>;
}) {
    const { token } = await params;
    const res = await getLogisticsQuoteBySignToken(token);

    if (!res.success || !res.quote) {
        return (
            <main className="min-h-screen bg-[#F4F1EE] flex items-center justify-center p-6">
                <div className="bg-white rounded-3xl p-10 max-w-md w-full text-center border border-gray-200 shadow-sm space-y-4">
                    <h1 className="text-xl font-black text-black">전자계약서를 찾을 수 없습니다</h1>
                    <p className="text-sm text-gray-600 leading-relaxed">
                        {res.error || '만료되었거나 유효하지 않은 전자계약 링크입니다. 담당자에게 새 링크를 요청해 주세요.'}
                    </p>
                    <div className="pt-2">
                        <Link
                            href="/logistics"
                            className="inline-block px-6 py-3 rounded-full bg-[#121212] text-white text-xs font-bold hover:bg-[#C5A059] hover:text-[#121212] transition-colors"
                        >
                            아트물류 안내로 이동
                        </Link>
                    </div>
                </div>
            </main>
        );
    }

    return <LogisticsSignClient initialQuote={res.quote} settings={res.settings} />;
}
