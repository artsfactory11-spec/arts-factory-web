import type { Metadata } from "next";
import "./app.css";
import Navbar from "@/components/layout/Navbar";
import AuthContext from "@/components/auth/AuthContext";
import Footer from "@/components/layout/Footer";
import MainContentWrapper from "@/components/layout/MainContentWrapper";
import { CompareProvider } from "@/context/CompareContext";
import { CartProvider } from "@/context/CartContext";
import { WishlistProvider } from "@/context/WishlistContext";
import CompareTray from "@/components/gallery/CompareTray";
import GoogleAnalytics from "@/components/layout/GoogleAnalytics";
import ImageProtection from "@/components/common/ImageProtection";
import { UIProvider } from "@/components/common/UIProvider";
import MotionProvider from "@/components/common/MotionProvider";

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || "https://artsfactory.co.kr";

export const metadata: Metadata = {
  metadataBase: new URL(baseUrl),
  title: {
    default: "ARTS FACTORY | 프리미엄 미술 큐레이션 · 렌탈 · 아트물류",
    template: "%s | ARTS FACTORY",
  },
  description: "현대 미술의 정수, 아트팩토리. 엄선된 작가들의 독창적인 작품을 큐레이션하고 구매, 렌탈 및 전문 아트 물류 서비스를 제공합니다.",
  keywords: ["아트팩토리", "예술공장", "현대 미술", "예술 작품 구매", "그림 렌탈", "아티스트 포트폴리오", "B2B 아트 서비스", "아트 물류"],
  openGraph: {
    title: "ARTS FACTORY | 프리미엄 미술 큐레이션 · 렌탈 · 아트물류",
    description: "큐레이팅된 현대 미술 작품과 아티스트들의 이야기를 만나보세요.",
    url: baseUrl,
    siteName: "ARTS FACTORY",
    locale: "ko_KR",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "ARTS FACTORY | 프리미엄 미술 큐레이션 · 렌탈 · 아트물류",
    description: "큐레이팅된 현대 미술 작품과 아티스트들의 이야기를 만나보세요.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const gaId = process.env.NEXT_PUBLIC_GA_ID || "";

  return (
    <html lang="ko">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://cdn.jsdelivr.net" crossOrigin="anonymous" />
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/static/pretendard-dynamic-subset.min.css"
        />
        {/* eslint-disable-next-line @next/next/no-page-custom-font */}
        <link
          rel="stylesheet"
          href="https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600;700&family=Noto+Serif+KR:wght@400;500;600;700&family=Inter:wght@400;500;600;700;800&display=swap"
        />
      </head>
      <body className="font-sans antialiased text-[#121212] bg-[#F4F1EE]">
        <a
          href="#main-content"
          className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-[200] focus:px-4 focus:py-2.5 focus:rounded-xl focus:bg-black focus:text-white focus:text-sm focus:font-bold focus:shadow-xl"
        >
          본문 바로가기
        </a>
        <GoogleAnalytics ga_id={gaId} />
        <MotionProvider>
        <UIProvider>
          <CartProvider>
            <CompareProvider>
              <AuthContext>
                <WishlistProvider>
                  <ImageProtection />
                  <Navbar />
                  <MainContentWrapper>
                    {children}
                  </MainContentWrapper>
                  <CompareTray />
                  <Footer />
                </WishlistProvider>
              </AuthContext>
            </CompareProvider>
          </CartProvider>
        </UIProvider>
        </MotionProvider>
      </body>
    </html>
  );
}
