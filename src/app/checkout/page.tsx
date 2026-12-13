'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { createOrder } from '@/app/actions/order';
import { getArtworkById } from '@/app/actions/artwork';
import { getMyAccountInfo } from '@/app/actions/user';
import AddressSearchButton from '@/components/common/AddressSearchButton';
import Image from 'next/image';
import Link from 'next/link';
import { Check, Copy, Lock, AlertCircle, Building2 } from 'lucide-react';

interface BankInfo {
    bankName: string;
    accountNumber: string;
    accountHolder: string;
}

interface ArtworkData {
    _id: string;
    title: string;
    firebase_image_url: string;
    artist_id?: {
        name: string;
    };
    size?: string;
    width?: number;
    height?: number;
    ho?: number;
    price: number;
    rental_price: number;
    rental_status?: string;
}

function CheckoutContent() {
    const searchParams = useSearchParams();
    const { data: session, status: authStatus } = useSession();

    const [isLoading, setIsLoading] = useState(false);
    const [step, setStep] = useState<'form' | 'success'>('form');
    const [bankInfo, setBankInfo] = useState<BankInfo | null>(null);
    const [orderNumber, setOrderNumber] = useState<string>('');
    const [copiedAccount, setCopiedAccount] = useState(false);
    const [error, setError] = useState('');

    const artworkId = searchParams.get('artworkId');
    const rawType = searchParams.get('type');
    const type: 'purchase' | 'rental' | null =
        rawType === 'purchase' || rawType === 'rental' ? rawType : null;
    const title = searchParams.get('title');

    const [artwork, setArtwork] = useState<ArtworkData | null>(null);
    const [isArtworkLoading, setIsArtworkLoading] = useState(Boolean(artworkId));
    const [rentalMonths, setRentalMonths] = useState<3 | 6 | 12>(3);
    const [agreedTerms, setAgreedTerms] = useState(false);

    // Form State
    const [formData, setFormData] = useState({
        recipient: '',
        phone: '',
        zipCode: '',
        address: '',
        detailAddress: '',
        depositorName: '',
        saveAddress: true,
    });

    // 작품 정보 로드
    useEffect(() => {
        if (!artworkId) return;
        let isMounted = true;
        getArtworkById(artworkId)
            .then((res) => {
                if (isMounted && res.success && res.artwork) {
                    setArtwork(res.artwork as ArtworkData);
                }
            })
            .catch((err: unknown) => console.error("Failed to load artwork for checkout:", err))
            .finally(() => {
                if (isMounted) setIsArtworkLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [artworkId]);

    // 로그인 회원의 저장된 배송지·연락처·이름 자동 채움
    useEffect(() => {
        if (authStatus !== 'authenticated') return;
        let active = true;
        getMyAccountInfo().then((res) => {
            if (!active || !res.success || !res.user) return;
            const u = res.user;
            setFormData((prev) => ({
                ...prev,
                recipient: prev.recipient || u.name || '',
                phone: prev.phone || u.phone || '',
                zipCode: prev.zipCode || u.zipCode || '',
                address: prev.address || u.address || '',
                detailAddress: prev.detailAddress || u.detailAddress || '',
                depositorName: prev.depositorName || u.name || '',
            }));
        });
        return () => {
            active = false;
        };
    }, [authStatus]);

    const currentQuery = searchParams.toString();
    const callbackUrl = `/checkout${currentQuery ? `?${currentQuery}` : ''}`;

    // 1) 비회원 선제 로그인 게이트 (폼 작성 후 입력 유실 방지)
    if (authStatus === 'loading') {
        return (
            <div className="min-h-[60vh] flex items-center justify-center text-sm text-gray-500">
                주문 정보를 불러오는 중입니다...
            </div>
        );
    }

    if (authStatus === 'unauthenticated' || !session?.user) {
        return (
            <div className="max-w-md mx-auto py-24 px-6 text-center">
                <div className="bg-white rounded-[36px] p-10 border border-gray-100 shadow-lg space-y-6">
                    <div className="w-16 h-16 bg-surface rounded-full flex items-center justify-center mx-auto text-accent">
                        <Lock className="w-7 h-7" />
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-serif text-charcoal">
                        로그인 후 주문을 진행해 주세요
                    </h1>
                    <p className="text-sm text-gray-600 leading-relaxed">
                        안전한 작품 배송 조회, 입금 확인 및 렌탈 계약 관리를 위해 회원 로그인이 필요합니다. 로그인하시면 바로 이 주문 화면으로 돌아옵니다.
                    </p>
                    <div className="flex flex-col gap-3 pt-2">
                        <Link
                            href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`}
                            className="w-full py-4 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                        >
                            로그인하고 주문 계속하기
                        </Link>
                        <Link
                            href={`/signup?callbackUrl=${encodeURIComponent(callbackUrl)}`}
                            className="w-full py-3.5 bg-gray-100 text-charcoal rounded-full text-sm font-bold hover:bg-gray-200 transition-colors"
                        >
                            간편 회원가입 (1분)
                        </Link>
                    </div>
                </div>
            </div>
        );
    }

    // 2) 작품 ID 누락 또는 주문 불가 상태 즉시 차단
    const isUnavailable =
        !isArtworkLoading &&
        (!artworkId ||
            !type ||
            !artwork ||
            (artwork.rental_status && artwork.rental_status !== 'available'));

    if (isUnavailable && step !== 'success') {
        return (
            <div className="max-w-md mx-auto py-24 px-6 text-center">
                <div className="bg-white rounded-[36px] p-10 border border-gray-100 shadow-lg space-y-6">
                    <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto text-red-500">
                        <AlertCircle className="w-8 h-8" />
                    </div>
                    <h1 className="text-2xl font-serif text-charcoal">주문할 수 없는 작품입니다</h1>
                    <p className="text-sm text-gray-600 leading-relaxed">
                        {!artworkId || !type
                            ? '선택된 작품 정보가 없습니다. 갤러리에서 원하시는 작품을 먼저 선택해 주세요.'
                            : '이미 렌탈·판매되었거나 현재 예약 진행 중인 작품입니다.'}
                    </p>
                    <Link
                        href="/gallery"
                        className="inline-block px-8 py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent transition-colors"
                    >
                        갤러리로 이동하기
                    </Link>
                </div>
            </div>
        );
    }

    const effectiveTitle = artwork?.title || title || '작품 정보';
    const effectivePrice =
        (type === 'rental' ? artwork?.rental_price : artwork?.price) || 0;
    const artistName = artwork?.artist_id?.name || '작가 미상';

    const getDimensionText = () => {
        if (!artwork) return '';
        const parts = [];
        if (artwork.ho) parts.push(`${artwork.ho}호`);
        if (artwork.width && artwork.height) {
            parts.push(`(${artwork.width} × ${artwork.height}cm)`);
        } else if (artwork.size) {
            parts.push(artwork.size);
        }
        return parts.join(' ');
    };
    const dimensionText = getDimensionText();

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!agreedTerms) {
            setError('구매·렌탈 약관 및 개인정보 수집·이용에 동의해 주세요.');
            return;
        }
        if (!artworkId || !type || !effectivePrice) {
            setError('주문 정보가 올바르지 않습니다.');
            return;
        }

        setIsLoading(true);
        const orderParams = {
            items: [{
                artwork_id: artworkId,
                price: effectivePrice,
                type,
                ...(type === 'rental' ? { rental_months: rentalMonths } : {}),
            }],
            depositor_name: formData.depositorName,
            shipping_address: {
                recipient: formData.recipient,
                phone: formData.phone,
                address: formData.address,
                detailAddress: formData.detailAddress,
                zipCode: formData.zipCode,
            },
            save_address: formData.saveAddress,
        };

        const result = await createOrder(orderParams);

        if (result.success && result.bankInfo) {
            setBankInfo(result.bankInfo);
            setOrderNumber((result as { orderNumber?: string }).orderNumber || '');
            setStep('success');
        } else {
            setError(result.error || '주문 생성에 실패했습니다.');
        }
        setIsLoading(false);
    };

    const handleCopyAccount = async () => {
        if (!bankInfo) return;
        try {
            await navigator.clipboard.writeText(bankInfo.accountNumber);
            setCopiedAccount(true);
            setTimeout(() => setCopiedAccount(false), 2000);
        } catch {
            // ignore
        }
    };

    if (step === 'success' && bankInfo) {
        return (
            <div className="max-w-xl mx-auto py-16 sm:py-20 px-6 text-center">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Check className="w-8 h-8 text-green-600" />
                </div>
                <h2 className="text-3xl font-serif mb-3">주문이 접수되었습니다!</h2>
                {orderNumber && (
                    <p className="text-xs font-mono font-bold text-gray-500 mb-3">주문번호: {orderNumber}</p>
                )}
                <p className="text-sm sm:text-base text-gray-700 mb-8 leading-relaxed">
                    아래 계좌로 입금해 주시면 확인 후 24시간 이내에 운송·설치 일정을 안내해 드립니다.<br />
                    <span className="text-xs text-gray-500">계좌 정보는 마이페이지 주문 내역에서도 언제든 다시 확인하실 수 있습니다.</span>
                </p>

                <div className="bg-white p-7 sm:p-8 rounded-3xl text-left space-y-4 mb-10 border border-gray-100 shadow-sm">
                    <div>
                        <span className="text-xs font-bold text-gray-500 block mb-1">은행명</span>
                        <p className="font-serif text-xl">{bankInfo.bankName}</p>
                    </div>
                    <div>
                        <span className="text-xs font-bold text-gray-500 block mb-1">계좌번호</span>
                        <div className="flex items-center justify-between gap-3">
                            <p className="font-serif text-2xl font-bold text-accent select-text">{bankInfo.accountNumber}</p>
                            <button
                                type="button"
                                onClick={handleCopyAccount}
                                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-colors ${
                                    copiedAccount
                                        ? 'bg-emerald-600 text-white'
                                        : 'bg-gray-100 hover:bg-black hover:text-white text-charcoal'
                                }`}
                            >
                                {copiedAccount ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                {copiedAccount ? '복사됨!' : '복사'}
                            </button>
                        </div>
                    </div>
                    <div>
                        <span className="text-xs font-bold text-gray-500 block mb-1">예금주</span>
                        <p className="font-serif text-xl">{bankInfo.accountHolder}</p>
                    </div>
                    <div className="pt-4 border-t border-gray-100 mt-4">
                        <span className="text-xs font-bold text-gray-500 block mb-1">
                            {type === 'rental' ? `초기 입금 금액 (첫 달 선납 · ${rentalMonths}개월 약정)` : '총 입금 금액'}
                        </span>
                        <p className="font-serif text-3xl font-bold text-charcoal">₩ {effectivePrice.toLocaleString()}</p>
                    </div>
                </div>

                <div className="flex flex-wrap gap-3 justify-center">
                    <Link href="/" className="px-7 py-3.5 bg-gray-100 rounded-full text-sm font-bold hover:bg-gray-200 transition-colors">
                        홈으로
                    </Link>
                    <Link href="/mypage" className="px-7 py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors">
                        마이페이지에서 주문 확인
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto py-12 sm:py-16 px-6">
            <div className="mb-10 flex flex-wrap items-end justify-between gap-4">
                <div>
                    <span className="text-xs font-black tracking-[0.2em] text-accent uppercase block mb-2">
                        {type === 'rental' ? '렌탈 신청' : '구매 신청'}
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-serif">주문 · 배송 신청</h1>
                </div>
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-gray-200 text-xs font-bold text-gray-700">
                    <Building2 className="w-3.5 h-3.5 text-accent" />
                    결제 방식: 무통장 입금 (세금계산서·현금영수증 발급 가능)
                </span>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
                {/* 주문 요약 */}
                <div className="lg:col-span-5 order-1">
                    <h2 className="text-xs font-bold mb-4 border-b border-black/10 pb-2 text-charcoal">
                        주문 작품 요약
                    </h2>
                    <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm flex gap-4 items-start">
                        {isArtworkLoading ? (
                            <div className="w-24 h-24 bg-gray-200 rounded-2xl animate-pulse shrink-0" />
                        ) : artwork?.firebase_image_url ? (
                            <div className="w-24 h-24 rounded-2xl overflow-hidden relative shrink-0 border border-gray-100 bg-[#F7F6F3] p-2">
                                <div className="relative w-full h-full">
                                    <Image
                                        src={artwork.firebase_image_url}
                                        alt={effectiveTitle}
                                        fill
                                        className="object-contain"
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="w-24 h-24 bg-gray-100 rounded-2xl flex items-center justify-center text-gray-400 text-xs shrink-0">
                                이미지 없음
                            </div>
                        )}
                        <div className="flex-1 min-w-0">
                            <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold mb-1.5 bg-accent/15 text-accent">
                                {type === 'rental' ? '월 렌탈 서비스' : '원화 소장 구매'}
                            </span>
                            <h3 className="font-serif text-lg text-charcoal font-semibold truncate">
                                {effectiveTitle}
                            </h3>
                            <p className="text-xs text-gray-600 mt-0.5">
                                {artistName} 작가
                            </p>
                            {dimensionText && (
                                <p className="text-xs text-gray-500 mt-1">
                                    규격: {dimensionText}
                                </p>
                            )}
                        </div>
                    </div>

                    {/* 렌탈 약정 기간 선택 */}
                    {type === 'rental' && (
                        <div className="mt-5 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                            <label className="text-xs font-bold text-charcoal block">
                                렌탈 약정 기간 선택 (최소 3개월)
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                                {([3, 6, 12] as const).map((m) => (
                                    <button
                                        key={m}
                                        type="button"
                                        onClick={() => setRentalMonths(m)}
                                        className={`py-2.5 rounded-xl text-xs font-bold border transition-all ${
                                            rentalMonths === m
                                                ? 'bg-charcoal text-white border-charcoal'
                                                : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-black'
                                        }`}
                                    >
                                        {m}개월 약정
                                    </button>
                                ))}
                            </div>
                            <p className="text-xs text-gray-600 leading-relaxed">
                                • 이번 주문 시 <strong>첫 달 렌탈료 ₩{effectivePrice.toLocaleString()}</strong>을 선납하며, 2개월차부터는 매월 계좌이체(세금계산서 발행)로 진행됩니다.
                            </p>
                        </div>
                    )}

                    <div className="mt-5 bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>{type === 'rental' ? `월 렌탈료 (${rentalMonths}개월 약정)` : '작품 금액 (VAT 포함)'}</span>
                            <span className="font-bold text-charcoal">₩ {effectivePrice.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>안전 배송 및 설치</span>
                            <span className="font-medium text-charcoal">별도 협의 (24시간 내 안내)</span>
                        </div>
                        <div className="pt-3.5 border-t border-gray-100 flex justify-between items-center">
                            <span className="font-bold text-sm text-charcoal">
                                {type === 'rental' ? '초기 입금 예정 금액 (1개월분)' : '최종 입금 예정 금액'}
                            </span>
                            <span className="font-serif text-2xl font-bold text-accent">
                                ₩ {effectivePrice.toLocaleString()}
                            </span>
                        </div>
                    </div>
                </div>

                {/* 배송 및 입금 폼 */}
                <form onSubmit={handleSubmit} className="lg:col-span-7 order-2 bg-white rounded-3xl p-6 sm:p-8 border border-gray-100 shadow-sm space-y-7">
                    <div>
                        <h2 className="text-xs font-bold mb-5 border-b border-black/10 pb-2 text-charcoal">
                            배송지 정보
                        </h2>
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="checkout-recipient" className="block text-xs font-bold text-gray-700 mb-1.5">받는 분 *</label>
                                    <input
                                        id="checkout-recipient"
                                        type="text"
                                        required
                                        className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none transition-colors"
                                        value={formData.recipient}
                                        onChange={e => setFormData({ ...formData, recipient: e.target.value })}
                                        placeholder="성함 또는 담당자명"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="checkout-phone" className="block text-xs font-bold text-gray-700 mb-1.5">연락처 *</label>
                                    <input
                                        id="checkout-phone"
                                        type="tel"
                                        required
                                        className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none transition-colors"
                                        value={formData.phone}
                                        onChange={e => setFormData({ ...formData, phone: e.target.value })}
                                        placeholder="010-0000-0000"
                                    />
                                </div>
                            </div>

                            <div>
                                <label htmlFor="checkout-zipcode" className="block text-xs font-bold text-gray-700 mb-1.5">우편번호 및 기본 주소 *</label>
                                <div className="flex gap-2 mb-2.5">
                                    <input
                                        id="checkout-zipcode"
                                        type="text"
                                        required
                                        className="w-32 px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none bg-gray-50"
                                        value={formData.zipCode}
                                        onChange={e => setFormData({ ...formData, zipCode: e.target.value })}
                                        placeholder="우편번호"
                                    />
                                    <AddressSearchButton
                                        onSelect={({ zipCode, address }) =>
                                            setFormData((prev) => ({ ...prev, zipCode, address }))
                                        }
                                    />
                                </div>
                                <input
                                    id="checkout-address"
                                    type="text"
                                    required
                                    aria-label="기본 주소"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none"
                                    value={formData.address}
                                    onChange={e => setFormData({ ...formData, address: e.target.value })}
                                    placeholder="주소 검색 버튼을 누르거나 도로명 주소를 입력해 주세요"
                                />
                            </div>

                            <div>
                                <label htmlFor="checkout-detail-address" className="block text-xs font-bold text-gray-700 mb-1.5">상세 주소</label>
                                <input
                                    id="checkout-detail-address"
                                    type="text"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none"
                                    value={formData.detailAddress}
                                    onChange={e => setFormData({ ...formData, detailAddress: e.target.value })}
                                    placeholder="동, 호수, 층수 등"
                                />
                            </div>

                            <label className="flex items-center gap-2 pt-1 cursor-pointer">
                                <input
                                    type="checkbox"
                                    className="w-4 h-4 rounded border-gray-300 text-black focus:ring-black"
                                    checked={formData.saveAddress}
                                    onChange={e => setFormData({ ...formData, saveAddress: e.target.checked })}
                                />
                                <span className="text-xs sm:text-sm text-gray-700">이 배송지를 기본 배송지로 저장</span>
                            </label>
                        </div>
                    </div>

                    <div>
                        <h2 className="text-xs font-bold mb-4 border-b border-black/10 pb-2 text-charcoal">
                            무통장 입금자 정보
                        </h2>
                        <div>
                            <label htmlFor="checkout-depositor" className="block text-xs font-bold text-gray-700 mb-1.5">입금자명 *</label>
                            <input
                                id="checkout-depositor"
                                type="text"
                                required
                                className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none"
                                value={formData.depositorName}
                                onChange={e => setFormData({ ...formData, depositorName: e.target.value })}
                                placeholder="실제 입금하실 성함 또는 법인명"
                            />
                            <p className="text-xs text-gray-500 mt-1.5">법인 세금계산서 발급이 필요하신 경우 입금자명에 법인명을 적어주세요.</p>
                        </div>
                    </div>

                    {/* 필수 전자상거래 약관 및 개인정보 동의 */}
                    <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200">
                        <label className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={agreedTerms}
                                onChange={(e) => setAgreedTerms(e.target.checked)}
                                className="mt-0.5 w-4 h-4 rounded border-gray-300 text-black focus:ring-black"
                            />
                            <span>
                                주문 내용과{' '}
                                <Link href="/terms" target="_blank" className="underline font-bold text-charcoal">
                                    이용약관(구매·렌탈·환불 규정)
                                </Link>{' '}
                                및{' '}
                                <Link href="/privacy" target="_blank" className="underline font-bold text-charcoal">
                                    개인정보처리방침
                                </Link>
                                을 확인하였으며 결제 진행에 동의합니다. <strong className="text-accent">(필수)</strong>
                            </span>
                        </label>
                    </div>

                    {error && (
                        <div role="alert" className="bg-red-50 p-4 rounded-xl text-sm text-red-700 font-medium border border-red-200">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={isLoading || !agreedTerms}
                        className="w-full py-4.5 bg-black text-white text-sm font-bold rounded-full hover:bg-accent hover:text-charcoal transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed shadow-lg shadow-black/10"
                    >
                        {isLoading ? '주문 접수 중...' : `₩ ${effectivePrice.toLocaleString()} 주문 접수하기 (무통장 입금)`}
                    </button>
                </form>
            </div>
        </div>
    );
}

export default function CheckoutPage() {
    return (
        <Suspense fallback={<div className="min-h-[60vh] flex items-center justify-center text-sm text-gray-500">불러오는 중...</div>}>
            <CheckoutContent />
        </Suspense>
    );
}
