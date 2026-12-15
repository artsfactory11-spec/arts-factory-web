import type { NextAuthOptions } from "next-auth";
import CredentialsProvider from "next-auth/providers/credentials";
import dbConnect from "@/lib/mongodb";
import User from "@/models/User";
import bcrypt from "bcryptjs";
import { checkRateLimit } from "@/lib/rate-limit";

const nextAuthSecret = process.env.NEXTAUTH_SECRET;
if (!nextAuthSecret && process.env.NODE_ENV === "production") {
    console.error("[SECURITY] NEXTAUTH_SECRET is not set in production environment.");
}

export const authOptions: NextAuthOptions = {
    providers: [
        CredentialsProvider({
            name: "Credentials",
            credentials: {
                email: { label: "Email", type: "text" },
                password: { label: "Password", type: "password" },
            },
            async authorize(credentials) {
                const rawEmail = credentials?.email?.trim();
                const rawPassword = credentials?.password;

                if (!rawEmail || !rawPassword) {
                    throw new Error("이메일과 비밀번호를 입력해 주세요.");
                }

                const conn = await dbConnect();
                if (!conn) {
                    throw new Error("데이터베이스 연결에 실패했습니다.");
                }

                // Allow only the explicit legacy admin alias 'artrental' (not arbitrary non-@ strings)
                const normalizedInput = rawEmail.toLowerCase();
                const rl = checkRateLimit(`login:${normalizedInput}`, 10, 5 * 60 * 1000);
                if (!rl.allowed) {
                    throw new Error(`로그인 시도가 너무 많습니다. ${rl.retryAfterSec}초 후 다시 시도해 주세요.`);
                }

                const queryEmail =
                    normalizedInput === "artrental"
                        ? "artrental@artsfactory.co.kr"
                        : normalizedInput;

                const user = await User.findOne({ email: queryEmail, isDeleted: { $ne: true } }).select("+password");

                if (!user || !user.password) {
                    throw new Error("이메일 또는 비밀번호가 올바르지 않습니다.");
                }

                const isPasswordMatch = await bcrypt.compare(rawPassword, user.password);
                if (!isPasswordMatch) {
                    throw new Error("이메일 또는 비밀번호가 올바르지 않습니다.");
                }

                if (user.role === "partner" && user.status !== "approved") {
                    throw new Error("관리자의 사용 승인이 대기 중이거나 반려된 계정입니다.");
                }

                return {
                    id: user._id.toString(),
                    name: user.name,
                    email: user.email,
                    role: user.role,
                };
            },
        }),
    ],
    callbacks: {
        async jwt({ token, user, trigger }) {
            if (user) {
                token.role = user.role;
                token.id = user.id;
            } else if (trigger === "update" && token.id) {
                try {
                    const conn = await dbConnect();
                    if (conn) {
                        const fresh = await User.findById(token.id)
                            .select("role")
                            .lean<{ role?: string } | null>();
                        if (fresh?.role) token.role = fresh.role;
                    }
                } catch {
                    // ignore transient DB error
                }
            }
            return token;
        },
        async session({ session, token }) {
            if (session.user && token.id) {
                try {
                    const conn = await dbConnect();
                    if (conn) {
                        const freshUser = await User.findById(token.id)
                            .select("role status name email isDeleted")
                            .lean<{ _id: unknown; role: string; status: string; name: string; email: string; isDeleted?: boolean } | null>();

                        if (!freshUser || freshUser.isDeleted || (freshUser.role === "partner" && freshUser.status !== "approved")) {
                            // Invalidate deleted or unapproved/revoked partner session
                            session.user.id = "";
                            session.user.role = "guest";
                            return session;
                        }

                        session.user.role = freshUser.role;
                        session.user.status = freshUser.status;
                        session.user.name = freshUser.name;
                        session.user.email = freshUser.email;
                        session.user.id = token.id ?? "";
                    } else {
                        // Fail-closed: DB 연결 불가 시 이전 JWT 권한을 그대로 신뢰하지 않음
                        session.user.id = "";
                        session.user.role = "guest";
                    }
                } catch (error) {
                    console.error("Session refresh error:", error);
                    session.user.id = "";
                    session.user.role = "guest";
                }
            }
            return session;
        },
    },
    pages: {
        signIn: "/login",
    },
    session: {
        strategy: "jwt",
    },
    secret: nextAuthSecret || (process.env.NODE_ENV !== "production" ? "artfactory-dev-only-secret" : undefined),
};
