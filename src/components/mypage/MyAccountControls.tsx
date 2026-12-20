'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { signOut, useSession } from 'next-auth/react';
import { useCart } from '@/context/CartContext';
import { updateMyProfile, changePassword, deleteMyAccount } from '@/app/actions/user';
import AddressSearchButton from '@/components/common/AddressSearchButton';
import { User, Lock, AlertTriangle, CheckCircle2, Loader2 } from 'lucide-react';

interface MyAccountControlsProps {
    initialTab?: 'profile' | 'password' | 'withdraw';
    initialProfile: {
        name: string;
        phone?: string;
        address?: string;
        detailAddress?: string;
        zipCode?: string;
        role: string;
    };
}

export default function MyAccountControls({ initialTab = 'profile', initialProfile }: MyAccountControlsProps) {
    const router = useRouter();
    const { update: updateSession } = useSession();
    const { clearCart } = useCart();
    const [activeTab, setActiveTab] = useState<'profile' | 'password' | 'withdraw'>(initialTab);

    // Profile state
    const [profileForm, setProfileForm] = useState({
        name: initialProfile.name || '',
        phone: initialProfile.phone || '',
        zipCode: initialProfile.zipCode || '',
        address: initialProfile.address || '',
        detailAddress: initialProfile.detailAddress || '',
    });
    const [profileSaving, setProfileSaving] = useState(false);
    const [profileMessage, setProfileMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

    // Password state
    const [pwForm, setPwForm] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' });
    const [pwSaving, setPwSaving] = useState(false);
    const [pwMessage, setPwMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

    // Withdraw state
    const [withdrawPassword, setWithdrawPassword] = useState('');
    const [withdrawAgreed, setWithdrawAgreed] = useState(false);
    const [withdrawing, setWithdrawing] = useState(false);
    const [withdrawError, setWithdrawError] = useState('');

    const handleProfileSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setProfileSaving(true);
        setProfileMessage(null);
        const res = await updateMyProfile(profileForm);
        if (res.success) {
            setProfileMessage({ type: 'ok', text: '회원 정보가 저장되었습니다.' });
            await updateSession().catch(() => {});
            router.refresh();
        } else {
            setProfileMessage({ type: 'err', text: res.error || '정보 수정에 실패했습니다.' });
        }
        setProfileSaving(false);
    };

    const handlePasswordSave = async (e: React.FormEvent) => {
        e.preventDefault();
        setPwMessage(null);
        if (pwForm.newPassword.length < 8) {
            setPwMessage({ type: 'err', text: '새 비밀번호는 최소 8자 이상이어야 합니다.' });
            return;
        }
        if (pwForm.newPassword !== pwForm.confirmPassword) {
            setPwMessage({ type: 'err', text: '새 비밀번호 확인이 일치하지 않습니다.' });
            return;
        }
        setPwSaving(true);
        const res = await changePassword(pwForm.currentPassword, pwForm.newPassword);
        if (res.success) {
            setPwMessage({ type: 'ok', text: '비밀번호가 성공적으로 변경되었습니다.' });
            setPwForm({ currentPassword: '', newPassword: '', confirmPassword: '' });
            router.refresh();
        } else {
            setPwMessage({ type: 'err', text: res.error || '비밀번호 변경에 실패했습니다.' });
        }
        setPwSaving(false);
    };

    const handleWithdraw = async (e: React.FormEvent) => {
        e.preventDefault();
        setWithdrawError('');
        if (!withdrawAgreed) {
            setWithdrawError('회원탈퇴 유의사항에 동의해 주세요.');
            return;
        }
        setWithdrawing(true);
        const res = await deleteMyAccount(withdrawPassword);
        if (res.success) {
            clearCart();
            await signOut({ callbackUrl: '/' });
        } else {
            setWithdrawError(res.error || '회원탈퇴 처리에 실패했습니다.');
            setWithdrawing(false);
        }
    };

    return (
        <section className="border-t border-gray-100 pt-16">
            <div className="mb-8">
                <h2 className="text-2xl font-serif text-black">계정 및 배송지 관리</h2>
                <p className="text-sm text-gray-600 mt-1">연락처·기본 배송지 변경, 비밀번호 재설정 및 회원탈퇴를 직접 관리할 수 있습니다.</p>
            </div>

            <div className="bg-white border border-gray-100 rounded-3xl overflow-hidden shadow-sm">
                <div className="flex border-b border-gray-100 bg-gray-50/70" role="tablist" aria-label="계정 관리 탭">
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'profile'}
                        onClick={() => setActiveTab('profile')}
                        className={`flex-1 py-4 px-2 sm:px-4 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap ${
                            activeTab === 'profile' ? 'bg-white text-black border-b-2 border-black' : 'text-gray-600 hover:text-black'
                        }`}
                    >
                        <User className="w-4 h-4" />
                        회원정보·배송지
                    </button>
                    <button
                        type="button"
                        role="tab"
                        aria-selected={activeTab === 'password'}
                        onClick={() => setActiveTab('password')}
                        className={`flex-1 py-4 px-2 sm:px-4 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap ${
                            activeTab === 'password' ? 'bg-white text-black border-b-2 border-black' : 'text-gray-600 hover:text-black'
                        }`}
                    >
                        <Lock className="w-4 h-4" />
                        비밀번호 변경
                    </button>
                    {initialProfile.role !== 'admin' && (
                        <button
                            type="button"
                            role="tab"
                            aria-selected={activeTab === 'withdraw'}
                            onClick={() => setActiveTab('withdraw')}
                            className={`flex-1 py-4 px-2 sm:px-4 text-xs sm:text-sm font-bold flex items-center justify-center gap-1.5 sm:gap-2 transition-colors whitespace-nowrap ${
                                activeTab === 'withdraw' ? 'bg-white text-red-600 border-b-2 border-red-600' : 'text-gray-600 hover:text-red-600'
                            }`}
                        >
                            <AlertTriangle className="w-4 h-4" />
                            회원탈퇴
                        </button>
                    )}
                </div>

                <div className="p-6 sm:p-10">
                    {activeTab === 'profile' && (
                        <form onSubmit={handleProfileSave} className="max-w-2xl space-y-6">
                            {profileMessage && (
                                <div
                                    role={profileMessage.type === 'err' ? 'alert' : 'status'}
                                    className={`p-4 rounded-xl text-sm font-medium flex items-center gap-2 ${
                                        profileMessage.type === 'ok'
                                            ? 'bg-green-50 text-green-700 border border-green-100'
                                            : 'bg-red-50 text-red-700 border border-red-100'
                                    }`}
                                >
                                    {profileMessage.type === 'ok' && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                                    {profileMessage.text}
                                </div>
                            )}

                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
                                <div>
                                    <label htmlFor="my-name" className="block text-xs font-bold text-gray-700 uppercase mb-2">이름</label>
                                    <input
                                        id="my-name"
                                        type="text"
                                        autoComplete="name"
                                        required
                                        value={profileForm.name}
                                        onChange={(e) => setProfileForm({ ...profileForm, name: e.target.value })}
                                        className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-black outline-none text-sm"
                                    />
                                </div>
                                <div>
                                    <label htmlFor="my-phone" className="block text-xs font-bold text-gray-700 uppercase mb-2">연락처</label>
                                    <input
                                        id="my-phone"
                                        type="tel"
                                        autoComplete="tel"
                                        inputMode="tel"
                                        value={profileForm.phone}
                                        onChange={(e) => setProfileForm({ ...profileForm, phone: e.target.value })}
                                        placeholder="010-0000-0000"
                                        className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-black outline-none text-sm"
                                    />
                                </div>
                            </div>

                            <div className="space-y-3">
                                <label htmlFor="my-zip" className="block text-xs font-bold text-gray-700">우편번호 및 기본 배송지</label>
                                <div className="flex gap-2">
                                    <input
                                        id="my-zip"
                                        type="text"
                                        autoComplete="postal-code"
                                        inputMode="numeric"
                                        value={profileForm.zipCode}
                                        onChange={(e) => setProfileForm({ ...profileForm, zipCode: e.target.value })}
                                        placeholder="우편번호"
                                        className="w-32 px-4 py-3 rounded-xl border border-gray-200 focus:border-black outline-none text-sm bg-gray-50"
                                    />
                                    <AddressSearchButton
                                        onSelect={({ zipCode, address }) =>
                                            setProfileForm((prev) => ({ ...prev, zipCode, address }))
                                        }
                                    />
                                </div>
                                <input
                                    id="my-addr"
                                    type="text"
                                    autoComplete="street-address"
                                    aria-label="기본 배송지"
                                    value={profileForm.address}
                                    onChange={(e) => setProfileForm({ ...profileForm, address: e.target.value })}
                                    placeholder="주소 검색 버튼을 누르거나 도로명 주소를 입력하세요"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-black outline-none text-sm"
                                />
                            </div>

                            <div>
                                <label htmlFor="my-detail-addr" className="block text-xs font-bold text-gray-700 uppercase mb-2">상세 주소</label>
                                <input
                                    id="my-detail-addr"
                                    type="text"
                                    value={profileForm.detailAddress}
                                    onChange={(e) => setProfileForm({ ...profileForm, detailAddress: e.target.value })}
                                    placeholder="동, 호수 등"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-black outline-none text-sm"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={profileSaving}
                                className="px-8 py-3.5 bg-black text-white rounded-full text-xs font-bold uppercase tracking-widest hover:bg-accent hover:text-charcoal transition-colors disabled:bg-gray-300 inline-flex items-center gap-2"
                            >
                                {profileSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                                변경사항 저장
                            </button>
                        </form>
                    )}

                    {activeTab === 'password' && (
                        <form onSubmit={handlePasswordSave} className="max-w-md space-y-5">
                            {pwMessage && (
                                <div
                                    role={pwMessage.type === 'err' ? 'alert' : 'status'}
                                    className={`p-4 rounded-xl text-sm font-medium ${
                                        pwMessage.type === 'ok'
                                            ? 'bg-green-50 text-green-700 border border-green-100'
                                            : 'bg-red-50 text-red-700 border border-red-100'
                                    }`}
                                >
                                    {pwMessage.text}
                                </div>
                            )}

                            <div>
                                <label htmlFor="pw-current" className="block text-xs font-bold text-gray-700 uppercase mb-2">현재 비밀번호</label>
                                <input
                                    id="pw-current"
                                    type="password"
                                    autoComplete="current-password"
                                    required
                                    value={pwForm.currentPassword}
                                    onChange={(e) => setPwForm({ ...pwForm, currentPassword: e.target.value })}
                                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-black outline-none text-sm"
                                />
                            </div>
                            <div>
                                <label htmlFor="pw-new" className="block text-xs font-bold text-gray-700 uppercase mb-2">새 비밀번호 (8자 이상)</label>
                                <input
                                    id="pw-new"
                                    type="password"
                                    autoComplete="new-password"
                                    required
                                    minLength={8}
                                    value={pwForm.newPassword}
                                    onChange={(e) => setPwForm({ ...pwForm, newPassword: e.target.value })}
                                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-black outline-none text-sm"
                                />
                            </div>
                            <div>
                                <label htmlFor="pw-confirm" className="block text-xs font-bold text-gray-700 uppercase mb-2">새 비밀번호 확인</label>
                                <input
                                    id="pw-confirm"
                                    type="password"
                                    autoComplete="new-password"
                                    required
                                    minLength={8}
                                    value={pwForm.confirmPassword}
                                    onChange={(e) => setPwForm({ ...pwForm, confirmPassword: e.target.value })}
                                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-black outline-none text-sm"
                                />
                            </div>

                            <button
                                type="submit"
                                disabled={pwSaving}
                                className="px-8 py-3.5 bg-black text-white rounded-full text-xs font-bold uppercase tracking-widest hover:bg-accent hover:text-charcoal transition-colors disabled:bg-gray-300 inline-flex items-center gap-2"
                            >
                                {pwSaving && <Loader2 className="w-4 h-4 animate-spin" />}
                                비밀번호 변경하기
                            </button>
                        </form>
                    )}

                    {activeTab === 'withdraw' && initialProfile.role !== 'admin' && (
                        <form onSubmit={handleWithdraw} className="max-w-lg space-y-6">
                            <div className="p-5 bg-red-50 border border-red-100 rounded-2xl text-sm text-red-800 space-y-2 leading-relaxed">
                                <p className="font-bold">회원탈퇴 전 꼭 확인해 주세요</p>
                                <ul className="list-disc pl-5 space-y-1 text-xs">
                                    <li>탈퇴 즉시 로그인 및 위시리스트 이용이 중단되며 복구할 수 없습니다.</li>
                                    <li>이용 중인 렌탈 구독이 있는 경우 반납·해지 완료 후 탈퇴할 수 있습니다.</li>
                                    <li>전자상거래법 등 관계 법령에 따른 주문·결제 이력은 안전하게 비식별 보관됩니다.</li>
                                </ul>
                            </div>

                            {withdrawError && (
                                <div role="alert" className="p-4 rounded-xl bg-red-50 text-red-700 text-sm font-medium border border-red-200">
                                    {withdrawError}
                                </div>
                            )}

                            <div>
                                <label htmlFor="withdraw-pw" className="block text-xs font-bold text-gray-700 uppercase mb-2">비밀번호 확인</label>
                                <input
                                    id="withdraw-pw"
                                    type="password"
                                    required
                                    value={withdrawPassword}
                                    onChange={(e) => setWithdrawPassword(e.target.value)}
                                    placeholder="본인 확인을 위해 비밀번호를 입력하세요"
                                    className="w-full px-4 py-3 rounded-xl border border-gray-200 focus:border-red-600 outline-none text-sm"
                                />
                            </div>

                            <label className="flex items-start gap-2.5 text-sm text-gray-700 cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={withdrawAgreed}
                                    onChange={(e) => setWithdrawAgreed(e.target.checked)}
                                    className="mt-1 w-4 h-4 rounded border-gray-300 text-red-600 focus:ring-red-600"
                                />
                                <span>위 유의사항을 모두 확인하였으며 회원탈퇴에 동의합니다.</span>
                            </label>

                            <button
                                type="submit"
                                disabled={withdrawing || !withdrawAgreed}
                                className="px-8 py-3.5 bg-red-600 text-white rounded-full text-xs font-bold uppercase tracking-widest hover:bg-red-700 transition-colors disabled:bg-gray-300 inline-flex items-center gap-2"
                            >
                                {withdrawing && <Loader2 className="w-4 h-4 animate-spin" />}
                                회원탈퇴 진행
                            </button>
                            {!withdrawAgreed && !withdrawing && (
                                <p className="text-xs text-gray-600">
                                    회원탈퇴 유의사항 확인 및 동의에 체크해 주세요.
                                </p>
                            )}
                        </form>
                    )}
                </div>
            </div>
        </section>
    );
}
