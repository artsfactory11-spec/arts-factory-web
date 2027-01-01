import type { NextAuthOptions } from "next-auth";
import type { Provider } from "next-auth/providers/index";
import CredentialsProvider from "next-auth/providers/credentials";
import GoogleProvider from "next-auth/providers/google";
import KakaoProvider from "next-auth/providers/kakao";
import NaverProvider from "next-auth/providers/naver";
import mongoose from "mongoose";
import dbConnect from "@/lib/mongodb";
import User, { type IOAuthAccount } from "@/models/User";
import bcrypt from "bcryptjs";
import { checkRateLimit } from "@/lib/rate-limit";

const nextAuthSecret = process.env.NEXTAUTH_SECRET;
if (!nextAuthSecret && process.env.NODE_ENV === "production") {
    console.error("[SECURITY] NEXTAUTH_SECRET is not set in production environment.");
}

type SocialProvider = "google" | "kakao" | "naver";
const SOCIAL_PROVIDERS = new Set<string>(["google", "kakao", "naver"]);

function buildProviders(): Provider[] {
    const list: Provider[] = [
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
    ];

    if (process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET) {
        list.push(
            GoogleProvider({
                clientId: process.env.GOOGLE_CLIENT_ID,
                clientSecret: process.env.GOOGLE_CLIENT_SECRET,
            })
        );
    }

    if (process.env.KAKAO_CLIENT_ID && process.env.KAKAO_CLIENT_SECRET) {
        list.push(
            KakaoProvider({
                clientId: process.env.KAKAO_CLIENT_ID,
                clientSecret: process.env.KAKAO_CLIENT_SECRET,
            })
        );
    }

    if (process.env.NAVER_CLIENT_ID && process.env.NAVER_CLIENT_SECRET) {
        list.push(
            NaverProvider({
                clientId: process.env.NAVER_CLIENT_ID,
                clientSecret: process.env.NAVER_CLIENT_SECRET,
            })
        );
    }

    return list;
}

