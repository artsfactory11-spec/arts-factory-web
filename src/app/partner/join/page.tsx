'use client';

import { useState, useEffect, useRef, Suspense } from 'react';
import { motion } from 'framer-motion';
import {
    applyForPartner,
    applyForLogisticsPartner,
    getArtistProfileById,
} from '@/app/actions/user';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import { useSession } from 'next-auth/react';
import {
    CheckCircle2,
    ArrowRight,
    Upload,
    Loader2,
    X,
    Clock,
    Palette,
    Truck,
} from 'lucide-react';

const VEHICLE_TYPES = [
    '1톤 미술품 전용 탑차',
    '2.5톤 무진동 탑차',
    '3.5톤 무진동 탑차',
    '5톤 무진동 탑차',
    '기타 특수차량',
];

const SERVICE_REGIONS = [
    '수도권 (서울·경기·인천)',
    '충청·대전',
    '전라·광주',
    '경상·부산/대구',
    '강원·제주',
];

function normalizeUrl(raw: string): string {
    const t = raw.trim();
    if (!t) return '';
    return /^https?:\/\//i.test(t) ? t : `https://${t}`;
}

function PartnerJoinInner() {
    const router = useRouter();
    const searchParams = useSearchParams();
    const { data: session, status: authStatus, update: updateSession } = useSession();
    const initialType = searchParams.get('type') === 'logistics' ? 'logistics' : 'artist';
    const [partnerType, setPartnerType] = useState<'artist' | 'logistics'>(initialType);

    const [loading, setLoading] = useState(false);
    const [uploadingPhoto, setUploadingPhoto] = useState(false);
    const [avatarUrl, setAvatarUrl] = useState('');
    const [initialAvatarUrl, setInitialAvatarUrl] = useState('');
    const [prefill, setPrefill] = useState({
        specialty: '',
        region: '',
        material: '',
        instagram_url: '',
        blog_url: '',
        bio: '',
    });

    // 물류차량 파트너 폼 상태
    const [companyName, setCompanyName] = useState('');
    const [driverPhone, setDriverPhone] = useState('');
    const [vehicleType, setVehicleType] = useState(VEHICLE_TYPES[0]);
    const [vehicleNumber, setVehicleNumber] = useState('');
    const [serviceRegions, setServiceRegions] = useState<string[]>(['전라·광주']);
    const [hasLiftGate, setHasLiftGate] = useState(false);
    const [hasCargoInsurance, setHasCargoInsurance] = useState(false);
    const [logisticsBio, setLogisticsBio] = useState('');

    const [error, setError] = useState('');
    const [success, setSuccess] = useState(false);
    const [agreedPrivacy, setAgreedPrivacy] = useState(false);
    const newlyUploadedAvatarsRef = useRef<string[]>([]);
    const submittedRef = useRef(false);

    useEffect(() => {
        if (searchParams.get('type') === 'logistics') {
            setPartnerType('logistics');
        }
    }, [searchParams]);

    useEffect(() => {
        return () => {
            if (!submittedRef.current && newlyUploadedAvatarsRef.current.length > 0) {
                Promise.allSettled(newlyUploadedAvatarsRef.current.map((url) => deleteStorageFileByUrl(url)));
            }
        };
    }, []);

    const isAlreadyApproved =
        authStatus === 'authenticated' &&
        (session?.user?.role === 'admin' ||
            (session?.user?.role === 'partner' && session?.user?.status === 'approved'));

    useEffect(() => {
        if (authStatus === 'unauthenticated') {
            router.push('/login?callbackUrl=/partner/join');
        } else if (isAlreadyApproved) {
            router.replace('/partner');
        }
    }, [authStatus, isAlreadyApproved, router]);

    // 반려 후 재신청 시 기존 신청 내역 자동 복원
    useEffect(() => {
        if (authStatus !== 'authenticated' || !session?.user?.id || session?.user?.status !== 'rejected') return;
        let active = true;
        getArtistProfileById(session.user.id).then((res) => {
            if (!active || !res.success || !res.artist) return;
            const a = res.artist;
            setPrefill((prev) => ({
                specialty: prev.specialty || a.artist_specialty || '',
                region: prev.region || a.activity_region || '',
                material: prev.material || a.activity_material || '',
                instagram_url: prev.instagram_url || a.instagram_url || '',
                blog_url: prev.blog_url || a.blog_url || '',
                bio: prev.bio || a.artist_bio || '',
            }));
            if (a.avatar_url) {
                setAvatarUrl((prev) => prev || a.avatar_url || '');
                setInitialAvatarUrl((prev) => prev || a.avatar_url || '');
            }
        });
        return () => {
            active = false;
        };
    }, [authStatus, session?.user?.id, session?.user?.status]);

    const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        setUploadingPhoto(true);
        setError('');
        try {
            const res = await uploadImageAsWebP(file, 'profiles', {
                maxSizeMB: 0.8,
                maxWidthOrHeight: 1200,
            });
            // 이전 임시 업로드본이 있다면 정리
            if (avatarUrl && avatarUrl !== initialAvatarUrl) {
                deleteStorageFileByUrl(avatarUrl).catch(() => {});
                newlyUploadedAvatarsRef.current = newlyUploadedAvatarsRef.current.filter((u) => u !== avatarUrl);
            }
            newlyUploadedAvatarsRef.current.push(res.downloadURL);
            setAvatarUrl(res.downloadURL);
        } catch (err) {
            setError(err instanceof Error ? err.message : '이미지 업로드에 실패했습니다.');
        } finally {
            setUploadingPhoto(false);
            e.target.value = '';
        }
    };

    const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (!session?.user) return;
        if (!agreedPrivacy) {
            setError('파트너 입점 심사를 위한 개인정보 수집·이용에 동의해 주세요.');
            return;
        }

        setLoading(true);
        setError('');

        if (partnerType === 'logistics') {
            const res = await applyForLogisticsPartner({
                companyName,
                phone: driverPhone,
                vehicleType,
                vehicleNumber,
                serviceRegions,
                hasLiftGate,
                hasCargoInsurance,
                bio: logisticsBio,
                agreedPrivacy,
            });
            if (res.success) {
                submittedRef.current = true;
                setSuccess(true);
                updateSession().catch(() => {});
            } else {
                setError(res.error || '신청 중 오류가 발생했습니다.');
            }
            setLoading(false);
            return;
        }

        const formData = new FormData(e.currentTarget);
        const data = {
            artist_specialty: (formData.get('specialty') as string) || '',
            activity_region: (formData.get('region') as string) || '',
            activity_material: (formData.get('material') as string) || '',
            artist_bio: (formData.get('bio') as string) || '',
            instagram_url: normalizeUrl((formData.get('instagram_url') as string) || ''),
            blog_url: normalizeUrl((formData.get('blog_url') as string) || ''),
            avatar_url: avatarUrl,
            agreedPrivacy,
        };

        const res = await applyForPartner(session.user.id, data);
        if (res.success) {
            submittedRef.current = true;
            newlyUploadedAvatarsRef.current = newlyUploadedAvatarsRef.current.filter((u) => u !== avatarUrl);
            if (newlyUploadedAvatarsRef.current.length > 0) {
                Promise.allSettled(newlyUploadedAvatarsRef.current.map((u) => deleteStorageFileByUrl(u)));
                newlyUploadedAvatarsRef.current = [];
            }
            if (initialAvatarUrl && initialAvatarUrl !== avatarUrl) {
                deleteStorageFileByUrl(initialAvatarUrl).catch(() => {});
            }
            setSuccess(true);
            updateSession().catch(() => {});
        } else {
            setError(res.error || '신청 중 오류가 발생했습니다.');
        }
        setLoading(false);
    };

    if (authStatus !== 'authenticated' || isAlreadyApproved) {
        return (
            <main className="min-h-screen bg-surface flex items-center justify-center p-6">
                <div className="flex items-center gap-2 text-sm text-gray-600 font-medium">
                    <Loader2 className="w-5 h-5 animate-spin" />
                    계정 상태를 확인하는 중입니다...
                </div>
            </main>
        );
    }

    if (session?.user?.status === 'pending' && !success) {
        return (
            <main className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 text-center grain">
                <div className="max-w-md w-full bg-white rounded-[36px] p-10 border border-gray-100 shadow-xl space-y-6">
                    <div className="w-16 h-16 bg-amber-100 text-amber-700 rounded-full flex items-center justify-center mx-auto">
                        <Clock className="w-8 h-8" />
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-serif text-charcoal">
                        파트너 입점 심사가 진행 중입니다
                    </h1>
                    <p className="text-gray-600 text-sm leading-relaxed">
                        이미 접수된 파트너 입점 신청을 관리자가 검토하고 있습니다. 승인 완료 시 마이페이지와 사이트 알림으로 안내해 드립니다.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                        <Link
                            href="/mypage"
                            className="flex-1 py-3.5 bg-charcoal text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                        >
                            마이페이지 확인
                        </Link>
                        <Link
                            href="/partner"
                            className="flex-1 py-3.5 bg-gray-100 text-charcoal rounded-full text-sm font-bold hover:bg-gray-200 transition-colors"
                        >
                            파트너 안내로
                        </Link>
                    </div>
                </div>
            </main>
        );
    }

    if (success) {
        return (
            <main className="min-h-screen bg-surface flex flex-col items-center justify-center p-6 text-center grain">
                <motion.div
                    initial={{ opacity: 0, scale: 0.95 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className="max-w-md w-full bg-white rounded-[36px] p-10 border border-gray-100 shadow-xl space-y-6"
                >
                    <div className="w-20 h-20 bg-charcoal text-accent rounded-full flex items-center justify-center mx-auto shadow-lg">
                        <CheckCircle2 className="w-9 h-9" />
                    </div>
                    <h1 className="text-3xl font-serif text-charcoal">
                        입점 신청이 완료되었습니다
                    </h1>
                    <p className="text-gray-600 text-sm sm:text-base leading-relaxed">
                        관리자 검토 및 승인 후 파트너 대시보드에서 작품을 등록하실 수 있습니다.<br />
                        승인 결과는 마이페이지와 사이트 알림으로 안내해 드립니다.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                        <Link
                            href="/mypage"
                            className="flex-1 py-3.5 bg-charcoal text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                        >
                            마이페이지 확인
                        </Link>
                        <Link
                            href="/"
                            className="flex-1 py-3.5 border border-gray-200 text-charcoal rounded-full text-sm font-bold hover:border-black transition-colors"
                        >
                            홈으로 돌아가기
                        </Link>
                    </div>
                </motion.div>
            </main>
        );
    }

    return (
        <main className="min-h-screen bg-surface grain">
            <header className="pt-8 sm:pt-12 pb-12 px-6 lg:px-12">
                <div className="max-w-4xl mx-auto text-center">
                    <span className="text-xs font-black tracking-[0.25em] text-accent uppercase mb-4 block">
                        {partnerType === 'logistics' ? '파트너 물류차량 등록' : '파트너 작가 입점'}
                    </span>
                    <h1 className="text-4xl sm:text-6xl font-serif font-light tracking-tight text-charcoal mb-5">
                        {partnerType === 'logistics' ? '물류차량 파트너 신청' : '작가 입점 신청'}
                    </h1>
                    <p className="max-w-xl mx-auto text-base sm:text-lg text-gray-600 leading-relaxed">
                        {partnerType === 'logistics'
                            ? `${session?.user?.name}님, 아트팩토리 배차 연계를 위한 차량 및 활동 권역 정보를 입력해 주세요.`
                            : `${session?.user?.name}님, 아트팩토리와 함께할 작가님의 작업 세계와 포트폴리오를 소개해 주세요.`}
                    </p>
                </div>
            </header>

            <section className="px-6 lg:px-12 py-12 sm:py-16 bg-white rounded-t-[48px] border-t border-gray-100">
                <div className="max-w-2xl mx-auto space-y-8">
                    {/* 파트너 유형 선택기 */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <button
                            type="button"
                            onClick={() => {
                                setPartnerType('artist');
                                setError('');
                            }}
                            aria-pressed={partnerType === 'artist'}
                            className={`p-5 rounded-3xl border-2 text-left transition-all flex items-start gap-3.5 ${
                                partnerType === 'artist'
                                    ? 'border-charcoal bg-charcoal text-white shadow-lg'
                                    : 'border-gray-100 bg-gray-50 text-charcoal hover:border-gray-300'
                            }`}
                        >
                            <div
                                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                                    partnerType === 'artist' ? 'bg-white/15 text-accent' : 'bg-white text-charcoal'
                                }`}
                            >
                                <Palette className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="font-bold text-sm">작가 파트너 입점</p>
                                <p className={`text-xs mt-1 ${partnerType === 'artist' ? 'text-gray-300' : 'text-gray-500'}`}>
                                    작품 등록·렌탈·판매 정산 관리
                                </p>
                            </div>
                        </button>

                        <button
                            type="button"
                            onClick={() => {
                                setPartnerType('logistics');
                                setError('');
                            }}
                            aria-pressed={partnerType === 'logistics'}
                            className={`p-5 rounded-3xl border-2 text-left transition-all flex items-start gap-3.5 ${
                                partnerType === 'logistics'
                                    ? 'border-charcoal bg-charcoal text-white shadow-lg'
                                    : 'border-gray-100 bg-gray-50 text-charcoal hover:border-gray-300'
                            }`}
                        >
                            <div
                                className={`w-10 h-10 rounded-2xl flex items-center justify-center shrink-0 ${
                                    partnerType === 'logistics' ? 'bg-accent text-charcoal' : 'bg-white text-[#9e7c38]'
                                }`}
                            >
                                <Truck className="w-5 h-5" />
                            </div>
                            <div>
                                <p className="font-bold text-sm">물류차량 파트너 신청</p>
                                <p className={`text-xs mt-1 ${partnerType === 'logistics' ? 'text-gray-300' : 'text-gray-500'}`}>
                                    미술품 배차·운송 일정·작업지시서 연동
                                </p>
                            </div>
                        </button>
                    </div>

                    <form onSubmit={handleSubmit} className="space-y-8">
                        {error && (
                            <div className="p-4 bg-red-50 text-red-600 text-sm font-semibold rounded-2xl border border-red-100">
                                {error}
                            </div>
                        )}

                        {partnerType === 'logistics' ? (
                            <div className="space-y-6">
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label htmlFor="lp-company" className="text-xs font-bold text-gray-700 mb-2 block">
                                            업체명 또는 기사 성함 <span className="text-accent">*</span>
                                        </label>
                                        <input
                                            id="lp-company"
                                            type="text"
                                            required
                                            value={companyName}
                                            onChange={(e) => setCompanyName(e.target.value)}
                                            placeholder="예: 아트무빙 / 홍길동"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all"
                                        />
                                    </div>
                                    <div>
                                        <label htmlFor="lp-phone" className="text-xs font-bold text-gray-700 mb-2 block">
                                            연락처 <span className="text-accent">*</span>
                                        </label>
                                        <input
                                            id="lp-phone"
                                            type="tel"
                                            inputMode="tel"
                                            required
                                            value={driverPhone}
                                            onChange={(e) => setDriverPhone(e.target.value)}
                                            placeholder="010-0000-0000"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all"
                                        />
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                    <div>
                                        <label htmlFor="lp-vehicle-type" className="text-xs font-bold text-gray-700 mb-2 block">
                                            차량 종류 / 톤수 <span className="text-accent">*</span>
                                        </label>
                                        <select
                                            id="lp-vehicle-type"
                                            value={vehicleType}
                                            onChange={(e) => setVehicleType(e.target.value)}
                                            className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all"
                                        >
                                            {VEHICLE_TYPES.map((vt) => (
                                                <option key={vt} value={vt}>
                                                    {vt}
                                                </option>
                                            ))}
                                        </select>
                                    </div>
                                    <div>
                                        <label htmlFor="lp-vehicle-num" className="text-xs font-bold text-gray-700 mb-2 block">
                                            차량번호 <span className="text-accent">*</span>
                                        </label>
                                        <input
                                            id="lp-vehicle-num"
                                            type="text"
                                            required
                                            value={vehicleNumber}
                                            onChange={(e) => setVehicleNumber(e.target.value)}
                                            placeholder="예: 광주 80아 1234"
                                            className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all"
                                        />
                                    </div>
                                </div>

                                <div>
                                    <p className="text-xs font-bold text-gray-700 mb-2">
                                        활동 가능 권역 (복수 선택) <span className="text-accent">*</span>
                                    </p>
                                    <div className="flex flex-wrap gap-2">
                                        {SERVICE_REGIONS.map((region) => {
                                            const selected = serviceRegions.includes(region);
                                            return (
                                                <button
                                                    key={region}
                                                    type="button"
                                                    onClick={() =>
                                                        setServiceRegions((prev) =>
                                                            selected
                                                                ? prev.filter((r) => r !== region)
                                                                : [...prev, region]
                                                        )
                                                    }
                                                    className={`px-3.5 py-2 rounded-full text-xs font-bold border transition-colors ${
                                                        selected
                                                            ? 'bg-charcoal text-white border-charcoal'
                                                            : 'bg-gray-50 text-gray-700 border-gray-200 hover:border-black'
                                                    }`}
                                                >
                                                    {region}
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>

                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                                    <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-gray-700 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={hasLiftGate}
                                            onChange={(e) => setHasLiftGate(e.target.checked)}
                                            className="w-4 h-4 rounded border-gray-300"
                                        />
                                        <span className="font-semibold">파워 리프트 장착</span>
                                    </label>
                                    <label className="flex items-center gap-2.5 p-3.5 rounded-2xl bg-gray-50 border border-gray-200 text-xs sm:text-sm text-gray-700 cursor-pointer">
                                        <input
                                            type="checkbox"
                                            checked={hasCargoInsurance}
                                            onChange={(e) => setHasCargoInsurance(e.target.checked)}
                                            className="w-4 h-4 rounded border-gray-300"
                                        />
                                        <span className="font-semibold">적재물배상책임보험 가입</span>
                                    </label>
                                </div>

                                <div>
                                    <label htmlFor="lp-bio" className="text-xs font-bold text-gray-700 mb-2 block">
                                        추가 안내 / 경력 사항 (선택)
                                    </label>
                                    <textarea
                                        id="lp-bio"
                                        rows={4}
                                        value={logisticsBio}
                                        onChange={(e) => setLogisticsBio(e.target.value)}
                                        className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all resize-none"
                                        placeholder="미술품 운송 경력, 보유 완충재·장비, 배차 가능 요일 등을 자유롭게 입력해 주세요."
                                    />
                                </div>
                            </div>
                        ) : (
                            <div className="space-y-8">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label htmlFor="pj-specialty" className="text-xs font-bold text-gray-700 mb-2 block">
                                    전문 분야 <span className="text-accent">*</span>
                                </label>
                                <input
                                    id="pj-specialty"
                                    required
                                    name="specialty"
                                    type="text"
                                    value={prefill.specialty}
                                    onChange={(e) => setPrefill((p) => ({ ...p, specialty: e.target.value }))}
                                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all"
                                    placeholder="예: 서양화, 한국화, 조각, 사진"
                                />
                            </div>
                            <div>
                                <label htmlFor="pj-region" className="text-xs font-bold text-gray-700 mb-2 block">
                                    주요 활동 지역 <span className="text-accent">*</span>
                                </label>
                                <input
                                    id="pj-region"
                                    required
                                    name="region"
                                    type="text"
                                    value={prefill.region}
                                    onChange={(e) => setPrefill((p) => ({ ...p, region: e.target.value }))}
                                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all"
                                    placeholder="예: 광주, 서울, 부산 등"
                                />
                            </div>
                        </div>

                        <div>
                            <label htmlFor="pj-material" className="text-xs font-bold text-gray-700 mb-2 block">
                                주요 재료 · 기법 (선택)
                            </label>
                            <input
                                id="pj-material"
                                name="material"
                                type="text"
                                value={prefill.material}
                                onChange={(e) => setPrefill((p) => ({ ...p, material: e.target.value }))}
                                className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all"
                                placeholder="예: 캔버스에 유채, 한지에 수묵담채, 혼합재료"
                            />
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div>
                                <label htmlFor="pj-insta" className="text-xs font-bold text-gray-700 mb-2 block">
                                    인스타그램 / 포트폴리오 링크 (선택)
                                </label>
                                <input
                                    id="pj-insta"
                                    name="instagram_url"
                                    type="text"
                                    value={prefill.instagram_url}
                                    onChange={(e) => setPrefill((p) => ({ ...p, instagram_url: e.target.value }))}
                                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all"
                                    placeholder="https://instagram.com/..."
                                />
                            </div>
                            <div>
                                <label htmlFor="pj-blog" className="text-xs font-bold text-gray-700 mb-2 block">
                                    홈페이지 / 블로그 링크 (선택)
                                </label>
                                <input
                                    id="pj-blog"
                                    name="blog_url"
                                    type="text"
                                    value={prefill.blog_url}
                                    onChange={(e) => setPrefill((p) => ({ ...p, blog_url: e.target.value }))}
                                    className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all"
                                    placeholder="https://..."
                                />
                            </div>
                        </div>

                        {/* 대표 작품 / 프로필 사진 첨부 */}
                        <div>
                            <label className="text-xs font-bold text-gray-700 mb-2 block">
                                대표 작품 또는 작가 프로필 이미지 (선택)
                            </label>
                            {avatarUrl ? (
                                <div className="relative inline-block">
                                    <div className="w-36 h-36 rounded-2xl overflow-hidden border border-gray-200 relative bg-gray-50">
                                        <Image src={avatarUrl} alt="첨부 이미지" fill className="object-cover" />
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => {
                                            const prev = avatarUrl;
                                            setAvatarUrl('');
                                            // 기존 DB 저장 이미지는 신청서 제출 성공 시에만 MinIO에서 삭제(중도 이탈 시 404 방지)
                                            if (prev && prev !== initialAvatarUrl) {
                                                deleteStorageFileByUrl(prev).catch(() => {});
                                            }
                                        }}
                                        aria-label="첨부 이미지 제거"
                                        className="absolute -top-2 -right-2 w-7 h-7 rounded-full bg-black text-white flex items-center justify-center shadow"
                                    >
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                            ) : (
                                <label className="flex items-center justify-center gap-2.5 w-full py-5 border-2 border-dashed border-gray-200 rounded-2xl text-sm font-bold text-gray-600 hover:border-black hover:text-black cursor-pointer transition-colors">
                                    {uploadingPhoto ? (
                                        <>
                                            <Loader2 className="w-4 h-4 animate-spin" />
                                            이미지 업로드 중...
                                        </>
                                    ) : (
                                        <>
                                            <Upload className="w-4 h-4 text-accent" />
                                            대표 이미지 파일 선택 (자동 WebP 압축)
                                        </>
                                    )}
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={handlePhotoUpload}
                                        disabled={uploadingPhoto}
                                        className="hidden"
                                    />
                                </label>
                            )}
                        </div>

                        <div>
                            <label htmlFor="pj-bio" className="text-xs font-bold text-gray-700 mb-2 block">
                                작가 소개 및 주요 경력 <span className="text-accent">*</span>
                            </label>
                            <textarea
                                id="pj-bio"
                                required
                                name="bio"
                                rows={5}
                                value={prefill.bio}
                                onChange={(e) => setPrefill((p) => ({ ...p, bio: e.target.value }))}
                                className="w-full bg-gray-50 border border-gray-200 rounded-2xl px-4 py-3 text-sm focus:bg-white focus:outline-none focus:border-black transition-all resize-none"
                                placeholder="작가님의 작업 철학, 주요 전시 경력 등을 자유롭게 작성해 주세요."
                            />
                        </div>
                            </div>
                        )}

                        <div className="p-4 rounded-2xl bg-gray-50 border border-gray-200">
                            <label className="flex items-start gap-2.5 text-xs sm:text-sm text-gray-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={agreedPrivacy}
                                    onChange={(e) => setAgreedPrivacy(e.target.checked)}
                                    className="mt-0.5 w-4 h-4 rounded border-gray-300 text-black focus:ring-black"
                                />
                                <span>
                                    파트너 입점 심사 및 업무 연계를 위해{' '}
                                    <Link href="/privacy" target="_blank" className="underline font-bold text-charcoal">
                                        개인정보처리방침
                                    </Link>
                                    에 따른 정보 수집 및 이용에 동의합니다. <strong className="text-accent">(필수)</strong>
                                </span>
                            </label>
                        </div>

                        <div className="pt-4">
                            <button
                                type="submit"
                                disabled={loading || (partnerType === 'artist' && uploadingPhoto) || !agreedPrivacy}
                                className="w-full flex items-center justify-center gap-3 py-4.5 bg-charcoal text-white rounded-full text-sm font-black hover:bg-accent hover:text-charcoal transition-all shadow-xl disabled:opacity-50"
                            >
                                {loading ? '신청 접수 중...' : (
                                    <>
                                        <span>
                                            {partnerType === 'logistics'
                                                ? '물류차량 파트너 신청서 제출'
                                                : '작가 입점 신청서 제출'}
                                        </span>
                                        <ArrowRight className="w-4 h-4" />
                                    </>
                                )}
                            </button>
                        </div>
                    </form>
                </div>
            </section>
        </main>
    );
}

export default function PartnerJoinPage() {
    return (
        <Suspense
            fallback={
                <main className="min-h-screen bg-surface flex items-center justify-center p-6">
                    <Loader2 className="w-5 h-5 animate-spin text-gray-500" />
                </main>
            }
        >
            <PartnerJoinInner />
        </Suspense>
    );
}
