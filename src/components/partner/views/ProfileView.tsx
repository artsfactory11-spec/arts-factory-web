"use client";

import React, { useState, useRef, useEffect } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { uploadImageAsWebP, deleteStorageFileByUrl } from '@/lib/upload';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import {
    Mail,
    Phone,
    Camera,
    Save,
    Plus,
    Loader2,
    CheckCircle2,
    FileText,
    Instagram,
    Youtube,
    Globe,
    Video,
    Landmark,
    ExternalLink,
    Trash2,
} from 'lucide-react';
import { updateArtistProfile, getArtistProfileById } from '@/app/actions/user';

function normalizeUrlInput(raw: string, platform?: 'instagram' | 'youtube' | 'tiktok'): string {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('@')) {
        const handle = trimmed.replace(/^@+/, '').trim();
        if (!handle) return '';
        if (platform === 'instagram') return `https://instagram.com/${handle}`;
        if (platform === 'youtube') return `https://youtube.com/@${handle}`;
        if (platform === 'tiktok') return `https://www.tiktok.com/@${handle}`;
    }
    if (/^https?:\/\//i.test(trimmed)) return trimmed;
    return `https://${trimmed}`;
}

const ProfileView = ({ artistId }: { artistId: string }) => {
    const router = useRouter();
    const toast = useToast();
    const confirm = useConfirm();
    const [initialLoading, setInitialLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [uploadingType, setUploadingType] = useState<'avatar' | 'signature' | null>(null);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState('');
    const [avatarPreview, setAvatarPreview] = useState<string>("");
    const [signaturePreview, setSignaturePreview] = useState<string | null>(null);

    const avatarInputRef = useRef<HTMLInputElement>(null);
    const signatureInputRef = useRef<HTMLInputElement>(null);

    const [profile, setProfile] = useState({
        name: '',
        specialty: '',
        bio: '',
        email: '',
        phone: '',
        instagram: '',
        youtube: '',
        blog: '',
        tiktok: '',
        activity: {
            exhibitions: '',
            region: '',
            material: ''
        },
        settlementBank: {
            bankName: '',
            accountNumber: '',
            accountHolder: '',
            taxType: 'individual_33' as 'individual_33' | 'business_vat',
            businessNumber: '',
        }
    });

    useEffect(() => {
        let active = true;
        const fetchProfile = async () => {
            const res = await getArtistProfileById(artistId);
            if (active && res.success && res.artist) {
                const a = res.artist;
                setProfile({
                    name: a.name || '',
                    specialty: a.artist_specialty || '',
                    bio: a.artist_bio || '',
                    email: a.email || '',
                    phone: a.phone || '',
                    instagram: a.instagram_url || '',
                    youtube: a.youtube_url || '',
                    blog: a.blog_url || '',
                    tiktok: a.tiktok_url || '',
                    activity: {
                        exhibitions: a.activity_exhibitions || '',
                        region: a.activity_region || '',
                        material: a.activity_material || ''
                    },
                    settlementBank: {
                        bankName: a.settlement_bank?.bankName || '',
                        accountNumber: a.settlement_bank?.accountNumber || '',
                        accountHolder: a.settlement_bank?.accountHolder || a.name || '',
                        taxType: a.settlement_bank?.taxType === 'business_vat' ? 'business_vat' : 'individual_33',
                        businessNumber: a.settlement_bank?.businessNumber || '',
                    }
                });
                setAvatarPreview(a.avatar_url || '');
                setSignaturePreview(a.signature_url || null);
            } else if (active && !res.success) {
                setError(res.error || '작가 프로필을 불러오지 못했습니다. 새로고침 후 다시 시도해 주세요.');
            }
            if (active) setInitialLoading(false);
        };
        fetchProfile();
        return () => {
            active = false;
        };
    }, [artistId]);

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const { name, value } = e.target;
        if (name.startsWith('activity.')) {
            const field = name.split('.')[1];
            setProfile(prev => ({
                ...prev,
                activity: { ...prev.activity, [field]: value }
            }));
        } else if (name.startsWith('bank.')) {
            const field = name.split('.')[1];
            setProfile(prev => ({
                ...prev,
                settlementBank: { ...prev.settlementBank, [field]: value }
            }));
        } else {
            setProfile(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>, type: 'avatar' | 'signature') => {
        const file = e.target.files?.[0];
        if (!file) return;

        const prevUrl = type === 'avatar' ? avatarPreview : signaturePreview;
        setUploadingType(type);
        setError('');
        try {
            const { downloadURL } = await uploadImageAsWebP(file, 'profiles', {
                maxSizeMB: 0.5,
                maxWidthOrHeight: 800
            });

            const res = await updateArtistProfile(artistId, {
                [type === 'avatar' ? 'avatar_url' : 'signature_url']: downloadURL
            });
            if (!res.success) {
                await deleteStorageFileByUrl(downloadURL);
                throw new Error(res.error || '이미지 저장에 실패했습니다.');
            }

            if (type === 'avatar') setAvatarPreview(downloadURL);
            else setSignaturePreview(downloadURL);

            if (prevUrl && prevUrl !== downloadURL) {
                deleteStorageFileByUrl(prevUrl).catch(() => {});
            }
            toast.success(type === 'avatar' ? '프로필 사진이 변경되었습니다.' : '작가 서명이 등록되었습니다.');
            router.refresh();
        } catch (err: unknown) {
            console.error("Image upload failed:", err);
            const msg = err instanceof Error ? err.message : '이미지 업로드에 실패했습니다.';
            setError(msg);
            toast.error(msg);
        } finally {
            setUploadingType(null);
            e.target.value = '';
        }
    };

    const handleRemoveImage = async (type: 'avatar' | 'signature') => {
        const prevUrl = type === 'avatar' ? avatarPreview : signaturePreview;
        if (!prevUrl) return;
        const ok = await confirm({
            title: type === 'avatar' ? '프로필 사진을 제거할까요?' : '작가 서명 이미지를 제거할까요?',
            message: '제거된 이미지는 즉시 공개 작가 프로필에서 내려갑니다.',
            confirmText: '제거',
            cancelText: '취소',
            danger: true,
        });
        if (!ok) return;
        setUploadingType(type);
        setError('');
        try {
            const res = await updateArtistProfile(artistId, {
                [type === 'avatar' ? 'avatar_url' : 'signature_url']: '',
            });
            if (!res.success) {
                throw new Error(res.error || '이미지 제거에 실패했습니다.');
            }
            if (type === 'avatar') setAvatarPreview('');
            else setSignaturePreview(null);
            deleteStorageFileByUrl(prevUrl).catch(() => {});
            toast.success(type === 'avatar' ? '프로필 사진이 제거되었습니다.' : '작가 서명이 제거되었습니다.');
            router.refresh();
        } catch (err: unknown) {
            const msg = err instanceof Error ? err.message : '이미지 제거 중 오류가 발생했습니다.';
            setError(msg);
            toast.error(msg);
        } finally {
            setUploadingType(null);
        }
    };

    const handleSave = async () => {
        if (!profile.name.trim()) {
            const msg = '작가 활동명은 비워둘 수 없습니다.';
            setError(msg);
            toast.error(msg);
            return;
        }
        setSaving(true);
        setError('');
        try {
            const normalizedInsta = normalizeUrlInput(profile.instagram, 'instagram');
            const normalizedYoutube = normalizeUrlInput(profile.youtube, 'youtube');
            const normalizedBlog = normalizeUrlInput(profile.blog);
            const normalizedTiktok = normalizeUrlInput(profile.tiktok, 'tiktok');

            const res = await updateArtistProfile(artistId, {
                name: profile.name,
                email: profile.email,
                phone: profile.phone,
                artist_specialty: profile.specialty,
                artist_bio: profile.bio,
                activity_region: profile.activity.region,
                activity_material: profile.activity.material,
                activity_exhibitions: profile.activity.exhibitions,
                instagram_url: normalizedInsta,
                youtube_url: normalizedYoutube,
                blog_url: normalizedBlog,
                tiktok_url: normalizedTiktok,
                settlement_bank: profile.settlementBank,
            });

            if (res.success) {
                setProfile((prev) => ({
                    ...prev,
                    instagram: normalizedInsta,
                    youtube: normalizedYoutube,
                    blog: normalizedBlog,
                    tiktok: normalizedTiktok,
                }));
                setSuccess(true);
                toast.success('작가 프로필 및 정산 정보가 저장되었습니다.');
                router.refresh();
                setTimeout(() => setSuccess(false), 3000);
            } else {
                setError(res.error || '프로필 저장에 실패했습니다.');
                toast.error(res.error || '프로필 저장에 실패했습니다.');
            }
        } catch (err: unknown) {
            console.error("Failed to save profile:", err);
            setError('프로필 저장 중 오류가 발생했습니다.');
        } finally {
            setSaving(false);
        }
    };

    if (initialLoading) {
        return (
            <div className="w-full h-64 flex flex-col items-center justify-center gap-3">
                <Loader2 className="w-8 h-8 animate-spin text-black" />
                <p className="text-sm text-gray-600 font-medium">작가 프로필을 불러오는 중입니다...</p>
            </div>
        );
    }

    return (
        <div className="space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            {error && (
                <div role="alert" className="p-4 rounded-2xl bg-red-50 text-red-700 border border-red-100 text-sm font-medium">
                    {error}
                </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                {/* Left Column: Avatar and Quick Stats */}
                <div className="space-y-6">
                    <div className="bg-white p-8 rounded-3xl border border-gray-100 shadow-sm flex flex-col items-center">
                        <div className="relative group cursor-pointer" onClick={() => avatarInputRef.current?.click()}>
                            <div className="w-32 h-32 rounded-full bg-gray-50 border-4 border-white overflow-hidden relative shadow-inner">
                                {avatarPreview ? (
                                    <Image
                                        src={avatarPreview}
                                        alt="Artist Avatar"
                                        fill
                                        sizes="128px"
                                        className="object-cover"
                                    />
                                ) : (
                                    <div className="w-full h-full bg-gray-900 text-white flex items-center justify-center font-serif text-4xl font-light">
                                        {(profile.name || 'A').slice(0, 1).toUpperCase()}
                                    </div>
                                )}
                                <div
                                    className={`absolute inset-0 bg-black/45 flex items-center justify-center transition-opacity ${
                                        uploadingType === 'avatar'
                                            ? 'opacity-100'
                                            : 'opacity-0 group-hover:opacity-100'
                                    }`}
                                >
                                    {uploadingType === 'avatar' ? (
                                        <Loader2 className="w-6 h-6 text-white animate-spin" />
                                    ) : (
                                        <Camera className="w-6 h-6 text-white" />
                                    )}
                                </div>
                            </div>
                            <button
                                type="button"
                                title="프로필 이미지 변경"
                                aria-label="프로필 이미지 변경"
                                className="absolute bottom-1 right-1 p-2 bg-black text-white rounded-full border-2 border-white shadow-lg"
                            >
                                <Plus className="w-4 h-4" />
                            </button>
                            <input
                                type="file"
                                ref={avatarInputRef}
                                title="프로필 이미지 업로드"
                                className="hidden"
                                accept="image/*"
                                onClick={(e) => e.stopPropagation()}
                                onChange={(e) => handleImageUpload(e, 'avatar')}
                            />
                        </div>

                        <h3 className="text-xl font-bold text-gray-900 mt-6">{profile.name} 작가</h3>
                        <p className="text-gray-700 text-sm mt-1">{profile.specialty}</p>
                        {avatarPreview && (
                            <button
                                type="button"
                                disabled={uploadingType !== null}
                                onClick={() => handleRemoveImage('avatar')}
                                className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-gray-500 hover:text-red-600 transition-colors disabled:opacity-40"
                            >
                                <Trash2 className="w-3 h-3" /> 프로필 사진 제거
                            </button>
                        )}

                        <Link
                            href={`/artists/${artistId}`}
                            target="_blank"
                            className="mt-4 inline-flex items-center gap-1.5 px-4 py-2 rounded-full bg-gray-100 hover:bg-black hover:text-white text-xs font-bold text-gray-800 transition-colors"
                        >
                            내 공개 포트폴리오 보기 <ExternalLink className="w-3.5 h-3.5" />
                        </Link>

                        {/* Signature Upload Area */}
                        <div className="mt-8 w-full">
                            <p className="text-xs font-bold text-gray-600 uppercase tracking-widest text-center mb-3">작가 시그니처 / 서명</p>
                            <div
                                className="w-full aspect-[3/1] bg-gray-50 rounded-2xl border-2 border-dashed border-gray-200 flex flex-col items-center justify-center cursor-pointer hover:bg-gray-100 transition-colors overflow-hidden group relative"
                                onClick={() => signatureInputRef.current?.click()}
                            >
                                {uploadingType === 'signature' ? (
                                    <div className="flex flex-col items-center gap-1.5 text-gray-700">
                                        <Loader2 className="w-5 h-5 animate-spin" />
                                        <span className="text-xs font-bold">서명 처리 중...</span>
                                    </div>
                                ) : signaturePreview ? (
                                    <Image
                                        src={signaturePreview}
                                        alt="Signature"
                                        fill
                                        sizes="240px"
                                        className="object-contain p-4"
                                    />
                                ) : (
                                    <>
                                        <FileText className="w-5 h-5 text-gray-500 group-hover:text-gray-600 mb-1" />
                                        <span className="text-xs sm:text-sm text-gray-600">이미지 등록 (WebP)</span>
                                    </>
                                )}
                                <input
                                    type="file"
                                    ref={signatureInputRef}
                                    title="작가 시그니처 업로드"
                                    className="hidden"
                                    accept="image/*"
                                    onClick={(e) => e.stopPropagation()}
                                    onChange={(e) => handleImageUpload(e, 'signature')}
                                />
                            </div>
                            {signaturePreview && (
                                <button
                                    type="button"
                                    disabled={uploadingType !== null}
                                    onClick={() => handleRemoveImage('signature')}
                                    className="mt-2 mx-auto flex items-center gap-1 text-[11px] font-bold text-gray-500 hover:text-red-600 transition-colors disabled:opacity-40"
                                >
                                    <Trash2 className="w-3 h-3" /> 서명 이미지 제거
                                </button>
                            )}
                        </div>
                    </div>

                    <div className="bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
                        <h4 className="font-bold text-gray-900 mb-4 px-2 tracking-tight">작가 활동 요약</h4>
                        <div className="space-y-4">
                            <div className="space-y-1.5 px-2">
                                <label htmlFor="activity-exhibitions" className="text-xs font-bold text-gray-600 uppercase tracking-widest">누적 전시 기록</label>
                                <textarea
                                    id="activity-exhibitions"
                                    name="activity.exhibitions"
                                    rows={4}
                                    value={profile.activity.exhibitions}
                                    onChange={handleInputChange}
                                    placeholder="예: 2025 개인전 <빛의 정원> (광주)\n2024 KIAF 서울 참여"
                                    className="w-full px-4 py-2.5 bg-gray-50 border-none rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-1 focus:ring-black outline-none transition-all resize-y"
                                />
                            </div>
                            <div className="space-y-1.5 px-2">
                                <label htmlFor="activity-region" className="text-xs font-bold text-gray-600 uppercase tracking-widest">활동 지역</label>
                                <input
                                    type="text"
                                    id="activity-region"
                                    name="activity.region"
                                    value={profile.activity.region}
                                    onChange={handleInputChange}
                                    className="w-full px-4 py-2 bg-gray-50 border-none rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-1 focus:ring-black outline-none transition-all"
                                />
                            </div>
                            <div className="space-y-1.5 px-2">
                                <label htmlFor="activity-material" className="text-xs font-bold text-gray-600 uppercase tracking-widest">주요 매체/재료</label>
                                <input
                                    type="text"
                                    id="activity-material"
                                    name="activity.material"
                                    value={profile.activity.material}
                                    onChange={handleInputChange}
                                    className="w-full px-4 py-2 bg-gray-50 border-none rounded-xl text-sm font-medium text-gray-900 focus:bg-white focus:ring-1 focus:ring-black outline-none transition-all"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                {/* Right Column: Edit Form */}
                <div className="lg:col-span-2 space-y-6">
                    <div className="bg-white p-8 sm:p-10 rounded-3xl border border-gray-100 shadow-sm">
                        <div className="flex items-center justify-between mb-10">
                            <h3 className="text-2xl font-bold text-gray-900 tracking-tight">프로필 상세 정보</h3>
                            <button
                                type="button"
                                onClick={handleSave}
                                disabled={saving}
                                className="flex items-center gap-2 px-6 py-3 bg-black text-white rounded-xl text-sm font-bold hover:bg-gray-800 active:scale-95 transition-all shadow-xl shadow-gray-200 disabled:bg-gray-300"
                            >
                                {saving ? <Loader2 className="w-4 h-4 animate-spin" /> :
                                    success ? <CheckCircle2 className="w-4 h-4 text-green-400" /> :
                                        <Save className="w-4 h-4" />}
                                {success ? '저장됨' : saving ? '저장 중...' : '변경사항 저장'}
                            </button>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-2.5">
                                <label htmlFor="profile-name" className="text-sm font-bold text-gray-900 ml-1">활동명 (작가명)</label>
                                <input
                                    type="text"
                                    id="profile-name"
                                    name="name"
                                    value={profile.name}
                                    onChange={handleInputChange}
                                    className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-gray-900 font-medium transition-all outline-none shadow-sm"
                                />
                            </div>
                            <div className="space-y-2.5">
                                <label htmlFor="profile-specialty" className="text-sm font-bold text-gray-900 ml-1">전문 분야</label>
                                <input
                                    type="text"
                                    id="profile-specialty"
                                    name="specialty"
                                    value={profile.specialty}
                                    onChange={handleInputChange}
                                    className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-gray-900 font-medium transition-all outline-none shadow-sm"
                                />
                            </div>

                            <div className="md:col-span-2 space-y-2.5">
                                <label htmlFor="profile-bio" className="text-sm font-bold text-gray-900 ml-1">작가 소개 (Bio)</label>
                                <textarea
                                    id="profile-bio"
                                    name="bio"
                                    rows={4}
                                    value={profile.bio}
                                    onChange={handleInputChange}
                                    className="w-full px-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-gray-900 font-medium transition-all outline-none resize-none shadow-sm leading-relaxed"
                                />
                            </div>

                            <div className="space-y-2.5">
                                <label htmlFor="profile-email" className="text-sm font-bold text-gray-900 ml-1">이메일 주소</label>
                                <div className="relative">
                                    <Mail className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                                    <input
                                        type="email"
                                        id="profile-email"
                                        name="email"
                                        value={profile.email}
                                        readOnly
                                        className="w-full pl-12 pr-5 py-4 bg-gray-100 border-2 border-transparent rounded-2xl text-gray-600 font-medium outline-none cursor-not-allowed"
                                    />
                                </div>
                                <p className="text-[11px] text-gray-500 ml-1">
                                    로그인 아이디로 사용되는 이메일입니다. 변경이 필요하시면 고객센터·관리자에게 문의해 주세요.
                                </p>
                            </div>

                            <div className="space-y-2.5">
                                <label htmlFor="profile-phone" className="text-sm font-bold text-gray-900 ml-1">연락처</label>
                                <div className="relative">
                                    <Phone className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                                    <input
                                        type="text"
                                        id="profile-phone"
                                        name="phone"
                                        value={profile.phone}
                                        onChange={handleInputChange}
                                        className="w-full pl-12 pr-5 py-4 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-gray-900 font-medium transition-all outline-none shadow-sm"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* SNS 채널 연동 */}
                        <div className="mt-10 pt-8 border-t border-gray-100">
                            <h4 className="text-base font-bold text-gray-900 mb-6">SNS 및 외부 채널</h4>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <div className="space-y-2">
                                    <label htmlFor="profile-instagram" className="text-xs font-bold text-gray-700 uppercase tracking-wider ml-1">Instagram</label>
                                    <div className="relative">
                                        <Instagram className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                                        <input
                                            type="url"
                                            id="profile-instagram"
                                            name="instagram"
                                            value={profile.instagram}
                                            onChange={handleInputChange}
                                            placeholder="https://instagram.com/..."
                                            className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-sm text-gray-900 outline-none transition-all"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="profile-youtube" className="text-xs font-bold text-gray-700 uppercase tracking-wider ml-1">YouTube</label>
                                    <div className="relative">
                                        <Youtube className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                                        <input
                                            type="url"
                                            id="profile-youtube"
                                            name="youtube"
                                            value={profile.youtube}
                                            onChange={handleInputChange}
                                            placeholder="https://youtube.com/@..."
                                            className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-sm text-gray-900 outline-none transition-all"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="profile-blog" className="text-xs font-bold text-gray-700 uppercase tracking-wider ml-1">Blog / Website</label>
                                    <div className="relative">
                                        <Globe className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                                        <input
                                            type="url"
                                            id="profile-blog"
                                            name="blog"
                                            value={profile.blog}
                                            onChange={handleInputChange}
                                            placeholder="https://blog.naver.com/..."
                                            className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-sm text-gray-900 outline-none transition-all"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="profile-tiktok" className="text-xs font-bold text-gray-700 uppercase tracking-wider ml-1">TikTok</label>
                                    <div className="relative">
                                        <Video className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-600" />
                                        <input
                                            type="url"
                                            id="profile-tiktok"
                                            name="tiktok"
                                            value={profile.tiktok}
                                            onChange={handleInputChange}
                                            placeholder="https://tiktok.com/@..."
                                            className="w-full pl-11 pr-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-sm text-gray-900 outline-none transition-all"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>
                        {/* 정산 계좌 및 세무 정보 */}
                        <div className="mt-10 pt-8 border-t border-gray-100">
                            <div className="flex items-center gap-2 mb-2">
                                <Landmark className="w-5 h-5 text-gray-800" />
                                <h4 className="text-base font-bold text-gray-900">정산 계좌 및 세무 정보</h4>
                            </div>
                            <p className="text-xs text-gray-600 mb-6">
                                작품 판매·렌탈 수익 정산 시 입금받을 계좌 정보입니다. (본인과 관리자만 확인할 수 있습니다)
                            </p>
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                                <div className="space-y-2">
                                    <label htmlFor="bank-name" className="text-xs font-bold text-gray-700 ml-1">은행명</label>
                                    <input
                                        type="text"
                                        id="bank-name"
                                        name="bank.bankName"
                                        value={profile.settlementBank.bankName}
                                        onChange={handleInputChange}
                                        placeholder="예: 국민은행, 신한은행, 기업은행"
                                        className="w-full px-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-sm text-gray-900 outline-none transition-all"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="bank-holder" className="text-xs font-bold text-gray-700 ml-1">예금주</label>
                                    <input
                                        type="text"
                                        id="bank-holder"
                                        name="bank.accountHolder"
                                        value={profile.settlementBank.accountHolder}
                                        onChange={handleInputChange}
                                        placeholder="작가 본인 또는 사업자 예금주명"
                                        className="w-full px-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-sm text-gray-900 outline-none transition-all"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="bank-account" className="text-xs font-bold text-gray-700 ml-1">계좌번호</label>
                                    <input
                                        type="text"
                                        id="bank-account"
                                        name="bank.accountNumber"
                                        value={profile.settlementBank.accountNumber}
                                        onChange={handleInputChange}
                                        placeholder="하이픈(-) 포함 또는 숫자만 입력"
                                        className="w-full px-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-sm text-gray-900 outline-none transition-all font-mono"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label htmlFor="bank-tax-type" className="text-xs font-bold text-gray-700 ml-1">세무 정산 구분</label>
                                    <select
                                        id="bank-tax-type"
                                        name="bank.taxType"
                                        value={profile.settlementBank.taxType}
                                        onChange={handleInputChange}
                                        className="w-full px-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-sm text-gray-900 outline-none transition-all"
                                    >
                                        <option value="individual_33">개인 작가 (사업소득 3.3% 원천징수)</option>
                                        <option value="business_vat">개인/법인 사업자 (세금계산서 발행)</option>
                                    </select>
                                </div>
                                {profile.settlementBank.taxType === 'business_vat' && (
                                    <div className="md:col-span-2 space-y-2">
                                        <label htmlFor="bank-biz-no" className="text-xs font-bold text-gray-700 ml-1">사업자등록번호 (선택)</label>
                                        <input
                                            type="text"
                                            id="bank-biz-no"
                                            name="bank.businessNumber"
                                            value={profile.settlementBank.businessNumber}
                                            onChange={handleInputChange}
                                            placeholder="000-00-00000"
                                            className="w-full px-4 py-3.5 bg-gray-50 border-2 border-transparent rounded-2xl focus:bg-white focus:border-black text-sm text-gray-900 outline-none transition-all font-mono"
                                        />
                                    </div>
                                )}
                            </div>

                            <div className="mt-8 pt-6 border-t border-gray-100 flex justify-end">
                                <button
                                    type="button"
                                    onClick={handleSave}
                                    disabled={saving}
                                    className="flex items-center gap-2 px-7 py-3.5 bg-black text-white rounded-xl text-sm font-bold hover:bg-gray-800 active:scale-95 transition-all shadow-lg shadow-gray-200 disabled:bg-gray-300"
                                >
                                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> :
                                        success ? <CheckCircle2 className="w-4 h-4 text-green-400" /> :
                                            <Save className="w-4 h-4" />}
                                    {success ? '저장 완료' : saving ? '저장 중...' : '프로필 · 정산 정보 저장하기'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default ProfileView;
