"use client";

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { getAdminMembers, issueTemporaryPassword } from '@/app/actions/admin';
import { issueArtistClaimLink } from '@/app/actions/artist-claim';
import {
    AccountMergeModal,
    ArtistClaimLinkModal,
    type ClaimLinkModalData,
} from './ArtistClaimMergeModals';
import { useConfirm, useToast } from '@/components/common/UIProvider';
import { useFocusTrap } from '@/hooks/useFocusTrap';
import { Search, KeyRound, Copy, Check, ShieldAlert, Users, X, Link2, GitMerge } from 'lucide-react';

interface AdminMemberRow {
    _id: string;
    name: string;
    email: string;
    phone: string;
    role: 'user' | 'partner';
    status: string;
    mustChangePassword: boolean;
    address: string;
    orderCount: number;
    inquiryCount: number;
    createdAt: string;
}

export default function AdminMemberListView() {
    const toast = useToast();
    const confirm = useConfirm();
    const [members, setMembers] = useState<AdminMemberRow[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchQuery, setSearchQuery] = useState('');
    const [roleFilter, setRoleFilter] = useState<'all' | 'user' | 'partner'>('all');
    const [busyId, setBusyId] = useState<string | null>(null);
    const [issuedModal, setIssuedModal] = useState<{
        name: string;
        email: string;
        tempPassword: string;
    } | null>(null);
    const [copied, setCopied] = useState(false);
    const [claimModalData, setClaimModalData] = useState<ClaimLinkModalData | null>(null);
    const [mergeModalOpen, setMergeModalOpen] = useState(false);
    const closeIssuedModal = useCallback(() => setIssuedModal(null), []);
    const issuedDialogRef = useFocusTrap<HTMLDivElement>(Boolean(issuedModal), closeIssuedModal);

    const handleIssueClaimLink = async (member: AdminMemberRow) => {
        setBusyId(member._id);
        const res = await issueArtistClaimLink(member._id);
        setBusyId(null);
        if (res.success && res.claimUrl && res.expiresAt) {
            setClaimModalData({
                claimUrl: res.claimUrl,
                artistName: res.artistName || member.name,
                artistEmail: res.artistEmail || member.email,
                artworkCount: res.artworkCount ?? 0,
                expiresAt: res.expiresAt,
            });
        } else {
            toast.error(res.error || '초대 링크 발급에 실패했습니다.');
        }
    };

    const loadMembers = async () => {
        setLoading(true);
        const res = await getAdminMembers();
        if (res.success) {
            setMembers(res.members);
        } else {
            toast.error(res.error || '회원 목록을 불러오지 못했습니다.');
        }
        setLoading(false);
    };

    useEffect(() => {
        let active = true;
        getAdminMembers().then((res) => {
            if (!active) return;
            if (res.success) {
                setMembers(res.members);
            } else {
                toast.error(res.error || '회원 목록을 불러오지 못했습니다.');
            }
            setLoading(false);
        });
        return () => {
            active = false;
        };
    }, [toast]);

    const filtered = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        return members.filter((m) => {
            if (roleFilter !== 'all' && m.role !== roleFilter) return false;
            if (!q) return true;
            return (
                m.name.toLowerCase().includes(q) ||
                m.email.toLowerCase().includes(q) ||
                m.phone.toLowerCase().includes(q)
            );
        });
    }, [members, searchQuery, roleFilter]);

    const handleIssueTempPassword = async (member: AdminMemberRow) => {
        const ok = await confirm({
            title: '임시 비밀번호 발급',
            message: `${member.name} (${member.email}) 회원의 기존 비밀번호를 초기화하고 새 임시 비밀번호를 발급하시겠습니까?`,
            confirmText: '임시 비밀번호 발급',
            danger: true,
        });
        if (!ok) return;

        setBusyId(member._id);
        const res = await issueTemporaryPassword(member._id);
        if (res.success && res.tempPassword) {
            setIssuedModal({
                name: res.memberName || member.name,
                email: res.memberEmail || member.email,
                tempPassword: res.tempPassword,
            });
            setCopied(false);
            setMembers((prev) =>
                prev.map((m) => (m._id === member._id ? { ...m, mustChangePassword: true } : m))
            );
            toast.success('임시 비밀번호가 발급되었습니다.');
        } else {
            toast.error(res.error || '임시 비밀번호 발급에 실패했습니다.');
        }
        setBusyId(null);
    };

    const handleCopyTemp = async () => {
        if (!issuedModal) return;
        const text = `[아트팩토리 임시 비밀번호 안내]\n계정: ${issuedModal.email}\n임시 비밀번호: ${issuedModal.tempPassword}\n로그인 후 마이페이지에서 새 비밀번호로 변경해 주세요.`;
        try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            toast.success('안내 문구와 임시 비밀번호가 복사되었습니다.');
        } catch {
            toast.error('복사에 실패했습니다. 직접 드래그해 복사해 주세요.');
        }
    };

    const counts = useMemo(
        () => ({
            all: members.length,
            user: members.filter((m) => m.role === 'user').length,
            partner: members.filter((m) => m.role === 'partner').length,
        }),
        [members]
    );

    return (
        <div className="space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
                <div>
                    <h2 className="text-3xl font-bold tracking-tighter">회원 관리 · 임시 비밀번호 발급</h2>
                    <p className="text-gray-700 mt-1 text-sm">
                        일반 회원 및 파트너 계정을 검색하고, 비밀번호 분실 고객에게 원클릭으로 임시 비밀번호를 발급할 수 있습니다.
                    </p>
                </div>
                <div className="flex items-center gap-3 self-start sm:self-auto">
                    <button
                        type="button"
                        onClick={() => setMergeModalOpen(true)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-black hover:bg-[#C5A059] hover:text-black text-white text-xs font-bold transition-colors"
                    >
                        <GitMerge className="w-3.5 h-3.5" />
                        계정 병합
                    </button>
                    <button
                        type="button"
                        onClick={loadMembers}
                        className="text-sm font-bold underline hover:text-accent"
                    >
                        새로고침
                    </button>
                </div>
            </div>

            {/* 필터 & 검색 */}
            <div className="bg-white border border-gray-100 rounded-2xl p-4 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                    {(
                        [
                            { id: 'all', label: `전체 (${counts.all})` },
                            { id: 'user', label: `일반 회원 (${counts.user})` },
                            { id: 'partner', label: `작가·파트너 (${counts.partner})` },
                        ] as const
                    ).map((tab) => (
                        <button
                            key={tab.id}
                            type="button"
                            onClick={() => setRoleFilter(tab.id)}
                            className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-colors ${
                                roleFilter === tab.id
                                    ? 'bg-black text-white'
                                    : 'bg-gray-100 text-gray-700 hover:bg-gray-200'
                            }`}
                        >
                            {tab.label}
                        </button>
                    ))}
                </div>

                <div className="relative sm:w-80">
                    <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                        type="text"
                        aria-label="회원 이름, 이메일, 연락처 검색"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="이름, 이메일, 연락처 검색..."
                        className="w-full pl-10 pr-4 py-2 text-sm border border-gray-200 rounded-xl focus:outline-none focus:border-black"
                    />
                </div>
            </div>

            {/* 모바일 카드 뷰 */}
            <div className="md:hidden bg-white rounded-2xl border border-gray-100 divide-y divide-gray-100">
                {loading ? (
                    <div className="p-10 text-center text-sm text-gray-500">회원 목록을 불러오는 중입니다...</div>
                ) : filtered.length === 0 ? (
                    <div className="p-10 text-center text-sm text-gray-600">
                        <Users className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                        검색 조건에 맞는 회원이 없습니다.
                    </div>
                ) : (
                    filtered.map((m) => (
                        <div key={`m-${m._id}`} className="p-4 space-y-2.5">
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <div className="font-bold text-sm text-gray-900 flex flex-wrap items-center gap-1.5">
                                        <span>{m.name}</span>
                                        {m.email.toLowerCase().endsWith('@artsfactory.internal') && (
                                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                                                미연동 가상계정
                                            </span>
                                        )}
                                        {m.mustChangePassword && (
                                            <span className="px-2 py-0.5 rounded text-[10px] font-bold bg-amber-100 text-amber-800">
                                                임시비번 사용중
                                            </span>
                                        )}
                                    </div>
                                    <p className="text-xs text-gray-600 truncate">{m.email}</p>
                                </div>
                                <span
                                    className={`px-2 py-0.5 rounded-full text-[11px] font-bold shrink-0 ${
                                        m.role === 'partner'
                                            ? 'bg-black text-white'
                                            : m.status === 'pending'
                                            ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                            : 'bg-gray-100 text-gray-700'
                                    }`}
                                >
                                    {m.role === 'partner'
                                        ? '작가(파트너)'
                                        : m.status === 'pending'
                                        ? '파트너 심사대기'
                                        : '일반 회원'}
                                </span>
                            </div>
                            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-600">
                                <span>{m.phone || '연락처 미등록'}</span>
                                <span className="tabular-nums">
                                    주문 <strong className="text-black">{m.orderCount}</strong> · 문의 <strong className="text-black">{m.inquiryCount}</strong> · {new Date(m.createdAt).toLocaleDateString('ko-KR')}
                                </span>
                            </div>
                            <div className="flex flex-wrap justify-end gap-1.5 pt-1">
                                {m.role === 'partner' && (
                                    <button
                                        type="button"
                                        disabled={busyId === m._id}
                                        onClick={() => handleIssueClaimLink(m)}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 bg-[#FBF9F5] border border-[#C5A059]/40 text-[#9e7c38] hover:bg-[#C5A059] hover:text-black rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                                    >
                                        <Link2 className="w-3.5 h-3.5" />
                                        초대 링크
                                    </button>
                                )}
                                <button
                                    type="button"
                                    disabled={busyId === m._id}
                                    onClick={() => handleIssueTempPassword(m)}
                                    className="inline-flex items-center gap-1.5 px-3 py-2 bg-gray-100 hover:bg-black hover:text-white text-gray-800 rounded-xl text-xs font-bold transition-colors disabled:opacity-50"
                                >
                                    <KeyRound className="w-3.5 h-3.5" />
                                    임시 비밀번호 발급
                                </button>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* 테이블 (데스크톱) */}
            <div className="hidden md:block bg-white rounded-2xl border border-gray-100 overflow-x-auto">
                <table className="w-full text-left min-w-[820px]">
                    <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-600 font-bold">
                        <tr>
                            <th className="px-5 py-4">회원 정보</th>
                            <th className="px-5 py-4">구분</th>
                            <th className="px-5 py-4">연락처</th>
                            <th className="px-5 py-4">활동 (주문/문의)</th>
                            <th className="px-5 py-4">가입일</th>
                            <th className="px-5 py-4">보안 관리</th>
                        </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-50">
                        {loading ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-12 text-center text-sm text-gray-500">
                                    회원 목록을 불러오는 중입니다...
                                </td>
                            </tr>
                        ) : filtered.length === 0 ? (
                            <tr>
                                <td colSpan={6} className="px-6 py-12 text-center text-sm text-gray-600">
                                    <Users className="w-8 h-8 text-gray-300 mx-auto mb-2" />
                                    검색 조건에 맞는 회원이 없습니다.
                                </td>
                            </tr>
                        ) : (
                            filtered.map((m) => (
                                <tr key={m._id} className="hover:bg-gray-50/50">
                                    <td className="px-5 py-4">
                                        <div className="font-bold text-sm text-gray-900 flex flex-wrap items-center gap-2">
                                            {m.name}
                                            {m.email.toLowerCase().endsWith('@artsfactory.internal') && (
                                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800">
                                                    미연동 가상계정
                                                </span>
                                            )}
                                            {m.mustChangePassword && (
                                                <span className="px-2 py-0.5 rounded text-[11px] font-bold bg-amber-100 text-amber-800">
                                                    임시비번 사용중
                                                </span>
                                            )}
                                        </div>
                                        <div className="text-xs text-gray-600">{m.email}</div>
                                    </td>
                                    <td className="px-5 py-4">
                                        <span
                                            className={`px-2.5 py-1 rounded-full text-xs font-bold ${
                                                m.role === 'partner'
                                                    ? 'bg-black text-white'
                                                    : m.status === 'pending'
                                                    ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                                    : 'bg-gray-100 text-gray-700'
                                            }`}
                                        >
                                            {m.role === 'partner'
                                                ? '작가(파트너)'
                                                : m.status === 'pending'
                                                ? '파트너 심사대기'
                                                : '일반 회원'}
                                        </span>
                                    </td>
                                    <td className="px-5 py-4 text-sm text-gray-700">
                                        {m.phone || <span className="text-gray-500">미등록</span>}
                                    </td>
                                    <td className="px-5 py-4 text-xs text-gray-700">
                                        주문 <strong className="text-black">{m.orderCount}</strong>건 · 문의{' '}
                                        <strong className="text-black">{m.inquiryCount}</strong>건
                                    </td>
                                    <td className="px-5 py-4 text-xs text-gray-600">
                                        {new Date(m.createdAt).toLocaleDateString('ko-KR')}
                                    </td>
                                    <td className="px-5 py-4">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {m.role === 'partner' && (
                                                <button
                                                    type="button"
                                                    disabled={busyId === m._id}
                                                    onClick={() => handleIssueClaimLink(m)}
                                                    className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-[#FBF9F5] border border-[#C5A059]/40 text-[#9e7c38] hover:bg-[#C5A059] hover:text-black rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                                                >
                                                    <Link2 className="w-3.5 h-3.5" />
                                                    초대 링크
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                disabled={busyId === m._id}
                                                onClick={() => handleIssueTempPassword(m)}
                                                className="inline-flex items-center gap-1.5 px-3 py-1.5 bg-gray-100 hover:bg-black hover:text-white text-gray-800 rounded-lg text-xs font-bold transition-colors disabled:opacity-50"
                                            >
                                                <KeyRound className="w-3.5 h-3.5" />
                                                임시 비밀번호 발급
                                            </button>
                                        </div>
                                    </td>
                                </tr>
                            ))
                        )}
                    </tbody>
                </table>
            </div>

            {/* 임시 비밀번호 1회 안내 모달 */}
            {issuedModal && (
                <div
                    className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
                    onClick={closeIssuedModal}
                >
                    <div
                        ref={issuedDialogRef}
                        tabIndex={-1}
                        role="dialog"
                        aria-modal="true"
                        aria-label="임시 비밀번호 발급 완료"
                        onClick={(e) => e.stopPropagation()}
                        className="bg-white rounded-3xl max-w-md w-full max-h-[90dvh] overflow-y-auto overscroll-contain p-6 sm:p-8 shadow-2xl space-y-5"
                    >
                        <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-2.5">
                                <div className="w-10 h-10 rounded-full bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
                                    <ShieldAlert className="w-5 h-5" />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900">임시 비밀번호 발급 완료</h3>
                                    <p className="text-xs text-gray-600">{issuedModal.name} ({issuedModal.email})</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setIssuedModal(null)}
                                aria-label="닫기"
                                className="p-1.5 text-gray-400 hover:text-black rounded-lg"
                            >
                                <X className="w-5 h-5" />
                            </button>
                        </div>

                        <div className="bg-gray-50 border border-gray-200 rounded-2xl p-4 text-center space-y-1.5">
                            <span className="text-xs font-bold text-gray-500 uppercase tracking-wider">
                                임시 비밀번호 (창을 닫으면 다시 확인할 수 없습니다)
                            </span>
                            <div className="text-2xl font-mono font-black tracking-widest text-black select-all py-1">
                                {issuedModal.tempPassword}
                            </div>
                        </div>

                        <p className="text-xs text-gray-600 leading-relaxed">
                            아래 복사 버튼을 눌러 고객님께 문자·카카오톡·전화로 전달해 주세요. 고객님이 로그인하면 마이페이지 상단에 새 비밀번호 변경 안내가 자동으로 표시됩니다.
                        </p>

                        <div className="flex gap-2.5">
                            <button
                                type="button"
                                onClick={handleCopyTemp}
                                className="flex-1 py-3 bg-black text-white rounded-xl text-xs font-bold hover:bg-accent hover:text-charcoal transition-colors inline-flex items-center justify-center gap-2"
                            >
                                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                                {copied ? '안내 문구 복사됨' : '고객 안내 문구 복사'}
                            </button>
                            <button
                                type="button"
                                onClick={() => setIssuedModal(null)}
                                className="px-5 py-3 bg-gray-100 text-gray-700 rounded-xl text-xs font-bold hover:bg-gray-200"
                            >
                                닫기
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ArtistClaimLinkModal
                data={claimModalData}
                onClose={() => setClaimModalData(null)}
            />
            <AccountMergeModal
                open={mergeModalOpen}
                onClose={() => setMergeModalOpen(false)}
                onMerged={() => {
                    loadMembers();
                }}
            />
        </div>
    );
}
