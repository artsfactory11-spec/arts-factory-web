"use client";

import React, { useState, useEffect } from 'react';
import {
    Settings as SettingsIcon,
    Building2,
    Headphones,
    Share2,
    Save,
    Loader2,
    CheckCircle2,
    AlertCircle,
    Globe,
    FileText,
    MapPin,
    Phone,
    Mail,
    Instagram,
    Youtube,
    Chrome,
    Video,
    Landmark,
    CreditCard,
    Truck
} from 'lucide-react';
import { getSettings, updateSettings } from '@/app/actions/settings';
import { useToast } from '@/components/common/UIProvider';

const SettingsView = () => {
    const toast = useToast();
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [success, setSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<'company' | 'cs' | 'sns' | 'finance'>('company');

    const [settings, setSettings] = useState({
        siteName: '',
        siteDescription: '',
        companyName: '',
        representative: '',
        businessNumber: '',
        mailOrderNumber: '',
        address: '',
        phone: '',
        logisticsPhone: '',
        fax: '',
        email: '',
        bankName: '',
        accountNumber: '',
        accountHolder: '',
        operationHours: '',
        snsLinks: {
            instagram: '',
            blog: '',
            youtube: '',
            kakaotalk: '',
        }
    });

    useEffect(() => {
        loadSettings();
    }, []);

    const loadSettings = async () => {
        try {
            const res = await getSettings();
            if (res.success && res.settings) {
                setSettings((prev) => ({
                    ...prev,
                    ...res.settings,
                    snsLinks: {
                        ...prev.snsLinks,
                        ...(res.settings.snsLinks || {}),
                    },
                }));
            } else {
                setError(res.error || "설정을 불러오지 못했습니다.");
            }
        } catch {
            setError("데이터 로딩 중 오류가 발생했습니다.");
        } finally {
            setLoading(false);
        }
    };

    const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        if (name.startsWith('sns.')) {
            const snsKey = name.split('.')[1];
            setSettings(prev => ({
                ...prev,
                snsLinks: { ...prev.snsLinks, [snsKey]: value }
            }));
        } else {
            setSettings(prev => ({ ...prev, [name]: value }));
        }
    };

    const handleSave = async () => {
        setSaving(true);
        setError(null);
        try {
            const res = await updateSettings(settings);
            if (res.success) {
                if (res.settings) {
                    setSettings((prev) => ({
                        ...prev,
                        ...res.settings,
                        snsLinks: {
                            ...prev.snsLinks,
                            ...(res.settings.snsLinks || {}),
                        },
                    }));
                }
                setSuccess(true);
                toast.success('플랫폼 설정이 DB에 저장되었습니다.');
                setTimeout(() => setSuccess(false), 3000);
            } else {
                const msg = res.error || "저장에 실패했습니다.";
                setError(msg);
                toast.error(msg);
            }
        } catch {
            setError("서버 통신 중 오류가 발생했습니다.");
            toast.error("서버 통신 중 오류가 발생했습니다.");
        } finally {
            setSaving(false);
        }
    };

    if (loading) {
        return (
            <div className="flex flex-col items-center justify-center py-32 space-y-4">
                <Loader2 className="w-10 h-10 animate-spin text-gray-400" />
                <p className="text-gray-600 font-medium animate-pulse">플랫폼 설정을 불러오는 중...</p>
            </div>
        );
    }

    return (
        <div className="max-w-4xl mx-auto space-y-8 animate-in fade-in slide-in-from-bottom-4 duration-700">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-gray-100 pb-8">
                <div>
                    <h2 className="text-2xl sm:text-3xl font-black text-black tracking-tighter uppercase flex items-center gap-3">
                        <SettingsIcon className="w-7 h-7 sm:w-8 sm:h-8" /> 플랫폼 설정
                    </h2>
                    <p className="text-gray-600 mt-2 text-sm font-medium">서비스 운영에 필요한 기본 정보와 푸터 데이터를 관리합니다.</p>
                </div>
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="flex items-center gap-2 px-7 py-3.5 bg-black text-white rounded-[20px] text-sm font-black hover:bg-gray-800 transition-all shadow-xl shadow-black/10 disabled:bg-gray-200"
                >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> :
                        success ? <CheckCircle2 className="w-4 h-4 text-green-400" /> :
                            <Save className="w-4 h-4" />}
                    {success ? '저장 완료' : saving ? '저장 중...' : '설정 저장하기'}
                </button>
            </div>

            {error && (
                <div className="bg-red-50 border border-red-100 p-4 rounded-2xl flex items-center gap-3 text-red-600 text-sm font-medium">
                    <AlertCircle className="w-5 h-5" /> {error}
                </div>
            )}

            {/* Tabs */}
            <div className="flex flex-wrap gap-2 p-1.5 bg-gray-50 rounded-[24px] max-w-full">
                <button
                    onClick={() => setActiveTab('company')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-[18px] text-xs font-black transition-all ${activeTab === 'company' ? 'bg-white text-black shadow-sm' : 'text-gray-600 hover:text-gray-600'
                        }`}
                >
                    <Building2 className="w-3.5 h-3.5" /> 사업자 정보
                </button>
                <button
                    onClick={() => setActiveTab('cs')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-[18px] text-xs font-black transition-all ${activeTab === 'cs' ? 'bg-white text-black shadow-sm' : 'text-gray-600 hover:text-gray-600'
                        }`}
                >
                    <Headphones className="w-3.5 h-3.5" /> 고객센터 설정
                </button>
                <button
                    onClick={() => setActiveTab('sns')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-[18px] text-xs font-black transition-all ${activeTab === 'sns' ? 'bg-white text-black shadow-sm' : 'text-gray-600 hover:text-gray-600'
                        }`}
                >
                    <Share2 className="w-3.5 h-3.5" /> SNS 링크 관리
                </button>
                <button
                    onClick={() => setActiveTab('finance')}
                    className={`flex items-center gap-2 px-6 py-3 rounded-[18px] text-xs font-black transition-all ${activeTab === 'finance' ? 'bg-white text-black shadow-sm' : 'text-gray-600 hover:text-gray-600'
                        }`}
                >
                    <Landmark className="w-3.5 h-3.5" /> 금융 정보
                </button>
            </div>

            <div className="bg-white p-5 sm:p-8 rounded-3xl border border-gray-100 shadow-sm min-h-[400px]">
                {/* 탭 1: 회사 및 사업자 정보 */}
                {activeTab === 'company' && (
                    <div className="space-y-10 animate-in fade-in duration-500">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-3">
                                <label htmlFor="siteName" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">사이트명</label>
                                <div className="relative group">
                                    <Globe className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-black transition-colors" />
                                    <input
                                        id="siteName"
                                        type="text" name="siteName" value={settings.siteName} onChange={handleInputChange}
                                        className="w-full pl-12 pr-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                    />
                                </div>
                            </div>
                            <div className="space-y-3">
                                <label htmlFor="siteDescription" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">사이트 한줄 설명</label>
                                <input
                                    id="siteDescription"
                                    type="text" name="siteDescription" value={settings.siteDescription} onChange={handleInputChange}
                                    className="w-full px-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                />
                            </div>
                        </div>

                        <div className="h-px bg-gray-50" />

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-3">
                                <label htmlFor="companyName" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">상호명 (법인명)</label>
                                <input
                                    id="companyName"
                                    type="text" name="companyName" value={settings.companyName} onChange={handleInputChange}
                                    className="w-full px-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                />
                            </div>
                            <div className="space-y-3">
                                <label htmlFor="representative" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">대표자 성명</label>
                                <input
                                    id="representative"
                                    type="text" name="representative" value={settings.representative} onChange={handleInputChange}
                                    className="w-full px-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                />
                            </div>
                            <div className="space-y-3">
                                <label htmlFor="businessNumber" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">사업자 등록번호</label>
                                <div className="relative group">
                                    <FileText className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-black transition-colors" />
                                    <input
                                        id="businessNumber"
                                        type="text" name="businessNumber" value={settings.businessNumber} onChange={handleInputChange}
                                        className="w-full pl-12 pr-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                    />
                                </div>
                            </div>
                            <div className="space-y-3">
                                <label htmlFor="mailOrderNumber" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">통신판매업 신고번호</label>
                                <input
                                    id="mailOrderNumber"
                                    type="text" name="mailOrderNumber" value={settings.mailOrderNumber} onChange={handleInputChange}
                                    className="w-full px-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                />
                            </div>
                        </div>
                    </div>
                )}

                {/* 탭 2: 고객 서비스 및 주소 */}
                {activeTab === 'cs' && (
                    <div className="space-y-10 animate-in fade-in duration-500">
                        {/* 섹션 1: 전체 고객센터 (푸터 · 일반 안내) */}
                        <div className="space-y-8">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-100 pb-3">
                                <div className="flex items-center gap-2">
                                    <Headphones className="w-4 h-4 text-gray-700" />
                                    <h3 className="text-sm font-black text-black">전체 고객센터 (푸터 · 일반 안내)</h3>
                                </div>
                                <span className="text-[11px] font-bold text-gray-500 bg-gray-100 px-3 py-1 rounded-full">
                                    푸터 · 일반 문의 · 주문 안내
                                </span>
                            </div>

                            <div className="space-y-3">
                                <label htmlFor="address" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">사업장 주소</label>
                                <div className="relative group">
                                    <MapPin className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-black transition-colors" />
                                    <input
                                        id="address"
                                        type="text" name="address" value={settings.address} onChange={handleInputChange}
                                        className="w-full pl-12 pr-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                                <div className="space-y-3">
                                    <label htmlFor="phone" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">고객센터 전화번호</label>
                                    <div className="relative group">
                                        <Phone className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-black transition-colors" />
                                        <input
                                            id="phone"
                                            type="tel" inputMode="tel" name="phone" value={settings.phone} onChange={handleInputChange}
                                            className="w-full pl-12 pr-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                        />
                                    </div>
                                    <p className="text-[11px] text-gray-500 ml-1">
                                        사이트 하단 푸터 및 일반 고객센터·주문 안내에 표시됩니다.
                                    </p>
                                </div>
                                <div className="space-y-3">
                                    <label htmlFor="fax" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">팩스 번호 (선택)</label>
                                    <input
                                        id="fax"
                                        type="text" name="fax" value={settings.fax} onChange={handleInputChange}
                                        className="w-full px-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                    />
                                </div>
                                <div className="md:col-span-2 space-y-3">
                                    <label htmlFor="email" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">대표 이메일 주소</label>
                                    <div className="relative group">
                                        <Mail className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-black transition-colors" />
                                        <input
                                            id="email"
                                            type="email" name="email" value={settings.email} onChange={handleInputChange}
                                            className="w-full pl-12 pr-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                        />
                                    </div>
                                </div>
                                <div className="md:col-span-2 space-y-3">
                                    <label htmlFor="operationHours" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">운영 시간 (푸터 표시용)</label>
                                    <textarea
                                        id="operationHours"
                                        name="operationHours" value={settings.operationHours} onChange={handleInputChange}
                                        rows={3}
                                        className="w-full px-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm resize-none"
                                    />
                                    {settings.operationHours &&
                                        ((settings.operationHours.includes('SAT') && settings.operationHours.includes('주말')) ||
                                            (settings.operationHours.includes('토') && settings.operationHours.includes('주말 휴무'))) && (
                                            <div className="p-4 rounded-2xl bg-amber-50 border border-amber-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                <p className="text-xs text-amber-900 font-medium">
                                                    운영시간 문구에 토요일(SAT) 운영과 주말 휴무가 함께 표기되어 있습니다. DB 원본 문구를 정리해 저장하시는 것을 권장합니다.
                                                </p>
                                                <button
                                                    type="button"
                                                    onClick={() =>
                                                        setSettings((prev) => ({
                                                            ...prev,
                                                            operationHours: '평일 10:00 - 18:00 (점심 12:00 ~ 13:00 / 주말·공휴일 휴무)',
                                                        }))
                                                    }
                                                    className="shrink-0 px-3.5 py-2 bg-amber-900 text-white rounded-xl text-xs font-bold hover:bg-black transition-colors"
                                                >
                                                    권장 문구 적용
                                                </button>
                                            </div>
                                        )}
                                </div>
                            </div>
                        </div>

                        {/* 섹션 2: 아트물류 전담 상담 설정 */}
                        <div className="p-6 rounded-3xl bg-[#F4F1EE]/60 border border-[#C5A059]/30 space-y-5">
                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#C5A059]/20 pb-3">
                                <div className="flex items-center gap-2">
                                    <Truck className="w-4 h-4 text-[#83621A]" />
                                    <h3 className="text-sm font-black text-black">아트물류 전담 상담 전화번호</h3>
                                </div>
                                <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white text-xs font-mono font-bold text-[#121212] border border-[#C5A059]/30">
                                    현재 아트물류 적용 번호: <span className="text-accent">{settings.logisticsPhone?.trim() || settings.phone || '062-224-0801'}</span>
                                </span>
                            </div>

                            <div className="space-y-3">
                                <label htmlFor="logisticsPhone" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">물류 전담 직통번호 / 담당자 연락처</label>
                                <div className="relative group">
                                    <Phone className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-black transition-colors" />
                                    <input
                                        id="logisticsPhone"
                                        type="tel"
                                        inputMode="tel"
                                        name="logisticsPhone"
                                        value={settings.logisticsPhone || ''}
                                        onChange={handleInputChange}
                                        placeholder="예: 010-1234-5678 또는 062-224-0801"
                                        className="w-full pl-12 pr-6 py-5 bg-white border-2 border-transparent rounded-[24px] focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                    />
                                </div>
                                <p className="text-[11px] text-gray-600 ml-1 leading-relaxed">
                                    아트물류 페이지의 <strong>[유선 즉시 상담]</strong>, 자동 견적 계산기, 물류 견적서 및 전자계약서에 별도로 노출됩니다. 비워두면 위 전체 고객센터 전화번호가 자동 적용됩니다.
                                </p>
                                <p className="text-[11px] text-gray-500 ml-1">
                                    ※ 아트물류 관리 → 단가표 설정의 전담 상담 번호와 양방향 자동 동기화됩니다.
                                </p>
                            </div>
                        </div>
                    </div>
                )}

                {/* 탭 4: 금융 및 계좌 정보 */}
                {activeTab === 'finance' && (
                    <div className="space-y-10 animate-in fade-in duration-500">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                            <div className="space-y-3">
                                <label htmlFor="bankName" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">은행명</label>
                                <div className="relative group">
                                    <Landmark className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-black transition-colors" />
                                    <input
                                        id="bankName"
                                        type="text" name="bankName" value={settings.bankName} onChange={handleInputChange}
                                        className="w-full pl-12 pr-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                    />
                                </div>
                            </div>
                            <div className="space-y-3">
                                <label htmlFor="accountHolder" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">예금주</label>
                                <input
                                    id="accountHolder"
                                    type="text" name="accountHolder" value={settings.accountHolder} onChange={handleInputChange}
                                    className="w-full px-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                />
                            </div>
                            <div className="md:col-span-2 space-y-3">
                                <label htmlFor="accountNumber" className="text-xs font-black text-gray-600 uppercase tracking-widest ml-1">계좌번호</label>
                                <div className="relative group">
                                    <CreditCard className="absolute left-5 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-500 group-focus-within:text-black transition-colors" />
                                    <input
                                        id="accountNumber"
                                        type="text" name="accountNumber" value={settings.accountNumber} onChange={handleInputChange}
                                        className="w-full pl-12 pr-6 py-5 bg-gray-50 border-2 border-transparent rounded-[24px] focus:bg-white focus:border-black text-sm font-bold outline-none transition-all shadow-sm"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* 탭 3: SNS 링크 */}
                {activeTab === 'sns' && (
                    <div className="space-y-8 animate-in fade-in duration-500">
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                            <div className="flex items-center gap-4 group bg-gray-50 p-6 rounded-[32px] hover:bg-white hover:shadow-xl hover:shadow-pink-500/5 transition-all border border-transparent hover:border-pink-100">
                                <div className="w-14 h-14 bg-pink-100 rounded-2xl flex items-center justify-center text-pink-700 transition-all">
                                    <Instagram className="w-7 h-7" />
                                </div>
                                <div className="flex-1 space-y-1">
                                    <label htmlFor="sns_instagram" className="text-xs font-black text-pink-700 uppercase tracking-widest ml-1">인스타그램 URL</label>
                                    <input
                                        id="sns_instagram"
                                        type="text" name="sns.instagram" value={settings.snsLinks.instagram} onChange={handleInputChange}
                                        placeholder="https://instagram.com/계정"
                                        className="w-full bg-transparent border-none p-0 text-sm font-bold text-black outline-none placeholder:text-gray-500"
                                        title="인스타그램 URL"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-4 group bg-gray-50 p-6 rounded-[32px] hover:bg-white hover:shadow-xl hover:shadow-red-500/5 transition-all border border-transparent hover:border-red-100">
                                <div className="w-14 h-14 bg-red-100 rounded-2xl flex items-center justify-center text-red-700 transition-all">
                                    <Youtube className="w-7 h-7" />
                                </div>
                                <div className="flex-1 space-y-1">
                                    <label htmlFor="sns_youtube" className="text-xs font-black text-red-700 uppercase tracking-widest ml-1">유튜브 채널 URL</label>
                                    <input
                                        id="sns_youtube"
                                        type="text" name="sns.youtube" value={settings.snsLinks.youtube} onChange={handleInputChange}
                                        placeholder="https://youtube.com/@채널"
                                        className="w-full bg-transparent border-none p-0 text-sm font-bold text-black outline-none placeholder:text-gray-500"
                                        title="유튜브 채널 URL"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-4 group bg-gray-50 p-6 rounded-[32px] hover:bg-white hover:shadow-xl hover:shadow-green-500/5 transition-all border border-transparent hover:border-green-100">
                                <div className="w-14 h-14 bg-green-100 rounded-2xl flex items-center justify-center text-green-700 transition-all">
                                    <Chrome className="w-7 h-7" />
                                </div>
                                <div className="flex-1 space-y-1">
                                    <label htmlFor="sns_blog" className="text-xs font-black text-green-700 uppercase tracking-widest ml-1">네이버 블로그 / 웹사이트</label>
                                    <input
                                        id="sns_blog"
                                        type="text" name="sns.blog" value={settings.snsLinks.blog} onChange={handleInputChange}
                                        placeholder="https://blog.naver.com/..."
                                        className="w-full bg-transparent border-none p-0 text-sm font-bold text-black outline-none placeholder:text-gray-500"
                                        title="네이버 블로그 / 웹사이트 URL"
                                    />
                                </div>
                            </div>

                            <div className="flex items-center gap-4 group bg-gray-50 p-6 rounded-[32px] hover:bg-white hover:shadow-xl hover:shadow-yellow-500/5 transition-all border border-transparent hover:border-yellow-100">
                                <div className="w-14 h-14 bg-yellow-100 rounded-2xl flex items-center justify-center text-amber-700 transition-all">
                                    <Video className="w-7 h-7" />
                                </div>
                                <div className="flex-1 space-y-1">
                                    <label htmlFor="sns_kakaotalk" className="text-xs font-black text-amber-700 uppercase tracking-widest ml-1">카카오톡 채널 링크</label>
                                    <input
                                        id="sns_kakaotalk"
                                        type="text" name="sns.kakaotalk" value={settings.snsLinks.kakaotalk} onChange={handleInputChange}
                                        placeholder="https://pf.kakao.com/..."
                                        className="w-full bg-transparent border-none p-0 text-sm font-bold text-black outline-none placeholder:text-gray-500"
                                        title="카카오톡 채널 링크"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>

            <div className="flex justify-end">
                <button
                    type="button"
                    onClick={handleSave}
                    disabled={saving}
                    className="inline-flex items-center gap-2 px-7 py-3.5 bg-black hover:bg-gray-800 text-white rounded-2xl text-sm font-bold shadow-sm transition-colors disabled:opacity-50"
                >
                    {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                    {saving ? '저장 중...' : '변경사항 저장하기'}
                </button>
            </div>
        </div>
    );
};

export default SettingsView;
