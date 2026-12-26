'use server';

import bcrypt from 'bcryptjs';
import { headers } from 'next/headers';
import { revalidatePath } from 'next/cache';
import dbConnect from '@/lib/mongodb';
import Magazine from '@/models/Magazine';
import MagazineComment, { type MagazineCommentAuthorRole } from '@/models/MagazineComment';
import {
    requireSession,
    isValidObjectId,
    asCleanString,
    getErrorMessage,
    type AuthenticatedUser,
} from '@/lib/auth-guards';
import { checkRateLimit } from '@/lib/rate-limit';

export interface SerializedMagazineComment {
    _id: string;
    author_name: string;
    author_role: MagazineCommentAuthorRole;
    content: string;
    createdAt: string;
    canDelete: boolean;
    isGuestComment: boolean;
}

const VISITOR_ID_REGEX = /^[a-zA-Z0-9_-]{8,64}$/;

async function getClientIpFromHeaders(): Promise<string> {
    try {
        const hdrs = await headers();
        return (
            hdrs.get('x-forwarded-for')?.split(',')[0]?.trim() ||
            hdrs.get('x-real-ip')?.trim() ||
            'unknown'
        );
    } catch {
        return 'unknown';
    }
}

async function resolveActor(visitorId?: string): Promise<{
    key: string | null;
    user: AuthenticatedUser | null;
}> {
    const auth = await requireSession();
    if (auth.ok) {
        return { key: `u:${auth.user.id}`, user: auth.user };
    }
    const cleanVisitor = typeof visitorId === 'string' ? visitorId.trim() : '';
    if (cleanVisitor && VISITOR_ID_REGEX.test(cleanVisitor)) {
        return { key: `g:${cleanVisitor}`, user: null };
    }
    return { key: null, user: null };
}

function serializeComment(
    doc: {
        _id: { toString(): string };
        user_id?: { toString(): string } | null;
        author_name: string;
        author_role?: MagazineCommentAuthorRole;
        content: string;
        createdAt: Date | string;
    },
    currentUser: AuthenticatedUser | null
): SerializedMagazineComment {
    const isGuestComment = !doc.user_id;
    const isAdmin = currentUser?.role === 'admin';
    const isOwner =
        Boolean(currentUser?.id) &&
        Boolean(doc.user_id) &&
        doc.user_id?.toString() === currentUser?.id;

    return {
        _id: doc._id.toString(),
        author_name: doc.author_name,
        author_role: doc.author_role || (isGuestComment ? 'guest' : 'user'),
        content: doc.content,
        createdAt:
            doc.createdAt instanceof Date
                ? doc.createdAt.toISOString()
                : String(doc.createdAt),
        canDelete: Boolean(isAdmin || isOwner),
        isGuestComment,
    };
}

export async function getMagazineEngagement(magazineId: string, visitorId?: string) {
    try {
        if (!isValidObjectId(magazineId)) {
            return {
                success: false,
                error: '유효하지 않은 매거진 ID입니다.',
                liked: false,
                likeCount: 0,
                commentCount: 0,
                comments: [] as SerializedMagazineComment[],
            };
        }

        const conn = await dbConnect();
        if (!conn) {
            return {
                success: false,
                error: '데이터베이스 연결에 실패했습니다.',
                liked: false,
                likeCount: 0,
                commentCount: 0,
                comments: [] as SerializedMagazineComment[],
            };
        }

        const [{ key: actorKey, user: currentUser }, magazine, commentRows] = await Promise.all([
            resolveActor(visitorId),
            Magazine.findOne({ _id: magazineId, is_published: true })
                .select('like_count comment_count liked_keys')
                .lean<{
                    like_count?: number;
                    comment_count?: number;
                    liked_keys?: string[];
                } | null>(),
            MagazineComment.find({ magazine_id: magazineId })
                .select('_id user_id author_name author_role content createdAt')
                .sort({ createdAt: -1 })
                .limit(100)
                .lean<
                    {
                        _id: { toString(): string };
                        user_id?: { toString(): string } | null;
                        author_name: string;
                        author_role?: MagazineCommentAuthorRole;
                        content: string;
                        createdAt: Date;
                    }[]
                >(),
        ]);

        if (!magazine) {
            return {
                success: false,
                error: '매거진을 찾을 수 없습니다.',
                liked: false,
                likeCount: 0,
                commentCount: 0,
                comments: [] as SerializedMagazineComment[],
            };
        }

        const likedKeys = Array.isArray(magazine.liked_keys) ? magazine.liked_keys : [];
        const liked = Boolean(actorKey && likedKeys.includes(actorKey));
        const likeCount =
            typeof magazine.like_count === 'number' ? magazine.like_count : likedKeys.length;
        const comments = commentRows.map((row) => serializeComment(row, currentUser));
        const commentCount =
            typeof magazine.comment_count === 'number'
                ? magazine.comment_count
                : comments.length;

        return {
            success: true,
            liked,
            likeCount,
            commentCount,
            comments,
        };
    } catch (error: unknown) {
        console.error('Failed to fetch magazine engagement:', error);
        return {
            success: false,
            error: getErrorMessage(error, '좋아요·댓글 정보를 불러오지 못했습니다.'),
            liked: false,
            likeCount: 0,
            commentCount: 0,
            comments: [] as SerializedMagazineComment[],
        };
    }
}

