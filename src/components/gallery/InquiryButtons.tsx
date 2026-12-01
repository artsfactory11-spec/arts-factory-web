"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import InquiryModal from './InquiryModal';

interface InquiryButtonsProps {
    artwork: {
        id: string;
        title: string;
        artist: string;
    };
}

const InquiryButtons = ({ artwork }: InquiryButtonsProps) => {
    const [modalConfig, setModalConfig] = useState<{ isOpen: boolean; type: 'purchase' | 'rental' }>({
        isOpen: false,
        type: 'purchase'
    });

    const openModal = (type: 'purchase' | 'rental') => {
        setModalConfig({ isOpen: true, type });
    };

    return (
        <>
            <div className="space-y-3">
                {/* 바로 주문 / 렌탈 결제 연결 */}
                <div className="grid grid-cols-2 gap-3">
                    <Link
                        href={`/checkout?artworkId=${encodeURIComponent(artwork.id)}&type=purchase`}
                        className="py-4 bg-black text-white hover:bg-accent transition-all duration-300 uppercase tracking-wider text-xs sm:text-sm font-bold text-center"
                    >
                        바로 구매 신청
                    </Link>
                    <Link
                        href={`/checkout?artworkId=${encodeURIComponent(artwork.id)}&type=rental`}
                        className="py-4 bg-[#C5A059] text-black hover:bg-[#b08e4c] transition-all duration-300 uppercase tracking-wider text-xs sm:text-sm font-bold text-center"
                    >
                        바로 렌탈 신청
                    </Link>
                </div>

                {/* 큐레이터 상담 문의 */}
                <div className="grid grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={() => openModal('purchase')}
                        className="py-3.5 border border-black text-black hover:bg-black hover:text-white transition-all duration-300 uppercase tracking-wider text-xs font-bold"
                    >
                        구매 상담 문의
                    </button>
                    <button
                        type="button"
                        onClick={() => openModal('rental')}
                        className="py-3.5 border border-gray-300 text-gray-800 hover:border-black hover:text-black transition-all duration-300 uppercase tracking-wider text-xs font-bold"
                    >
                        렌탈·기업 상담 문의
                    </button>
                </div>
            </div>

            <InquiryModal
                isOpen={modalConfig.isOpen}
                onClose={() => setModalConfig({ ...modalConfig, isOpen: false })}
                artwork={artwork}
                defaultType={modalConfig.type}
            />
        </>
    );
};

export default InquiryButtons;
