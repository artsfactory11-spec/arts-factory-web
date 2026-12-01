"use client";

import React, { useEffect, useState } from 'react';
import { getPartnerSalesData } from '@/app/actions/user';
import {
    CreditCard,
    Clock,
    CheckCircle2,
    AlertCircle,
    Package,
    Calendar,
    Wallet,
    Loader2,
} from 'lucide-react';

interface PartnerTransaction {
    id: string;
    artworkTitle: string;
    type: 'purchase' | 'rental';
    buyer: string;
    amount: number;
    date: string;
    status: string;
}

interface SalesSummary {
    totalRevenue: number;
    activeRentals: number;
    totalSalesCount: number;
    pendingSettlement: number;
}

const SalesStatusView = ({ partnerId }: { partnerId: string }) => {
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState('');
    const [summary, setSummary] = useState<SalesSummary>({
        totalRevenue: 0,
        activeRentals: 0,
        totalSalesCount: 0,
        pendingSettlement: 0,
    });
    const [transactions, setTransactions] = useState<PartnerTransaction[]>([]);

    useEffect(() => {
        let active = true;
        const loadSales = async () => {
            const res = await getPartnerSalesData(partnerId);
            if (!active) return;
            if (res.success && res.summary && res.transactions) {
                setSummary(res.summary);
                setTransactions(res.transactions);
            } else {
                setError(res.error || '매출 내역을 불러오지 못했습니다.');
            }
            setLoading(false);
        };
        loadSales();
        return () => {
            active = false;
        };
    }, [partnerId]);

    if (loading) {
        return (
            <div className="w-full h-64 flex flex-col items-center justify-center gap-4">
                <Loader2 className="w-8 h-8 animate-spin text-black" />
                <p className="text-gray-600 text-sm font-medium">실시간 정산 및 거래 내역을 조회하는 중...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {error && (
                <div className="p-4 rounded-2xl bg-red-50 text-red-700 border border-red-100 text-sm font-medium">
                    {error}
                </div>
            )}

            {/* Summary Stats */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <div className="w-10 h-10 bg-green-50 text-green-600 rounded-xl flex items-center justify-center">
                            <Wallet className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-green-700 bg-green-50 px-2.5 py-0.5 rounded-full uppercase">Earnings</span>
                    </div>
                    <p className="text-sm font-medium text-gray-600">누적 확정 매출</p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">{summary.totalRevenue.toLocaleString()}원</h3>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <div className="w-10 h-10 bg-blue-50 text-blue-600 rounded-xl flex items-center justify-center">
                            <Package className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-blue-700 bg-blue-50 px-2.5 py-0.5 rounded-full uppercase">Rentals</span>
                    </div>
                    <p className="text-sm font-medium text-gray-600">진행 중인 렌탈</p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">{summary.activeRentals}건</h3>
                </div>

                <div className="bg-white p-6 rounded-2xl border border-gray-100 shadow-sm">
                    <div className="flex items-center justify-between mb-4">
                        <div className="w-10 h-10 bg-orange-50 text-orange-600 rounded-xl flex items-center justify-center">
                            <Clock className="w-5 h-5" />
                        </div>
                        <span className="text-xs font-bold text-orange-700 bg-orange-50 px-2.5 py-0.5 rounded-full uppercase">Settlement</span>
                    </div>
                    <p className="text-sm font-medium text-gray-600">정산 예정 금액</p>
                    <h3 className="text-2xl font-bold text-gray-900 mt-1">{summary.pendingSettlement.toLocaleString()}원</h3>
                </div>
            </div>

            {/* Transaction List */}
            <div className="bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="px-6 sm:px-8 py-6 border-b border-gray-100 flex items-center justify-between">
                    <h3 className="font-bold text-lg text-gray-900">최근 거래 내역</h3>
                    <span className="text-xs font-bold text-gray-600">총 {summary.totalSalesCount}건</span>
                </div>

                {transactions.length === 0 ? (
                    <div className="py-20 text-center text-gray-600">
                        <Wallet className="w-12 h-12 mx-auto mb-3 opacity-20" />
                        <p className="font-medium text-base">아직 확정된 판매·렌탈 거래 내역이 없습니다.</p>
                        <p className="text-xs text-gray-500 mt-1">작품 주문의 입금이 확인되면 이곳에 자동으로 집계됩니다.</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full text-left">
                            <thead>
                                <tr className="bg-gray-50/50 border-b border-gray-100">
                                    <th className="px-6 sm:px-8 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">구분</th>
                                    <th className="px-6 sm:px-8 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">작품명 / 구매자</th>
                                    <th className="px-6 sm:px-8 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">거래 금액</th>
                                    <th className="px-6 sm:px-8 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">상태</th>
                                    <th className="px-6 sm:px-8 py-4 text-xs font-bold text-gray-600 uppercase tracking-wider">거래 일시</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-50">
                                {transactions.map((tx) => (
                                    <tr key={tx.id} className="hover:bg-gray-50/50 transition-colors">
                                        <td className="px-6 sm:px-8 py-5">
                                            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-bold ${
                                                tx.type === 'purchase' ? 'bg-purple-50 text-purple-700' : 'bg-blue-50 text-blue-700'
                                            }`}>
                                                {tx.type === 'purchase' ? <CreditCard className="w-3 h-3" /> : <Clock className="w-3 h-3" />}
                                                {tx.type === 'purchase' ? '판매' : '렌탈'}
                                            </span>
                                        </td>
                                        <td className="px-6 sm:px-8 py-5">
                                            <div>
                                                <p className="font-bold text-gray-900">{tx.artworkTitle}</p>
                                                <p className="text-xs text-gray-600 mt-1">{tx.buyer}</p>
                                            </div>
                                        </td>
                                        <td className="px-6 sm:px-8 py-5">
                                            <p className="font-bold text-gray-900">{tx.amount.toLocaleString()}원</p>
                                        </td>
                                        <td className="px-6 sm:px-8 py-5">
                                            <div className="flex items-center gap-2">
                                                {tx.status === '정산 완료' ? (
                                                    <CheckCircle2 className="w-4 h-4 text-green-600" />
                                                ) : (
                                                    <Clock className="w-4 h-4 text-orange-500" />
                                                )}
                                                <span className={`text-sm font-medium ${
                                                    tx.status === '정산 완료' ? 'text-green-700' : 'text-orange-700'
                                                }`}>
                                                    {tx.status}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="px-6 sm:px-8 py-5">
                                            <div className="flex items-center gap-2 text-xs text-gray-600">
                                                <Calendar className="w-3.5 h-3.5" />
                                                {tx.date}
                                            </div>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Info Box */}
            <div className="bg-[#fafafa] p-8 rounded-3xl border border-gray-100 flex items-start gap-4">
                <AlertCircle className="w-6 h-6 text-gray-600 mt-0.5 shrink-0" />
                <div>
                    <h4 className="font-bold text-gray-900 mb-2">정산 안내</h4>
                    <p className="text-sm text-gray-700 leading-relaxed">
                        모든 정산은 작품 판매/렌탈이 확정된 후 익월 10일에 일괄 처리됩니다. <br />
                        정산 내역에 대한 상세 문의는 파트너십 담당자(062-224-0801)로 연락 부탁드립니다.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default SalesStatusView;
