'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Link from 'next/link';
import { useSession } from 'next-auth/react';
import { motion } from 'framer-motion';
import {
    Heart,
    MessageCircle,
    Send,
    Trash2,
    Loader2,
    Lock,
    User,
    X,
} from 'lucide-react';
import {
    getMagazineEngagement,
    toggleMagazineLike,
    addMagazineComment,
    deleteMagazineComment,
    type SerializedMagazineComment,
} from '@/app/actions/magazine-engagement';
import ShareButton from '@/components/magazine/ShareButton';
import { useConfirm, useToast } from '@/components/common/UIProvider';

interface MagazineEngagementSectionProps {
    magazineId: string;
    title: string;
    summary?: string;
    initialLikeCount: number;
    initialCommentCount: number;
    backLabel?: string;
}

const VISITOR_STORAGE_KEY = 'af_mag_visitor_id';

function getOrCreateVisitorId(): string {
    if (typeof window === 'undefined') return '';
    try {
        const existing = window.localStorage.getItem(VISITOR_STORAGE_KEY);
        if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
            return existing;
        }
        const generated =
            typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
                ? crypto.randomUUID().replace(/-/g, '')
                : `v_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`;
        window.localStorage.setItem(VISITOR_STORAGE_KEY, generated);
        return generated;
    } catch {
        return '';
    }
}

const ROLE_BADGE_MAP: Record<
    SerializedMagazineComment['author_role'],
    { label: string; className: string }
> = {
    admin: {
        label: '관리자',
        className: 'bg-black text-white',
    },
    partner: {
        label: '전속 작가',
        className: 'bg-[#F4F1EE] text-[#9e7c38] border border-[#C5A059]/30',
    },
    user: {
        label: '회원',
        className: 'bg-gray-100 text-gray-700',
    },
    guest: {
        label: '방문자',
        className: 'bg-gray-50 text-gray-500 border border-gray-200',
    },
};

function formatCommentDate(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleString('ko-KR', {
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
    });
}

