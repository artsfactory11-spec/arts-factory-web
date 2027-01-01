'use server';

import crypto from 'crypto';
import bcrypt from 'bcryptjs';
import { headers } from 'next/headers';
import dbConnect from '@/lib/mongodb';
import User from '@/models/User';
import EmailVerification, {
    type EmailVerificationPurpose,
} from '@/models/EmailVerification';
import { sendVerificationCodeEmail } from '@/lib/email';
import { asCleanString, getErrorMessage } from '@/lib/auth-guards';
import { checkRateLimit } from '@/lib/rate-limit';

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const CODE_REGEX = /^\d{6}$/;
const CODE_TTL_MS = 10 * 60 * 1000; // 10분
const VERIFIED_GRACE_MS = 15 * 60 * 1000; // 인증 완료 후 15분 내 가입 허용
const RESEND_COOLDOWN_MS = 60 * 1000; // 60초 재발송 쿨다운
const MAX_ATTEMPTS = 5;

function getOtpSecret(): string {
    return (
        process.env.NEXTAUTH_SECRET ||
        (process.env.NODE_ENV !== 'production' ? 'artfactory-dev-only-secret' : 'artfactory-otp')
    );
}

function hashVerificationCode(
    email: string,
    purpose: EmailVerificationPurpose,
    code: string
): string {
    return crypto
        .createHash('sha256')
        .update(`${email}:${purpose}:${code}:${getOtpSecret()}`)
        .digest('hex');
}

function safeCompareHash(a: string, b: string): boolean {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length) return false;
    return crypto.timingSafeEqual(bufA, bufB);
}

function generateSixDigitCode(): string {
    return String(crypto.randomInt(100000, 1000000));
}