export async function toggleMagazineLike(magazineId: string, visitorId?: string) {
    try {
        if (!isValidObjectId(magazineId)) {
            return { success: false, error: '유효하지 않은 매거진 ID입니다.' };
        }

        const conn = await dbConnect();
        if (!conn) {
            return { success: false, error: '데이터베이스 연결에 실패했습니다.' };
        }

        const { key: actorKey } = await resolveActor(visitorId);
        if (!actorKey) {
            return {
                success: false,
                error: '좋아요 요청을 처리할 수 없습니다. 페이지를 새로고침 후 다시 시도해 주세요.',
            };
        }

        const rl = checkRateLimit(`mag_like:${actorKey}`, 30, 60 * 1000);
        if (!rl.allowed) {
            return {
                success: false,
                error: `요청이 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.`,
            };
        }

        // 원자적 토글: 이미 있으면 제거($pull), 없으면 추가($addToSet)
        let liked = false;
        let updated = await Magazine.findOneAndUpdate(
            { _id: magazineId, is_published: true, liked_keys: actorKey },
            { $pull: { liked_keys: actorKey } },
            { new: true }
        )
            .select('liked_keys')
            .lean<{ liked_keys?: string[] } | null>();

        if (updated) {
            liked = false;
        } else {
            updated = await Magazine.findOneAndUpdate(
                { _id: magazineId, is_published: true, liked_keys: { $ne: actorKey } },
                { $addToSet: { liked_keys: actorKey } },
                { new: true }
            )
                .select('liked_keys')
                .lean<{ liked_keys?: string[] } | null>();

            if (!updated) {
                return { success: false, error: '매거진을 찾을 수 없습니다.' };
            }
            liked = true;
        }

        const likeCount = Array.isArray(updated.liked_keys) ? updated.liked_keys.length : 0;
        await Magazine.findByIdAndUpdate(magazineId, { $set: { like_count: likeCount } });

        revalidatePath('/magazine');
        revalidatePath(`/magazine/${magazineId}`);

        return {
            success: true,
            liked,
            likeCount,
        };
    } catch (error: unknown) {
        console.error('Failed to toggle magazine like:', error);
        return {
            success: false,
            error: getErrorMessage(error, '좋아요 처리 중 오류가 발생했습니다.'),
        };
    }
}