export default function MagazineEngagementSection({
    magazineId,
    title,
    summary,
    initialLikeCount,
    initialCommentCount,
    backLabel = '다른 매거진 더 보기',
}: MagazineEngagementSectionProps) {
    const { data: session, status: sessionStatus } = useSession();
    const toast = useToast();
    const confirm = useConfirm();

    const [visitorId, setVisitorId] = useState('');
    const [liked, setLiked] = useState(false);
    const [likeCount, setLikeCount] = useState(initialLikeCount);
    const [likePending, setLikePending] = useState(false);

    const [comments, setComments] = useState<SerializedMagazineComment[]>([]);
    const [commentCount, setCommentCount] = useState(initialCommentCount);
    const [loadingComments, setLoadingComments] = useState(true);

    const [authorName, setAuthorName] = useState('');
    const [guestPassword, setGuestPassword] = useState('');
    const [content, setContent] = useState('');
    const [submitting, setSubmitting] = useState(false);

    const [deletingId, setDeletingId] = useState<string | null>(null);
    const [guestDeleteTargetId, setGuestDeleteTargetId] = useState<string | null>(null);
    const [guestDeletePassword, setGuestDeletePassword] = useState('');

    const isLoggedIn = sessionStatus === 'authenticated' && Boolean(session?.user);

    const loadEngagement = useCallback(
        async (vid: string) => {
            setLoadingComments(true);
            try {
                const res = await getMagazineEngagement(magazineId, vid);
                if (res.success) {
                    setLiked(res.liked);
                    setLikeCount(res.likeCount);
                    setCommentCount(res.commentCount);
                    setComments(res.comments);
                }
            } finally {
                setLoadingComments(false);
            }
        },
        [magazineId]
    );

    useEffect(() => {
        const vid = getOrCreateVisitorId();
        setVisitorId(vid);
        loadEngagement(vid);
    }, [loadEngagement]);

    const handleToggleLike = async () => {
        if (likePending) return;
        const vid = visitorId || getOrCreateVisitorId();
        if (!vid && !isLoggedIn) {
            toast.error('브라우저 저장소 설정을 확인한 뒤 다시 시도해 주세요.');
            return;
        }
        if (vid && !visitorId) setVisitorId(vid);

        const prevLiked = liked;
        const prevCount = likeCount;
        // 낙관적 UI 업데이트
        setLiked(!prevLiked);
        setLikeCount(Math.max(0, prevCount + (prevLiked ? -1 : 1)));
        setLikePending(true);

        try {
            const res = await toggleMagazineLike(magazineId, vid);
            if (res.success && typeof res.liked === 'boolean' && typeof res.likeCount === 'number') {
                setLiked(res.liked);
                setLikeCount(res.likeCount);
            } else {
                setLiked(prevLiked);
                setLikeCount(prevCount);
                toast.error(res.error || '좋아요 처리에 실패했습니다.');
            }
        } catch {
            setLiked(prevLiked);
            setLikeCount(prevCount);
            toast.error('좋아요 처리 중 네트워크 오류가 발생했습니다.');
        } finally {
            setLikePending(false);
        }
    };

    const handleSubmitComment = async (e: React.FormEvent) => {
        e.preventDefault();
        if (submitting) return;

        const trimmedContent = content.trim();
        if (trimmedContent.length < 2) {
            toast.error('댓글 내용을 2자 이상 입력해 주세요.');
            return;
        }

        if (!isLoggedIn) {
            if (!authorName.trim()) {
                toast.error('닉네임을 입력해 주세요.');
                return;
            }
            if (guestPassword.trim().length < 4) {
                toast.error('삭제용 비밀번호를 4자 이상 입력해 주세요.');
                return;
            }
        }

        setSubmitting(true);
        try {
            const res = await addMagazineComment({
                magazineId,
                content: trimmedContent,
                ...(isLoggedIn ? {} : { authorName: authorName.trim(), guestPassword: guestPassword.trim() }),
            });

            if (res.success && res.comment) {
                setComments((prev) => [res.comment as SerializedMagazineComment, ...prev]);
                if (typeof res.commentCount === 'number') {
                    setCommentCount(res.commentCount);
                } else {
                    setCommentCount((prev) => prev + 1);
                }
                setContent('');
                setGuestPassword('');
                toast.success('댓글이 등록되었습니다.');
            } else {
                toast.error(res.error || '댓글 등록에 실패했습니다.');
            }
        } catch {
            toast.error('댓글 등록 중 오류가 발생했습니다.');
        } finally {
            setSubmitting(false);
        }
    };

    const handleDirectDelete = async (commentId: string) => {
        const ok = await confirm({
            title: '댓글 삭제',
            message: '이 댓글을 삭제하시겠습니까?',
            confirmText: '삭제',
            danger: true,
        });
        if (!ok) return;

        setDeletingId(commentId);
        try {
            const res = await deleteMagazineComment(commentId);
            if (res.success) {
                setComments((prev) => prev.filter((c) => c._id !== commentId));
                if (typeof res.commentCount === 'number') {
                    setCommentCount(res.commentCount);
                } else {
                    setCommentCount((prev) => Math.max(0, prev - 1));
                }
                toast.success('댓글이 삭제되었습니다.');
            } else {
                toast.error(res.error || '댓글 삭제에 실패했습니다.');
            }
        } finally {
            setDeletingId(null);
        }
    };

    const handleGuestDeleteSubmit = async (commentId: string) => {
        if (!guestDeletePassword.trim()) {
            toast.error('비밀번호를 입력해 주세요.');
            return;
        }
        setDeletingId(commentId);
        try {
            const res = await deleteMagazineComment(commentId, guestDeletePassword.trim());
            if (res.success) {
                setComments((prev) => prev.filter((c) => c._id !== commentId));
                if (typeof res.commentCount === 'number') {
                    setCommentCount(res.commentCount);
                } else {
                    setCommentCount((prev) => Math.max(0, prev - 1));
                }
                setGuestDeleteTargetId(null);
                setGuestDeletePassword('');
                toast.success('댓글이 삭제되었습니다.');
            } else {
                toast.error(res.error || '비밀번호가 일치하지 않습니다.');
            }
        } finally {
            setDeletingId(null);
        }
    };

    return (
        <section
            id="comments"
            className="max-w-4xl mx-auto px-4 sm:px-6 mt-16 sm:mt-24 pt-12 sm:pt-16 border-t border-gray-100 space-y-12"
        >
            {/* 하트 · 댓글 수 · 공유 바 */}
            <div className="flex flex-col items-center gap-6 text-center">
                <p className="text-xs font-bold text-gray-500">
                    이 매거진이 마음에 드셨다면 좋아요와 댓글로 응원해 주세요
                </p>
                <div className="flex flex-wrap items-center justify-center gap-3">
                    <motion.button
                        type="button"
                        whileTap={{ scale: 0.92 }}
                        onClick={handleToggleLike}
                        disabled={likePending}
                        aria-pressed={liked}
                        aria-label={liked ? '좋아요 취소' : '좋아요'}
                        className={`inline-flex items-center gap-2 px-6 py-3.5 min-h-[46px] rounded-full text-xs sm:text-sm font-bold border transition-all shadow-sm ${
                            liked
                                ? 'bg-rose-50 border-rose-200 text-rose-600 shadow-rose-100'
                                : 'bg-white border-gray-200 text-gray-800 hover:border-rose-300 hover:text-rose-600'
                        }`}
                    >
                        <Heart
                            className={`w-4 h-4 transition-transform ${
                                liked ? 'fill-rose-500 text-rose-500 scale-110' : ''
                            }`}
                        />
                        <span>좋아요</span>
                        <span className="tabular-nums">{likeCount.toLocaleString()}</span>
                    </motion.button>

                    <a
                        href="#comment-form"
                        className="inline-flex items-center gap-2 px-5 py-3.5 min-h-[46px] rounded-full text-xs sm:text-sm font-bold bg-[#F7F6F3] border border-black/5 text-gray-800 hover:border-black/20 transition-colors"
                    >
                        <MessageCircle className="w-4 h-4" />
                        <span>댓글</span>
                        <span className="tabular-nums">{commentCount.toLocaleString()}</span>
                    </a>

                    <ShareButton
                        title={title}
                        summary={summary}
                        path={`/magazine/${magazineId}`}
                        variant="hero"
                    />
                </div>
            </div>

            {/* 댓글 영역 */}
            <div className="space-y-8">
                <div className="flex items-center justify-between border-b border-gray-100 pb-4">
                    <h2 className="text-lg sm:text-xl font-bold text-black flex items-center gap-2">
                        <MessageCircle className="w-5 h-5" />
                        <span>댓글</span>
                        <span className="text-[#9e7c38] tabular-nums">{commentCount.toLocaleString()}</span>
                    </h2>
                    {!isLoggedIn && (
                        <Link
                            href="/login"
                            className="text-xs font-bold text-gray-600 hover:text-black underline underline-offset-4"
                        >
                            회원 로그인하기
                        </Link>
                    )}
                </div>

                {/* 댓글 작성 폼 */}
                <form
                    id="comment-form"
                    onSubmit={handleSubmitComment}
                    className="bg-[#F7F6F3]/80 border border-black/5 rounded-3xl p-4 sm:p-6 space-y-4"
                >
                    {isLoggedIn ? (
                        <div className="flex items-center gap-2 text-xs font-bold text-gray-700">
                            <span className="w-6 h-6 rounded-full bg-black text-white flex items-center justify-center">
                                <User className="w-3.5 h-3.5" />
                            </span>
                            <span>{session?.user?.name || '회원'}님으로 작성</span>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                            <div className="space-y-1">
                                <label htmlFor="mag-comment-author" className="text-[11px] font-bold text-gray-600 ml-1">
                                    닉네임
                                </label>
                                <input
                                    id="mag-comment-author"
                                    type="text"
                                    value={authorName}
                                    onChange={(e) => setAuthorName(e.target.value)}
                                    maxLength={30}
                                    placeholder="이름 또는 닉네임"
                                    className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 focus:border-black outline-none transition-colors"
                                />
                            </div>
                            <div className="space-y-1">
                                <label htmlFor="mag-comment-password" className="text-[11px] font-bold text-gray-600 ml-1 flex items-center gap-1">
                                    <Lock className="w-3 h-3" /> 삭제용 비밀번호
                                </label>
                                <input
                                    id="mag-comment-password"
                                    type="password"
                                    value={guestPassword}
                                    onChange={(e) => setGuestPassword(e.target.value)}
                                    maxLength={32}
                                    placeholder="4자 이상 (본인 삭제 시 확인)"
                                    className="w-full px-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-900 focus:border-black outline-none transition-colors"
                                />
                            </div>
                        </div>
                    )}

                    <div className="space-y-2">
                        <textarea
                            id="mag-comment-content"
                            value={content}
                            onChange={(e) => setContent(e.target.value)}
                            maxLength={1000}
                            rows={3}
                            placeholder="매거진에 대한 감상이나 궁금한 점을 남겨주세요."
                            className="w-full px-4 py-3 bg-white border border-gray-200 rounded-2xl text-sm text-gray-900 leading-relaxed focus:border-black outline-none transition-colors resize-none"
                        />
                        <div className="flex items-center justify-between gap-3">
                            <span className="text-[11px] text-gray-500 tabular-nums">
                                {content.length} / 1,000
                            </span>
                            <button
                                type="submit"
                                disabled={submitting}
                                className="inline-flex items-center gap-2 px-5 py-2.5 min-h-[40px] rounded-xl bg-black text-white text-xs font-bold hover:bg-gray-800 transition-colors disabled:opacity-40"
                            >
                                {submitting ? (
                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                    <Send className="w-3.5 h-3.5" />
                                )}
                                <span>댓글 등록</span>
                            </button>
                        </div>
                    </div>
                </form>

                {/* 댓글 목록 */}
                {loadingComments ? (
                    <div className="py-10 flex justify-center">
                        <Loader2 className="w-6 h-6 animate-spin text-gray-400" />
                    </div>
                ) : comments.length === 0 ? (
                    <div className="py-12 px-4 text-center rounded-3xl border border-dashed border-gray-200 text-sm text-gray-500">
                        아직 등록된 댓글이 없습니다. 첫 번째 감상을 남겨보세요.
                    </div>
                ) : (
                    <ul className="divide-y divide-gray-100">
                        {comments.map((comment) => {
                            const badge = ROLE_BADGE_MAP[comment.author_role] || ROLE_BADGE_MAP.guest;
                            const isConfirmingGuestDelete = guestDeleteTargetId === comment._id;

                            return (
                                <li key={comment._id} className="py-5 space-y-2.5">
                                    <div className="flex items-start justify-between gap-3">
                                        <div className="flex flex-wrap items-center gap-2">
                                            <span className="text-sm font-bold text-gray-900">
                                                {comment.author_name}
                                            </span>
                                            <span
                                                className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${badge.className}`}
                                            >
                                                {badge.label}
                                            </span>
                                            <span className="text-[11px] text-gray-500 tabular-nums">
                                                {formatCommentDate(comment.createdAt)}
                                            </span>
                                        </div>

                                        {(comment.canDelete || comment.isGuestComment) && (
                                            <button
                                                type="button"
                                                disabled={deletingId === comment._id}
                                                onClick={() => {
                                                    if (comment.canDelete) {
                                                        handleDirectDelete(comment._id);
                                                    } else {
                                                        setGuestDeleteTargetId(
                                                            isConfirmingGuestDelete ? null : comment._id
                                                        );
                                                        setGuestDeletePassword('');
                                                    }
                                                }}
                                                aria-label="댓글 삭제"
                                                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-bold text-gray-500 hover:text-red-600 hover:bg-red-50 transition-colors shrink-0 disabled:opacity-40"
                                            >
                                                {deletingId === comment._id ? (
                                                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                                ) : (
                                                    <Trash2 className="w-3.5 h-3.5" />
                                                )}
                                                <span>삭제</span>
                                            </button>
                                        )}
                                    </div>

                                    <p className="text-sm text-gray-700 leading-relaxed whitespace-pre-wrap break-words pl-0.5">
                                        {comment.content}
                                    </p>

                                    {/* 비회원 댓글 비밀번호 삭제 확인 바 */}
                                    {isConfirmingGuestDelete && (
                                        <div className="flex flex-wrap items-center gap-2 pt-2">
                                            <input
                                                type="password"
                                                value={guestDeletePassword}
                                                onChange={(e) => setGuestDeletePassword(e.target.value)}
                                                placeholder="작성 시 입력한 비밀번호"
                                                className="px-3 py-1.5 bg-gray-50 border border-gray-200 rounded-lg text-xs text-gray-900 focus:bg-white focus:border-black outline-none"
                                                onKeyDown={(e) => {
                                                    if (e.key === 'Enter') {
                                                        e.preventDefault();
                                                        handleGuestDeleteSubmit(comment._id);
                                                    }
                                                }}
                                            />
                                            <button
                                                type="button"
                                                disabled={deletingId === comment._id}
                                                onClick={() => handleGuestDeleteSubmit(comment._id)}
                                                className="px-3 py-1.5 rounded-lg bg-red-600 text-white text-xs font-bold hover:bg-red-700 disabled:opacity-40"
                                            >
                                                삭제 확인
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setGuestDeleteTargetId(null);
                                                    setGuestDeletePassword('');
                                                }}
                                                aria-label="취소"
                                                className="p-1.5 rounded-lg bg-gray-100 text-gray-600 hover:bg-gray-200"
                                            >
                                                <X className="w-3.5 h-3.5" />
                                            </button>
                                        </div>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {/* 목록으로 링크 */}
            <div className="pt-6 text-center">
                <Link
                    href="/magazine?tab=magazine"
                    className="text-gray-600 hover:text-black transition-colors font-bold text-sm border-b border-transparent hover:border-black pb-1"
                >
                    {backLabel}
                </Link>
            </div>
        </section>
    );
}
