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
    const { addItem, getCartItem } = useCart();
    const [modalConfig, setModalConfig] = useState<{ isOpen: boolean; type: 'purchase' | 'rental' }>({
        isOpen: false,
        type: 'purchase',
    });

    const cartItem = getCartItem(artwork.id);
    const canPurchase = (artwork.price || 0) > 0;
    const canRental = (artwork.rentalPrice || 0) > 0;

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
        toast.success(`장바구니(${type === 'rental' ? '렌탈' : '구매'})에 담았습니다. 상단 장바구니에서 일괄 신청할 수 있습니다.`);
    };

    return (
        <>
            <div className="space-y-3">
                {/* 바로 주문 / 렌탈 결제 연결 (0원 별도문의 작품은 상담 모달로 유도) */}
                <div className="grid grid-cols-2 gap-3">
                    {canPurchase ? (
                        <Link
                            href={`/checkout?artworkId=${encodeURIComponent(artwork.id)}&type=purchase`}
                            className="py-4 rounded-2xl bg-black text-white hover:bg-accent hover:text-charcoal transition-all duration-300 uppercase tracking-wider text-xs sm:text-sm font-bold text-center"
                        >
                            바로 구매 신청
                        </Link>
                    ) : (
                        <button
                            type="button"
                            onClick={() => openModal('purchase')}
                            className="py-4 rounded-2xl bg-black text-white hover:bg-accent hover:text-charcoal transition-all duration-300 uppercase tracking-wider text-xs sm:text-sm font-bold text-center"
                        >
                            구매 가격 문의
                        </button>
                    )}

                    {canRental ? (
                        <Link
                            href={`/checkout?artworkId=${encodeURIComponent(artwork.id)}&type=rental`}
                            className="py-4 rounded-2xl bg-[#C5A059] text-black hover:bg-[#b08e4c] transition-all duration-300 uppercase tracking-wider text-xs sm:text-sm font-bold text-center"
                        >
                            바로 렌탈 신청
                        </Link>
                    ) : (
                        <button
                            type="button"
                            onClick={() => openModal('rental')}
                            className="py-4 rounded-2xl bg-[#C5A059] text-black hover:bg-[#b08e4c] transition-all duration-300 uppercase tracking-wider text-xs sm:text-sm font-bold text-center"
                        >
                            렌탈 가격 문의
                        </button>
                    )}
                </div>

                {/* 장바구니 담기 (가격 책정된 항목만 노출, 구매/렌탈 상태 구분 표시) */}
                {(canPurchase || canRental) && (
                    <div className={`grid gap-3 ${canPurchase && canRental ? 'grid-cols-2' : 'grid-cols-1'}`}>
                        {canPurchase && (
                            <button
                                type="button"
                                onClick={() => handleAddToCart('purchase')}
                                className="py-3 rounded-2xl bg-gray-100 text-charcoal hover:bg-gray-200 transition-colors text-xs font-bold inline-flex items-center justify-center gap-1.5"
                            >
                                {cartItem?.type === 'purchase' ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                    <ShoppingBag className="w-3.5 h-3.5" />
                                )}
                                {cartItem?.type === 'purchase' ? '장바구니 담김 (구매)' : '장바구니 담기 (구매)'}
                            </button>
                        )}
                        {canRental && (
                            <button
                                type="button"
                                onClick={() => handleAddToCart('rental')}
                                className="py-3 rounded-2xl bg-gray-100 text-charcoal hover:bg-gray-200 transition-colors text-xs font-bold inline-flex items-center justify-center gap-1.5"
                            >
                                {cartItem?.type === 'rental' ? (
                                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                                ) : (
                                    <ShoppingBag className="w-3.5 h-3.5" />
                                )}
                                {cartItem?.type === 'rental' ? '장바구니 담김 (렌탈)' : '장바구니 담기 (렌탈)'}
                            </button>
                        )}
                    </div>
                )}

                {cartItem && (
                    <div className="text-center">
                        <Link href="/cart" className="text-xs font-bold text-accent hover:underline">
                            장바구니 바로가기 →
                        </Link>
                    </div>
                )}

                {/* 큐레이터 상담 문의 */}
                <div className="grid grid-cols-2 gap-3">
                    <button
                        type="button"
                        onClick={() => openModal('purchase')}
                        className="py-3.5 rounded-2xl border border-black text-black hover:bg-black hover:text-white transition-all duration-300 uppercase tracking-wider text-xs font-bold"
                    >
                        구매 상담 문의
                    </button>
                    <button
                        type="button"
                        onClick={() => openModal('rental')}
                        className="py-3.5 rounded-2xl border border-gray-300 text-gray-800 hover:border-black hover:text-black transition-all duration-300 uppercase tracking-wider text-xs font-bold"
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
