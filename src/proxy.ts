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

    // 2. Partner Protection (requires approved partner or admin role)
    if (path.startsWith("/partner")) {
        if (path === "/partner/login" || path === "/partner/join") {
            return NextResponse.next();
        }
        if (!token) {
            return NextResponse.redirect(new URL("/partner/login", req.url));
        }
        if (role !== "partner" && role !== "admin") {
            return NextResponse.redirect(new URL("/partner/join", req.url));
        }
    }

    return NextResponse.next();
}

export const config = {
    matcher: ["/admin", "/admin/:path*", "/partner", "/partner/:path*"],
};