async function getClientIp(): Promise<string> {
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

export async function sendSignupVerificationCode(rawEmail: string) {
    try {
        const cleanEmail = asCleanString(rawEmail, 200)?.toLowerCase() || '';
        if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
            return { success: false, error: '올바른 이메일 형식을 입력해 주세요.' };
        }

        const ip = await getClientIp();
        const rlEmail = checkRateLimit(`email_otp_send:signup:${cleanEmail}`, 5, 10 * 60 * 1000);
        const rlIp = checkRateLimit(`email_otp_ip:signup:${ip}`, 15, 10 * 60 * 1000);
        if (!rlEmail.allowed || !rlIp.allowed) {
            const wait = Math.max(rlEmail.retryAfterSec, rlIp.retryAfterSec);
            return {
                success: false,
                error: `요청이 너무 많습니다. ${wait}초 후 다시 시도해 주세요.`,
            };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const existingUser = await User.findOne({ email: cleanEmail }).select('_id').lean();
        if (existingUser) {
            return { success: false, error: '이미 가입된 이메일 주소입니다.' };
        }

        const existingOtp = await EmailVerification.findOne({
            email: cleanEmail,
            purpose: 'signup',
        }).lean<{ updatedAt?: Date } | null>();

        if (existingOtp?.updatedAt) {
            const elapsed = Date.now() - new Date(existingOtp.updatedAt).getTime();
            if (elapsed < RESEND_COOLDOWN_MS) {
                const remainSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
                return {
                    success: false,
                    error: `${remainSec}초 후에 다시 발송할 수 있습니다.`,
                };
            }
        }

        const code = generateSixDigitCode();
        const codeHash = hashVerificationCode(cleanEmail, 'signup', code);
        const expiresAt = new Date(Date.now() + CODE_TTL_MS);

        await EmailVerification.findOneAndUpdate(
            { email: cleanEmail, purpose: 'signup' },
            {
                $set: {
                    codeHash,
                    attempts: 0,
                    verifiedAt: null,
                    expiresAt,
                },
            },
            { upsert: true, new: true }
        );

        const mailRes = await sendVerificationCodeEmail({
            to: cleanEmail,
            code,
            purpose: 'signup',
        });

        if (!mailRes.ok) {
            await EmailVerification.deleteOne({ email: cleanEmail, purpose: 'signup' });
            return { success: false, error: mailRes.error };
        }

        return { success: true, cooldownSec: 60 };
    } catch (error: unknown) {
        console.error('sendSignupVerificationCode error:', error);
        return {
            success: false,
            error: getErrorMessage(error, '인증코드 발송 중 오류가 발생했습니다.'),
        };
    }
}

export async function verifySignupVerificationCode(rawEmail: string, rawCode: string) {
    try {
        const cleanEmail = asCleanString(rawEmail, 200)?.toLowerCase() || '';
        const cleanCode = (typeof rawCode === 'string' ? rawCode : '').trim();

        if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
            return { success: false, error: '올바른 이메일 형식을 입력해 주세요.' };
        }
        if (!CODE_REGEX.test(cleanCode)) {
            return { success: false, error: '6자리 숫자 인증코드를 입력해 주세요.' };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const record = await EmailVerification.findOne({
            email: cleanEmail,
            purpose: 'signup',
        });

        if (!record) {
            return { success: false, error: '인증코드가 만료되었거나 발송되지 않았습니다. 다시 발송해 주세요.' };
        }

        if (record.expiresAt.getTime() < Date.now()) {
            await EmailVerification.deleteOne({ _id: record._id });
            return { success: false, error: '인증코드가 만료되었습니다. 다시 발송해 주세요.' };
        }

        if (record.attempts >= MAX_ATTEMPTS) {
            await EmailVerification.deleteOne({ _id: record._id });
            return {
                success: false,
                error: '인증 시도 횟수(5회)를 초과했습니다. 인증코드를 다시 발송해 주세요.',
            };
        }

        const candidateHash = hashVerificationCode(cleanEmail, 'signup', cleanCode);
        if (!safeCompareHash(record.codeHash, candidateHash)) {
            record.attempts += 1;
            await record.save();
            const remaining = Math.max(0, MAX_ATTEMPTS - record.attempts);
            if (remaining === 0) {
                await EmailVerification.deleteOne({ _id: record._id });
                return {
                    success: false,
                    error: '인증 시도 횟수(5회)를 초과했습니다. 인증코드를 다시 발송해 주세요.',
                };
            }
            return {
                success: false,
                error: `인증코드가 일치하지 않습니다. (남은 기회 ${remaining}회)`,
            };
        }

        record.verifiedAt = new Date();
        record.expiresAt = new Date(Date.now() + VERIFIED_GRACE_MS);
        await record.save();

        return { success: true };
    } catch (error: unknown) {
        console.error('verifySignupVerificationCode error:', error);
        return {
            success: false,
            error: getErrorMessage(error, '인증코드 확인 중 오류가 발생했습니다.'),
        };
    }
}

export async function sendPasswordResetCode(rawEmail: string) {
    try {
        const cleanEmail = asCleanString(rawEmail, 200)?.toLowerCase() || '';
        if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
            return { success: false, error: '올바른 이메일 형식을 입력해 주세요.' };
        }

        const ip = await getClientIp();
        const rlEmail = checkRateLimit(`email_otp_send:reset:${cleanEmail}`, 5, 10 * 60 * 1000);
        const rlIp = checkRateLimit(`email_otp_ip:reset:${ip}`, 15, 10 * 60 * 1000);
        if (!rlEmail.allowed || !rlIp.allowed) {
            const wait = Math.max(rlEmail.retryAfterSec, rlIp.retryAfterSec);
            return {
                success: false,
                error: `요청이 너무 많습니다. ${wait}초 후 다시 시도해 주세요.`,
            };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const user = await User.findOne({
            email: cleanEmail,
            isDeleted: { $ne: true },
        })
            .select('_id')
            .lean();

        const neutralMessage =
            '가입된 이메일이라면 6자리 인증코드가 발송되었습니다. 메일함(스팸함 포함)을 확인해 주세요.';

        // 이메일 열거 공격 방지를 위해 미가입 계정도 동일한 응답 반환
        if (!user) {
            return { success: true, message: neutralMessage, cooldownSec: 60 };
        }

        const existingOtp = await EmailVerification.findOne({
            email: cleanEmail,
            purpose: 'reset_password',
        }).lean<{ updatedAt?: Date } | null>();

        if (existingOtp?.updatedAt) {
            const elapsed = Date.now() - new Date(existingOtp.updatedAt).getTime();
            if (elapsed < RESEND_COOLDOWN_MS) {
                const remainSec = Math.ceil((RESEND_COOLDOWN_MS - elapsed) / 1000);
                return {
                    success: false,
                    error: `${remainSec}초 후에 다시 발송할 수 있습니다.`,
                };
            }
        }

        const code = generateSixDigitCode();
        const codeHash = hashVerificationCode(cleanEmail, 'reset_password', code);
        const expiresAt = new Date(Date.now() + CODE_TTL_MS);

        await EmailVerification.findOneAndUpdate(
            { email: cleanEmail, purpose: 'reset_password' },
            {
                $set: {
                    codeHash,
                    attempts: 0,
                    verifiedAt: null,
                    expiresAt,
                },
            },
            { upsert: true, new: true }
        );

        const mailRes = await sendVerificationCodeEmail({
            to: cleanEmail,
            code,
            purpose: 'reset_password',
        });

        if (!mailRes.ok) {
            await EmailVerification.deleteOne({ email: cleanEmail, purpose: 'reset_password' });
            return { success: false, error: mailRes.error };
        }

        return { success: true, message: neutralMessage, cooldownSec: 60 };
    } catch (error: unknown) {
        console.error('sendPasswordResetCode error:', error);
        return {
            success: false,
            error: getErrorMessage(error, '재설정 코드 발송 중 오류가 발생했습니다.'),
        };
    }
}

export async function resetPasswordWithCode(input: {
    email: string;
    code: string;
    newPassword: string;
}) {
    try {
        const cleanEmail = asCleanString(input.email, 200)?.toLowerCase() || '';
        const cleanCode = (typeof input.code === 'string' ? input.code : '').trim();
        const newPassword = typeof input.newPassword === 'string' ? input.newPassword : '';

        if (!cleanEmail || !EMAIL_REGEX.test(cleanEmail)) {
            return { success: false, error: '올바른 이메일 형식을 입력해 주세요.' };
        }
        if (!CODE_REGEX.test(cleanCode)) {
            return { success: false, error: '6자리 숫자 인증코드를 입력해 주세요.' };
        }
        if (newPassword.length < 8) {
            return { success: false, error: '새 비밀번호는 최소 8자 이상이어야 합니다.' };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: '데이터베이스 연결에 실패했습니다.' };

        const record = await EmailVerification.findOne({
            email: cleanEmail,
            purpose: 'reset_password',
        });

        if (!record) {
            return { success: false, error: '인증코드가 만료되었거나 발송되지 않았습니다. 다시 요청해 주세요.' };
        }

        if (record.expiresAt.getTime() < Date.now()) {
            await EmailVerification.deleteOne({ _id: record._id });
            return { success: false, error: '인증코드가 만료되었습니다. 다시 요청해 주세요.' };
        }

        if (record.attempts >= MAX_ATTEMPTS) {
            await EmailVerification.deleteOne({ _id: record._id });
            return {
                success: false,
                error: '인증 시도 횟수(5회)를 초과했습니다. 인증코드를 다시 요청해 주세요.',
            };
        }

        const candidateHash = hashVerificationCode(cleanEmail, 'reset_password', cleanCode);
        if (!safeCompareHash(record.codeHash, candidateHash)) {
            record.attempts += 1;
            await record.save();
            const remaining = Math.max(0, MAX_ATTEMPTS - record.attempts);
            if (remaining === 0) {
                await EmailVerification.deleteOne({ _id: record._id });
                return {
                    success: false,
                    error: '인증 시도 횟수(5회)를 초과했습니다. 인증코드를 다시 요청해 주세요.',
                };
            }
            return {
                success: false,
                error: `인증코드가 일치하지 않습니다. (남은 기회 ${remaining}회)`,
            };
        }

        const user = await User.findOne({
            email: cleanEmail,
            isDeleted: { $ne: true },
        });
        if (!user) {
            await EmailVerification.deleteOne({ _id: record._id });
            return { success: false, error: '가입 정보를 찾을 수 없습니다.' };
        }

        user.password = await bcrypt.hash(newPassword, 10);
        user.mustChangePassword = false;
        if (!user.emailVerified) {
            user.emailVerified = new Date();
        }
        await user.save();

        await EmailVerification.deleteOne({ _id: record._id });

        return { success: true };
    } catch (error: unknown) {
        console.error('resetPasswordWithCode error:', error);
        return {
            success: false,
            error: getErrorMessage(error, '비밀번호 재설정 중 오류가 발생했습니다.'),
        };
    }
}
