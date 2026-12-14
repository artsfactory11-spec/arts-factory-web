import { NextRequest, NextResponse } from "next/server";
import { getToken } from "next-auth/jwt";

export async function proxy(req: NextRequest) {
    const path = req.nextUrl.pathname;
    const secret =
        process.env.NEXTAUTH_SECRET ||
        (process.env.NODE_ENV !== "production" ? "artfactory-dev-only-secret" : undefined);

    const token = await getToken({ req, secret });
    const role = typeof token?.role === "string" ? token.role : undefined;

    // 1. Admin Protection
    if (path.startsWith("/admin")) {
        if (path === "/admin/login") {
            return NextResponse.next();
        }
        if (!token) {
            return NextResponse.redirect(new URL("/admin/login", req.url));
        }
        if (role !== "admin") {
            return NextResponse.redirect(new URL("/admin/login?error=AccessDenied", req.url));
        }
    }

    // 참고: /partner 경로는 src/app/partner/page.tsx (force-dynamic)에서
    // 실시간 DB 세션으로 승인 파트너 / 심사대기 / 반려 / 공개 안내 화면을 직접 분기합니다.
    // (JWT 쿠키 role 지연으로 인한 /partner ↔ /partner/join 무한 리다이렉트 방지)

    return NextResponse.next();
}

export const config = {
    matcher: ["/admin", "/admin/:path*"],
};