export async function addMagazineComment(input: {
    magazineId: string;
    content: string;
    authorName?: string;
    guestPassword?: string;
}) {
    try {
        const { magazineId } = input;
        if (!isValidObjectId(magazineId)) {
            return { success: false, error: '유효하지 않은 매거진 ID입니다.' };
        }

        const content = asCleanString(input.content, 1000) || '';
        if (content.length < 2) {
            return { success: false, error: '댓글 내용을 2자 이상 입력해 주세요.' };
        }

        const conn = await dbConnect();
        if (!conn) {
            return { success: false, error: '데이터베이스 연결에 실패했습니다.' };
        }

        const exists = await Magazine.exists({ _id: magazineId, is_published: true });
        if (!exists) {
            return { success: false, error: '존재하지 않거나 비공개된 매거진입니다.' };
        }

        const auth = await requireSession();
        const ip = await getClientIpFromHeaders();
        const rlKey = auth.ok ? `mag_comment:u:${auth.user.id}` : `mag_comment:ip:${ip}`;
        const rl = checkRateLimit(rlKey, 10, 10 * 60 * 1000);
        if (!rl.allowed) {
            return {
                success: false,
                error: `댓글 작성이 너무 빠릅니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.`,
            };
        }

        let userId: string | undefined;
        let authorName: string;
        let authorRole: MagazineCommentAuthorRole;
        let guestPasswordHash: string | undefined;

        if (auth.ok) {
            userId = auth.user.id;
            authorName = auth.user.name;
            authorRole = auth.user.role;
        } else {
            const cleanName = asCleanString(input.authorName, 30) || '';
            if (!cleanName) {
                return { success: false, error: '작성자 닉네임을 입력해 주세요.' };
            }
            const rawPassword =
                typeof input.guestPassword === 'string' ? input.guestPassword.trim() : '';
            if (rawPassword.length < 4 || rawPassword.length > 32) {
                return {
                    success: false,
                    error: '삭제용 비밀번호를 4~32자로 입력해 주세요.',
                };
            }
            authorName = cleanName;
            authorRole = 'guest';
            guestPasswordHash = await bcrypt.hash(rawPassword, 10);
        }

        const created = await MagazineComment.create({
            magazine_id: magazineId,
            ...(userId ? { user_id: userId } : {}),
            author_name: authorName,
            author_role: authorRole,
            ...(guestPasswordHash ? { guest_password_hash: guestPasswordHash } : {}),
            content,
        });

        const commentCount = await MagazineComment.countDocuments({ magazine_id: magazineId });
        await Magazine.findByIdAndUpdate(magazineId, {
            $set: { comment_count: commentCount },
        });

        revalidatePath('/magazine');
        revalidatePath(`/magazine/${magazineId}`);

        const serialized = serializeComment(
            {
                _id: created._id,
                user_id: created.user_id || null,
                author_name: created.author_name,
                author_role: created.author_role,
                content: created.content,
                createdAt: created.createdAt,
            },
            auth.ok ? auth.user : null
        );

        return {
            success: true,
            comment: serialized,
            commentCount,
        };
    } catch (error: unknown) {
        console.error('Failed to add magazine comment:', error);
        return {
            success: false,
            error: getErrorMessage(error, '댓글 등록에 실패했습니다.'),
        };
    }
}

export async function deleteMagazineComment(commentId: string, guestPassword?: string) {
    try {
        if (!isValidObjectId(commentId)) {
            return { success: false, error: '유효하지 않은 댓글 ID입니다.' };
        }

        const conn = await dbConnect();
        if (!conn) {
            return { success: false, error: '데이터베이스 연결에 실패했습니다.' };
        }

        const comment = await MagazineComment.findById(commentId)
            .select('+guest_password_hash')
            .lean<{
                _id: { toString(): string };
                magazine_id: { toString(): string };
                user_id?: { toString(): string } | null;
                guest_password_hash?: string;
            } | null>();

        if (!comment) {
            return { success: false, error: '댓글을 찾을 수 없습니다.' };
        }

        const auth = await requireSession();
        let authorized = false;

        if (auth.ok && auth.user.role === 'admin') {
            authorized = true;
        } else if (
            auth.ok &&
            comment.user_id &&
            comment.user_id.toString() === auth.user.id
        ) {
            authorized = true;
        } else if (!comment.user_id && comment.guest_password_hash) {
            const ip = await getClientIpFromHeaders();
            const rl = checkRateLimit(`mag_comment_del:${ip}`, 15, 10 * 60 * 1000);
            if (!rl.allowed) {
                return {
                    success: false,
                    error: `비밀번호 시도가 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.`,
                };
            }
            const rawPassword =
                typeof guestPassword === 'string' ? guestPassword.trim() : '';
            if (!rawPassword) {
                return { success: false, error: '댓글 삭제용 비밀번호를 입력해 주세요.' };
            }
            const matched = await bcrypt.compare(rawPassword, comment.guest_password_hash);
            if (!matched) {
                return { success: false, error: '비밀번호가 일치하지 않습니다.' };
            }
            authorized = true;
        }

        if (!authorized) {
            return { success: false, error: '이 댓글을 삭제할 권한이 없습니다.' };
        }

        const magazineId = comment.magazine_id.toString();
        await MagazineComment.findByIdAndDelete(commentId);

        const commentCount = await MagazineComment.countDocuments({ magazine_id: magazineId });
        await Magazine.findByIdAndUpdate(magazineId, {
            $set: { comment_count: commentCount },
        });

        revalidatePath('/magazine');
        revalidatePath(`/magazine/${magazineId}`);

        return {
            success: true,
            commentCount,
        };
    } catch (error: unknown) {
        console.error('Failed to delete magazine comment:', error);
        return {
            success: false,
            error: getErrorMessage(error, '댓글 삭제에 실패했습니다.'),
        };
    }
}
