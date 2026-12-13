"use client";

import React, { useState } from 'react';
import Link from 'next/link';
import { ShoppingBag, Check } from 'lucide-react';
import InquiryModal from './InquiryModal';
import { useCart } from '@/context/CartContext';
import { useToast } from '@/components/common/UIProvider';

interface InquiryButtonsProps {
    artwork: {
        id: string;
        title: string;
        artist: string;
        imageUrl?: string;
        price?: number;
        rentalPrice?: number;
    };
}

const InquiryButtons = ({ artwork }: InquiryButtonsProps) => {
    const toast = useToast();
    const { addItem, isInCart } = useCart();
    const [modalConfig, setModalConfig] = useState<{ isOpen: boolean; type: 'purchase' | 'rental' }>({
        isOpen: false,
        type: 'purchase',
    });

    const inCart = isInCart(artwork.id);

    const openModal = (type: 'purchase' | 'rental') => {
        setModalConfig({ isOpen: true, type });
    };

    const handleAddToCart = (type: 'purchase' | 'rental') => {
        addItem({
            artworkId: artwork.id,
            title: artwork.title,
            artistName: artwork.artist,
            imageUrl: artwork.imageUrl || '',
            price: artwork.price || 0,
            rentalPrice: artwork.rentalPrice || 0,
            type,
            rentalMonths: 3,
        });
        toast.success(`장바구니(${type === 'rental' ? '렌탈' : '구매'})에 담았습니다. 여러 작품을 한 번에 신청할 수 있습니다.`);
    };

    return (
        <>
            <div className="space-y-3">
                {/* 바로 주문 / 렌탈 결제 연결 (비회원도 신청 가능) */}
                <div className="grid grid-cols-2 gap-3">
                    <Link
                        href={`/checkout?artworkId=${encodeURIComponent(artwork.id)}&type=purchase`}
                        className="py-4 bg-black text-white hover:bg-accent hover:text-charcoal transition-all duration-300 uppercase tracking-wider text-xs sm:text-sm font-bold text-center"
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

                {/* 장바구니 담기 (다중 작품 일괄 주문) */}
                <div className="grid grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={() => handleAddToCart('purchase')}
                        className="py-3 bg-gray-100 text-charcoal hover:bg-gray-200 transition-colors text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                        {inCart ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <ShoppingBag className="w-3.5 h-3.5" />}
                        장바구니 담기 (구매)
                    </button>
                    <button
                        type="button"
                        onClick={() => handleAddToCart('rental')}
                        className="py-3 bg-gray-100 text-charcoal hover:bg-gray-200 transition-colors text-xs font-bold inline-flex items-center justify-center gap-1.5"
                    >
                        {inCart ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <ShoppingBag className="w-3.5 h-3.5" />}
                        장바구니 담기 (렌탈)
                    </button>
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
                artwork={{ id: artwork.id, title: artwork.title, artist: artwork.artist }}
                defaultType={modalConfig.type}
            />
        </>
    );
};

export default InquiryButtons;