export const authOptions: NextAuthOptions = {
    providers: buildProviders(),
    callbacks: {
        async signIn({ user, account, profile }) {
            if (!account || account.provider === "credentials") {
                return true;
            }

            if (!SOCIAL_PROVIDERS.has(account.provider)) {
                return false;
            }

            const provider = account.provider as SocialProvider;
            const providerAccountId = account.providerAccountId?.trim();
            const rawEmail = user?.email?.trim() || "";
            const email = rawEmail.toLowerCase();

            if (!providerAccountId || !email) {
                return "/login?error=OAuthEmailRequired";
            }

            // Google 이메일 미인증 계정 차단
            if (provider === "google") {
                const emailVerifiedFlag = (profile as { email_verified?: boolean } | undefined)
                    ?.email_verified;
                if (emailVerifiedFlag === false) {
                    return "/login?error=OAuthEmailUnverified";
                }
            }

            try {
                const conn = await dbConnect();
                if (!conn) {
                    return "/login?error=DatabaseError";
                }

                // 1) 이미 연동된 소셜 계정 우선 조회
                let dbUser = await User.findOne({
                    "oauthAccounts.provider": provider,
                    "oauthAccounts.providerAccountId": providerAccountId,
                });

                // 2) 미연동 시 동일 이메일 기존 계정 조회 (안전한 계정 통합)
                if (!dbUser) {
                    dbUser = await User.findOne({ email });
                }

                if (dbUser) {
                    if (dbUser.isDeleted) {
                        return "/login?error=AccountDeleted";
                    }
                    // 보안 원칙: 관리자는 /admin/login 이메일+비밀번호 전용 유지
                    if (dbUser.role === "admin") {
                        return "/login?error=AdminOAuthBlocked";
                    }
                    if (dbUser.role === "partner" && dbUser.status !== "approved") {
                        return "/login?error=PartnerPending";
                    }

                    const existingAccounts: IOAuthAccount[] = Array.isArray(dbUser.oauthAccounts)
                        ? dbUser.oauthAccounts
                        : [];
                    const alreadyLinked = existingAccounts.some(
                        (a) =>
                            a.provider === provider &&
                            a.providerAccountId === providerAccountId
                    );

                    const updateOps: Record<string, unknown> = {};
                    if (!alreadyLinked) {
                        updateOps.$push = {
                            oauthAccounts: {
                                provider,
                                providerAccountId,
                                email,
                                connectedAt: new Date(),
                            },
                        };
                    }
                    const setOps: Record<string, unknown> = {};
                    if (!dbUser.emailVerified) {
                        setOps.emailVerified = new Date();
                    }
                    if (!dbUser.avatar_url && user?.image) {
                        setOps.avatar_url = user.image;
                    }
                    if (Object.keys(setOps).length > 0) {
                        updateOps.$set = setOps;
                    }
                    if (Object.keys(updateOps).length > 0) {
                        await User.findByIdAndUpdate(dbUser._id, updateOps);
                    }
                } else {
                    const fallbackName = email.split("@")[0] || "회원";
                    const cleanName = (user?.name?.trim() || fallbackName).slice(0, 60);

                    dbUser = await User.create({
                        email,
                        name: cleanName,
                        role: "user",
                        status: "none",
                        avatar_url: user?.image || undefined,
                        emailVerified: new Date(),
                        oauthAccounts: [
                            {
                                provider,
                                providerAccountId,
                                email,
                                connectedAt: new Date(),
                            },
                        ],
                        terms_agreed_at: null,
                        privacy_agreed_at: null,
                    });
                }

                user.id = dbUser._id.toString();
                user.role = dbUser.role;
                user.name = dbUser.name;
                user.email = dbUser.email;
                return true;
            } catch (error) {
                console.error("[AUTH] OAuth signIn error:", error);
                return "/login?error=OAuthSignInFailed";
            }
        },
        async jwt({ token, user, account, trigger }) {
            if (user) {
                token.role = user.role;
                token.id = user.id;
            }

            // OAuth 직후 token.id가 MongoDB ObjectId인지 방어 검증
            if (
                account &&
                account.provider !== "credentials" &&
                account.providerAccountId &&
                (!token.id || !mongoose.Types.ObjectId.isValid(token.id))
            ) {
                try {
                    const conn = await dbConnect();
                    if (conn) {
                        const found = await User.findOne({
                            "oauthAccounts.provider": account.provider,
                            "oauthAccounts.providerAccountId": account.providerAccountId,
                        })
                            .select("_id role")
                            .lean<{ _id: mongoose.Types.ObjectId; role: string } | null>();
                        if (found) {
                            token.id = found._id.toString();
                            token.role = found.role;
                        }
                    }
                } catch {
                    // ignore transient DB error
                }
            }

            if (trigger === "update" && token.id && mongoose.Types.ObjectId.isValid(token.id)) {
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
            if (session.user && token.id && mongoose.Types.ObjectId.isValid(token.id)) {
                try {
                    const conn = await dbConnect();
                    if (conn) {
                        const freshUser = await User.findById(token.id)
                            .select("role partnerType status name email isDeleted terms_agreed_at privacy_agreed_at")
                            .lean<{
                                _id: unknown;
                                role: string;
                                partnerType?: "artist" | "logistics" | null;
                                status: string;
                                name: string;
                                email: string;
                                isDeleted?: boolean;
                                terms_agreed_at?: Date | null;
                                privacy_agreed_at?: Date | null;
                            } | null>();

                        if (!freshUser || freshUser.isDeleted || (freshUser.role === "partner" && freshUser.status !== "approved")) {
                            session.user.id = "";
                            session.user.role = "guest";
                            session.user.partnerType = null;
                            session.user.needsTermsAgreement = false;
                            return session;
                        }

                        session.user.role = freshUser.role;
                        session.user.partnerType =
                            freshUser.partnerType || (freshUser.role === "partner" ? "artist" : null);
                        session.user.status = freshUser.status;
                        session.user.name = freshUser.name;
                        session.user.email = freshUser.email;
                        session.user.id = token.id ?? "";
                        session.user.needsTermsAgreement =
                            !freshUser.terms_agreed_at || !freshUser.privacy_agreed_at;
                    } else {
                        session.user.id = "";
                        session.user.role = "guest";
                        session.user.needsTermsAgreement = false;
                    }
                } catch (error) {
                    console.error("Session refresh error:", error);
                    session.user.id = "";
                    session.user.role = "guest";
                    session.user.needsTermsAgreement = false;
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
