"use client";

import React, { useState } from 'react';
import ArtistInquiryModal from './ArtistInquiryModal';

interface ArtistInquiryButtonProps {
    artistId: string;
    artistName: string;
}

export default function ArtistInquiryButton({ artistId, artistName }: ArtistInquiryButtonProps) {
    const [isModalOpen, setIsModalOpen] = useState(false);

    return (
        <>
            <button
                type="button"
                onClick={() => setIsModalOpen(true)}
                className="flex-1 px-8 py-4 bg-black text-white rounded-full text-xs sm:text-sm font-bold text-center hover:bg-accent hover:text-charcoal transition-all shadow-lg shadow-black/15"
            >
                작가 · 협업 문의하기
            </button>
            <ArtistInquiryModal
                isOpen={isModalOpen}
                onClose={() => setIsModalOpen(false)}
                artistId={artistId}
                artistName={artistName}
            />
        </>
    );
}
