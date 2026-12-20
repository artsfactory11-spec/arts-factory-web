'use client';

import React, { useState, useEffect, Suspense } from 'react';
import { useSearchParams } from 'next/navigation';
import { useSession } from 'next-auth/react';
import { createOrder } from '@/app/actions/order';
import { trackGaEvent } from '@/lib/analytics';
import { copyText } from '@/lib/clipboard';
import { useToast } from '@/components/common/UIProvider';
import { getArtworkById } from '@/app/actions/artwork';
import { getArtworksByIds } from '@/app/actions/wishlist';
import { getMyAccountInfo } from '@/app/actions/user';
import { useCart } from '@/context/CartContext';
import AddressSearchButton from '@/components/common/AddressSearchButton';
import Image from 'next/image';
import Link from 'next/link';
import { Check, Copy, AlertCircle, Building2, LogIn, Search } from 'lucide-react';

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
    const { items: cartItems, hydrated: cartHydrated, removeItem, clearCart, syncPrices } = useCart();
    const toast = useToast();

    const mode = searchParams.get('mode');
    const isCartMode = mode === 'cart';

    const artworkId = searchParams.get('artworkId');
    const rawType = searchParams.get('type');
    const singleType: 'purchase' | 'rental' | null =
        rawType === 'purchase' || rawType === 'rental' ? rawType : null;
    const titleParam = searchParams.get('title');

    const [isLoading, setIsLoading] = useState(false);
    const [step, setStep] = useState<'form' | 'success'>('form');
    const [bankInfo, setBankInfo] = useState<BankInfo | null>(null);
    const [orderNumber, setOrderNumber] = useState<string>('');
    const [submittedTotal, setSubmittedTotal] = useState<number>(0);
    const [submittedHasRental, setSubmittedHasRental] = useState<boolean>(false);
    const [hasUnavailableCartItem, setHasUnavailableCartItem] = useState<boolean>(false);
    const [copiedAccount, setCopiedAccount] = useState(false);
    const [copiedOrderNo, setCopiedOrderNo] = useState(false);
    const [error, setError] = useState('');

    const [artwork, setArtwork] = useState<ArtworkData | null>(null);
    const [isArtworkLoading, setIsArtworkLoading] = useState(!isCartMode && Boolean(artworkId));
    const [rentalMonths, setRentalMonths] = useState<3 | 6 | 12>(3);
    const [agreedTerms, setAgreedTerms] = useState(false);
    const [agreedPrivacy, setAgreedPrivacy] = useState(false);

    // Form State
    const [formData, setFormData] = useState({
        recipient: '',
        phone: '',
        guestEmail: '',
        zipCode: '',
        address: '',
        detailAddress: '',
        depositorName: '',
        saveAddress: true,
    });

    // 단일 작품 모드일 때 작품 정보 로드
    useEffect(() => {
        if (isCartMode || !artworkId) return;
        let isMounted = true;
        getArtworkById(artworkId)
            .then((res) => {
                if (isMounted && res.success && res.artwork) {
                    setArtwork(res.artwork as ArtworkData);
                }
            })
            .catch((err: unknown) => console.error('Failed to load artwork for checkout:', err))
            .finally(() => {
                if (isMounted) setIsArtworkLoading(false);
            });

        return () => {
            isMounted = false;
        };
    }, [isCartMode, artworkId]);

    // 장바구니 모드 직접 진입 시 최신 가격·가용 상태 실시간 동기화
    const cartIdsKey = isCartMode ? cartItems.map((i) => i.artworkId).sort().join(',') : '';
    useEffect(() => {
        if (!isCartMode || !cartIdsKey) return;
        let active = true;
        const ids = cartIdsKey.split(',');
        getArtworksByIds(ids).then((res) => {
            if (!active || !res.success || !Array.isArray(res.artworks)) return;
            const fetched = res.artworks as Array<{
                _id: string;
                price?: number;
                rental_price?: number;
                rental_status?: string;
            }>;
            const byId = new Map(fetched.map((a) => [a._id, a]));
            const priceUpdates: Record<string, { price: number; rentalPrice: number }> = {};
            let unavailable = false;
            for (const id of ids) {
                const live = byId.get(id);
                if (!live || (live.rental_status && live.rental_status !== 'available')) {
                    unavailable = true;
                } else {
                    priceUpdates[id] = {
                        price: Number(live.price) || 0,
                        rentalPrice: Number(live.rental_price) || 0,
                    };
                }
            }
            if (Object.keys(priceUpdates).length > 0) {
                syncPrices(priceUpdates);
            }
            setHasUnavailableCartItem(unavailable);
        });
        return () => {
            active = false;
        };
    }, [isCartMode, cartIdsKey, syncPrices]);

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
    const isAuthenticated = authStatus === 'authenticated' && Boolean(session?.user);

    // 주문할 아이템 정규화
    const checkoutItems = isCartMode
        ? cartItems.map((it) => ({
              artworkId: it.artworkId,
              title: it.title,
              artistName: it.artistName,
              imageUrl: it.imageUrl,
              type: it.type,
              rentalMonths: it.rentalMonths,
              price: it.type === 'rental' ? it.rentalPrice : it.price,
          }))
        : artwork && artworkId && singleType
        ? [
              {
                  artworkId,
                  title: artwork.title || titleParam || '작품 정보',
                  artistName: artwork.artist_id?.name || '작가 미상',
                  imageUrl: artwork.firebase_image_url || '',
                  type: singleType,
                  rentalMonths,
                  price: (singleType === 'rental' ? artwork.rental_price : artwork.price) || 0,
              },
          ]
        : [];

    const totalPrice = checkoutItems.reduce((sum, it) => sum + (Number(it.price) || 0), 0);
    const purchaseSubtotal = checkoutItems
        .filter((it) => it.type === 'purchase')
        .reduce((sum, it) => sum + (Number(it.price) || 0), 0);
    const rentalSubtotal = checkoutItems
        .filter((it) => it.type === 'rental')
        .reduce((sum, it) => sum + (Number(it.price) || 0), 0);
    const hasPurchaseItem = purchaseSubtotal > 0;
    const hasRentalItem = checkoutItems.some((it) => it.type === 'rental');

    const hasZeroPrice = checkoutItems.some((it) => !it.price || it.price <= 0);
    const isUnavailable = isCartMode
        ? cartHydrated && (checkoutItems.length === 0 || hasZeroPrice || hasUnavailableCartItem)
        : !isArtworkLoading &&
          (!artworkId ||
              !singleType ||
              !artwork ||
              hasZeroPrice ||
              (artwork.rental_status && artwork.rental_status !== 'available'));

    if (isCartMode && !cartHydrated && step !== 'success') {
        return (
            <div className="min-h-[60vh] flex items-center justify-center text-sm text-gray-500">
                장바구니 정보를 불러오는 중...
            </div>
        );
    }

    if (isUnavailable && step !== 'success') {
        const zeroPriceBlocked = !isCartMode && Boolean(artwork && hasZeroPrice);
        return (
            <div className="max-w-md mx-auto py-24 px-6 text-center">
                <div className="bg-white rounded-[36px] p-10 border border-gray-100 shadow-lg space-y-6">
                    <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto text-red-500">
                        <AlertCircle className="w-8 h-8" />
                    </div>
                    <h1 className="text-2xl font-serif text-charcoal">
                        {zeroPriceBlocked
                            ? '가격 별도 문의 작품입니다'
                            : isCartMode
                            ? checkoutItems.length === 0
                                ? '장바구니가 비어 있습니다'
                                : '장바구니에 주문 불가 작품이 있습니다'
                            : '주문할 수 없는 작품입니다'}
                    </h1>
                    <p className="text-sm text-gray-600 leading-relaxed">
                        {zeroPriceBlocked
                            ? '선택하신 작품은 큐레이터 상담을 통해 별도 가격을 안내드리는 작품입니다. 1:1 문의로 남겨주시면 신속히 안내해 드리겠습니다.'
                            : isCartMode
                            ? checkoutItems.length === 0
                                ? '장바구니에 담긴 작품이 없습니다. 갤러리에서 원하시는 작품을 먼저 담아 주세요.'
                                : hasUnavailableCartItem
                                ? '이미 예약·렌탈·판매 완료된 작품이 포함되어 있습니다. 장바구니에서 해당 작품을 제외하신 뒤 주문을 진행해 주세요.'
                                : '가격 별도 문의 작품이 포함되어 있습니다. 장바구니에서 정리하신 뒤 주문을 진행해 주세요.'
                            : !artworkId || !singleType
                            ? '선택된 작품 정보가 없습니다. 갤러리에서 원하시는 작품을 먼저 선택해 주세요.'
                            : '이미 렌탈·판매되었거나 현재 예약 진행 중인 작품입니다.'}
                    </p>
                    <div className="flex flex-wrap justify-center gap-3">
                        {zeroPriceBlocked && artwork ? (
                            <Link
                                href={`/inquiry?type=${singleType || 'purchase'}&items=${encodeURIComponent(artwork.title)}`}
                                className="inline-block px-8 py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                            >
                                1:1 가격 상담 문의하기
                            </Link>
                        ) : isCartMode && checkoutItems.length > 0 ? (
                            <Link
                                href="/cart"
                                className="inline-block px-8 py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                            >
                                장바구니로 돌아가기
                            </Link>
                        ) : (
                            <Link
                                href="/gallery"
                                className="inline-block px-8 py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                            >
                                갤러리로 이동하기
                            </Link>
                        )}
                    </div>
                </div>
            </div>
        );
    }

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault();
        setError('');

        if (!agreedTerms || !agreedPrivacy) {
            setError('구매·렌탈 이용약관 및 개인정보 수집·이용에 모두 동의해 주세요.');
            return;
        }
        if (checkoutItems.length === 0 || totalPrice <= 0) {
            setError('주문 가능한 작품과 금액 정보를 확인해 주세요.');
            return;
        }

        setIsLoading(true);
        const result = await createOrder({
            items: checkoutItems.map((it) => ({
                artwork_id: it.artworkId,
                price: it.price,
                type: it.type,
                ...(it.type === 'rental' ? { rental_months: it.rentalMonths } : {}),
            })),
            depositor_name: formData.depositorName,
            guest_email: !isAuthenticated ? formData.guestEmail : undefined,
            shipping_address: {
                recipient: formData.recipient,
                phone: formData.phone,
                address: formData.address,
                detailAddress: formData.detailAddress,
                zipCode: formData.zipCode,
            },
            save_address: isAuthenticated && formData.saveAddress,
            agreed_terms: agreedTerms,
            agreed_privacy: agreedPrivacy,
        });

        if (result.success && result.bankInfo) {
            trackGaEvent('purchase', {
                transaction_id: result.orderNumber || '',
                value: result.totalAmount || totalPrice,
                currency: 'KRW',
                items: checkoutItems.map((it) => ({
                    item_id: it.artworkId,
                    item_name: it.title,
                    item_category: it.type,
                    price: it.price,
                    quantity: 1,
                })),
            });
            setBankInfo(result.bankInfo);
            setOrderNumber(result.orderNumber || '');
            setSubmittedTotal(result.totalAmount || totalPrice);
            setSubmittedHasRental(hasRentalItem);
            if (isCartMode) {
                clearCart();
            } else if (artworkId) {
                removeItem(artworkId);
            }
            setStep('success');
        } else {
            setError(result.error || '주문 생성에 실패했습니다.');
        }
        setIsLoading(false);
    };

    const handleCopyAccount = async () => {
        if (!bankInfo) return;
        const ok = await copyText(bankInfo.accountNumber);
        if (ok) {
            setCopiedAccount(true);
            toast.success('계좌번호가 복사되었습니다.');
            setTimeout(() => setCopiedAccount(false), 2000);
        } else {
            toast.error('복사에 실패했습니다. 길게 눌러 복사해 주세요.');
        }
    };

    const handleCopyOrderNo = async () => {
        if (!orderNumber) return;
        const ok = await copyText(orderNumber);
        if (ok) {
            setCopiedOrderNo(true);
            toast.success('주문번호가 복사되었습니다.');
            setTimeout(() => setCopiedOrderNo(false), 2000);
        } else {
            toast.error('복사에 실패했습니다. 길게 눌러 복사해 주세요.');
        }
    };

    if (step === 'success' && bankInfo) {
        return (
            <div className="max-w-xl mx-auto py-16 sm:py-20 px-6 text-center">
                <div className="w-16 h-16 bg-green-100 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Check className="w-8 h-8 text-green-600" />
                </div>
                <h1 className="text-3xl font-serif mb-3">주문이 접수되었습니다!</h1>
                {orderNumber && (
                    <div className="space-y-2 mb-4">
                        <div className="inline-flex items-center gap-2 bg-gray-100 px-4 py-1.5 rounded-full">
                            <span className="text-xs font-mono font-bold text-charcoal">주문번호: {orderNumber}</span>
                            <button
                                type="button"
                                onClick={handleCopyOrderNo}
                                className="text-xs font-bold text-accent hover:underline inline-flex items-center gap-1"
                            >
                                {copiedOrderNo ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                {copiedOrderNo ? '복사됨' : '복사'}
                            </button>
                        </div>
                        {!isAuthenticated && (
                            <p className="text-xs font-bold text-amber-800 bg-amber-50 border border-amber-200 rounded-xl px-4 py-2 max-w-md mx-auto">
                                비회원 주문은 이메일·문자 발송이 지원되지 않으므로 위 주문번호를 복사하거나 스크린샷으로 꼭 보관해 주세요.
                            </p>
                        )}
                    </div>
                )}
                <p className="text-sm sm:text-base text-gray-700 mb-8 leading-relaxed">
                    아래 계좌로 입금해 주시면 확인 후 24시간 이내에 운송·설치 일정을 안내해 드립니다.<br />
                    <span className="text-xs text-gray-500">
                        {isAuthenticated
                            ? '계좌 정보는 마이페이지 주문 내역에서도 언제든 다시 확인하실 수 있습니다.'
                            : '주문번호와 입력하신 연락처로 비회원 주문 조회 페이지에서 언제든 진행 상황을 확인·취소하실 수 있습니다.'}
                    </span>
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
                            {submittedHasRental ? '초기 입금 금액 (렌탈 첫 달 선납 포함)' : '총 입금 금액'}
                        </span>
                        <p className="font-serif text-3xl font-bold text-charcoal">₩ {submittedTotal.toLocaleString()}</p>
                    </div>
                </div>

                <div className="flex flex-wrap gap-3 justify-center">
                    <Link href="/" className="px-7 py-3.5 bg-gray-100 rounded-full text-sm font-bold hover:bg-gray-200 transition-colors">
                        홈으로
                    </Link>
                    {isAuthenticated ? (
                        <Link href="/mypage" className="px-7 py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors">
                            마이페이지에서 주문 확인
                        </Link>
                    ) : (
                        <Link
                            href={`/orders/track${orderNumber ? `?orderNumber=${encodeURIComponent(orderNumber)}` : ''}`}
                            className="inline-flex items-center gap-2 px-7 py-3.5 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                        >
                            <Search className="w-4 h-4" />
                            비회원 주문 진행 조회
                        </Link>
                    )}
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-5xl mx-auto py-12 sm:py-16 px-6">
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                    <span className="text-xs font-black tracking-[0.2em] text-accent uppercase block mb-2">
                        {isCartMode
                            ? `장바구니 일괄 신청 (${checkoutItems.length}점)`
                            : singleType === 'rental'
                            ? '렌탈 신청'
                            : '구매 신청'}
                    </span>
                    <h1 className="text-3xl sm:text-4xl font-serif">주문 · 배송 신청</h1>
                </div>
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-white border border-gray-200 text-xs font-bold text-gray-700">
                    <Building2 className="w-3.5 h-3.5 text-accent" />
                    결제 방식: 무통장 입금 (세금계산서·현금영수증 발급 가능)
                </span>
            </div>

            {/* 비회원 안내 소프트 배너 (로그인 강제 없음) */}
            {authStatus === 'unauthenticated' && (
                <div className="mb-8 bg-white border border-gray-200 rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <p className="text-xs sm:text-sm text-gray-700">
                        <strong className="text-charcoal">회원가입 없이 비회원으로 바로 주문</strong>하실 수 있습니다. 기존 회원이시면 로그인 시 저장된 배송지를 자동으로 불러옵니다.
                    </p>
                    <Link
                        href={`/login?callbackUrl=${encodeURIComponent(callbackUrl)}`}
                        className="shrink-0 inline-flex items-center gap-1.5 px-4 py-2 bg-gray-100 hover:bg-black hover:text-white rounded-full text-xs font-bold text-charcoal transition-colors self-start sm:self-auto"
                    >
                        <LogIn className="w-3.5 h-3.5" /> 회원 로그인
                    </Link>
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12">
                {/* 주문 요약 */}
                <div className="lg:col-span-5 order-1 space-y-5">
                    <div className="flex items-center justify-between border-b border-black/10 pb-2">
                        <h2 className="text-xs font-bold text-charcoal">주문 작품 요약 ({checkoutItems.length}점)</h2>
                        {isCartMode && (
                            <Link href="/cart" className="text-xs font-bold text-accent hover:underline">
                                장바구니 수정
                            </Link>
                        )}
                    </div>

                    {isArtworkLoading ? (
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 animate-pulse h-28" />
                    ) : (
                        <div className="space-y-3">
                            {checkoutItems.map((it) => (
                                <div
                                    key={it.artworkId}
                                    className="bg-white p-4 rounded-3xl border border-gray-100 shadow-sm flex gap-4 items-start"
                                >
                                    {it.imageUrl ? (
                                        <div className="w-20 h-20 rounded-2xl overflow-hidden relative shrink-0 border border-gray-100 bg-[#F7F6F3] p-1.5">
                                            <div className="relative w-full h-full">
                                                <Image
                                                    src={it.imageUrl}
                                                    alt={it.title}
                                                    fill
                                                    className="object-contain"
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="w-20 h-20 bg-gray-100 rounded-2xl flex items-center justify-center text-gray-500 text-xs shrink-0">
                                            이미지
                                        </div>
                                    )}
                                    <div className="flex-1 min-w-0">
                                        <span className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold mb-1 bg-accent/15 text-accent">
                                            {it.type === 'rental' ? `월 렌탈 (${it.rentalMonths}개월 약정)` : '원화 소장 구매'}
                                        </span>
                                        <h3 className="font-serif text-base text-charcoal font-semibold truncate">
                                            {it.title}
                                        </h3>
                                        <p className="text-xs text-gray-600 mt-0.5">{it.artistName} 작가</p>
                                        <p className="text-sm font-black text-charcoal mt-1.5">
                                            ₩ {it.price.toLocaleString()}
                                        </p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}

                    {/* 단일 렌탈 주문 시 약정 기간 선택 */}
                    {!isCartMode && singleType === 'rental' && (
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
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
                                • 이번 주문 시 <strong>첫 달 렌탈료 ₩{totalPrice.toLocaleString()}</strong>을 선납하며, 2개월차부터는 매월 계좌이체(세금계산서 발행)로 진행됩니다.
                            </p>
                        </div>
                    )}

                    <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-3">
                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>작품 합계 ({checkoutItems.length}점 · VAT 포함)</span>
                            <span className="font-bold text-charcoal">₩ {totalPrice.toLocaleString()}</span>
                        </div>
                        <div className="flex justify-between items-center text-sm text-gray-600">
                            <span>안전 배송 및 설치</span>
                            <span className="font-medium text-charcoal">별도 협의 (24시간 내 안내)</span>
                        </div>
                        <div className="pt-3.5 border-t border-gray-100 flex justify-between items-center">
                            <span className="font-bold text-sm text-charcoal">
                                {hasRentalItem ? '초기 입금 예정 금액' : '최종 입금 예정 금액'}
                            </span>
                            <span className="font-serif text-2xl font-bold text-accent">
                                ₩ {totalPrice.toLocaleString()}
                            </span>
                        </div>
                    </div>
                </div>

                {/* 배송 및 입금 폼 */}
                <form onSubmit={handleSubmit} className="lg:col-span-7 order-2 bg-white rounded-3xl p-6 sm:p-8 border border-gray-100 shadow-sm space-y-7">
                    <div>
                        <h2 className="text-xs font-bold mb-5 border-b border-black/10 pb-2 text-charcoal">
                            주문자 · 배송지 정보
                        </h2>
                        <div className="space-y-4">
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                                <div>
                                    <label htmlFor="checkout-recipient" className="block text-xs font-bold text-gray-700 mb-1.5">받는 분 *</label>
                                    <input
                                        id="checkout-recipient"
                                        type="text"
                                        autoComplete="name"
                                        required
                                        className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none transition-colors"
                                        value={formData.recipient}
                                        onChange={(e) => setFormData({ ...formData, recipient: e.target.value })}
                                        placeholder="성함 또는 담당자명"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="checkout-phone" className="block text-xs font-bold text-gray-700 mb-1.5">연락처 * (주문 조회 시 사용)</label>
                                    <input
                                        id="checkout-phone"
                                        type="tel"
                                        autoComplete="tel"
                                        inputMode="tel"
                                        required
                                        className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none transition-colors"
                                        value={formData.phone}
                                        onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                        placeholder="010-0000-0000"
                                    />
                                </div>
                            </div>

                            {!isAuthenticated && (
                                <div>
                                    <label htmlFor="checkout-guest-email" className="block text-xs font-bold text-gray-700 mb-1.5">이메일 (선택 · 세금계산서/안내 수신용)</label>
                                    <input
                                        id="checkout-guest-email"
                                        type="email"
                                        autoComplete="email"
                                        inputMode="email"
                                        className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none transition-colors"
                                        value={formData.guestEmail}
                                        onChange={(e) => setFormData({ ...formData, guestEmail: e.target.value })}
                                        placeholder="example@company.co.kr"
                                    />
                                </div>
                            )}

                            <div>
                                <label htmlFor="checkout-zipcode" className="block text-xs font-bold text-gray-700 mb-1.5">우편번호 및 기본 주소 *</label>
                                <div className="flex gap-2 mb-2.5">
                                    <input
                                        id="checkout-zipcode"
                                        type="text"
                                        autoComplete="postal-code"
                                        inputMode="numeric"
                                        required
                                        className="w-32 px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none bg-gray-50"
                                        value={formData.zipCode}
                                        onChange={(e) => setFormData({ ...formData, zipCode: e.target.value })}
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
                                    autoComplete="street-address"
                                    required
                                    aria-label="기본 주소"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none"
                                    value={formData.address}
                                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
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
                                    onChange={(e) => setFormData({ ...formData, detailAddress: e.target.value })}
                                    placeholder="동, 호수, 층수 등"
                                />
                            </div>

                            {isAuthenticated && (
                                <label className="flex items-center gap-2 pt-1 cursor-pointer">
                                    <input
                                        type="checkbox"
                                        className="w-4 h-4 rounded border-gray-300 text-black focus:ring-black"
                                        checked={formData.saveAddress}
                                        onChange={(e) => setFormData({ ...formData, saveAddress: e.target.checked })}
                                    />
                                    <span className="text-xs sm:text-sm text-gray-700">이 배송지를 기본 배송지로 저장</span>
                                </label>
                            )}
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
                                autoComplete="name"
                                required
                                className="w-full px-4 py-3 rounded-xl border border-gray-200 text-sm focus:border-black outline-none"
                                value={formData.depositorName}
                                onChange={(e) => setFormData({ ...formData, depositorName: e.target.value })}
                                placeholder="실제 입금하실 성함 또는 법인명"
                            />
                            <p className="text-xs text-gray-500 mt-1.5">법인 세금계산서 발급이 필요하신 경우 입금자명에 법인명을 적어주세요.</p>
                        </div>
                    </div>

                    {/* 필수 약관 및 개인정보 분리 동의 */}
                    <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200 space-y-2.5">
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
                                </Link>
                                을 확인하였으며 신청 진행에 동의합니다. <strong className="text-accent">(필수)</strong>
                            </span>
                        </label>
                        <label className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-700 cursor-pointer">
                            <input
                                type="checkbox"
                                checked={agreedPrivacy}
                                onChange={(e) => setAgreedPrivacy(e.target.checked)}
                                className="mt-0.5 w-4 h-4 rounded border-gray-300 text-black focus:ring-black"
                            />
                            <span>
                                주문·배송 및 정산 처리를 위한{' '}
                                <Link href="/privacy" target="_blank" className="underline font-bold text-charcoal">
                                    개인정보 수집·이용 및 국외 이전(개인정보처리방침)
                                </Link>
                                에 동의합니다. <strong className="text-accent">(필수)</strong>
                            </span>
                        </label>
                    </div>

                    {error && (
                        <div role="alert" className="bg-red-50 p-4 rounded-xl text-sm text-red-700 font-medium border border-red-200">
                            {error}
                        </div>
                    )}

                    {hasPurchaseItem && hasRentalItem && (
                        <div className="p-4 rounded-2xl bg-[#F4F1EE]/80 border border-gray-200 text-xs space-y-1.5">
                            <div className="flex justify-between text-gray-700">
                                <span>구매 작품 소계</span>
                                <span className="font-mono font-bold">₩ {purchaseSubtotal.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between text-gray-700">
                                <span>렌탈 첫 달 선납 소계</span>
                                <span className="font-mono font-bold">₩ {rentalSubtotal.toLocaleString()}</span>
                            </div>
                            <div className="flex justify-between text-[#8f6f2e] font-bold pt-1 border-t border-gray-200">
                                <span>2개월차~ 월 정기 렌탈료</span>
                                <span className="font-mono">월 ₩ {rentalSubtotal.toLocaleString()}</span>
                            </div>
                        </div>
                    )}

                    <button
                        type="submit"
                        disabled={isLoading || isArtworkLoading || !agreedTerms || !agreedPrivacy}
                        className="w-full py-4.5 bg-black text-white text-sm font-bold rounded-full hover:bg-accent hover:text-charcoal transition-colors disabled:bg-gray-300 disabled:cursor-not-allowed shadow-lg shadow-black/10"
                    >
                        {isArtworkLoading
                            ? '작품 정보 불러오는 중...'
                            : isLoading
                            ? '주문 접수 중...'
                            : `₩ ${totalPrice.toLocaleString()} 주문 접수하기 (무통장 입금)`}
                    </button>
                    {(!agreedTerms || !agreedPrivacy) && !isLoading && !isArtworkLoading && (
                        <p className="text-xs text-gray-600 text-center">
                            필수 이용약관 및 개인정보 수집·이용에 모두 동의해 주세요.
                        </p>
                    )}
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
