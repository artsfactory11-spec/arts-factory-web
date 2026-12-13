export const dynamic = 'force-dynamic';

import { fetchUserWishlist } from "@/lib/queries";
import WishlistContainer from "@/components/gallery/WishlistContainer";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import Link from "next/link";
import { Heart, LogIn } from "lucide-react";
import { Metadata } from "next";

export const metadata: Metadata = {
    title: "위시리스트",
    description: "아트팩토리에서 찜한 작품들을 모아 보고 한 번에 상담 문의할 수 있습니다.",
    robots: { index: false, follow: false },
};

export default async function WishlistPage() {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
        return (
            <main className="min-h-screen bg-white pt-24 pb-32 px-6 lg:px-12 flex items-center justify-center">
                <div className="max-w-md w-full text-center bg-gray-50/70 rounded-[36px] p-10 border border-gray-100 space-y-6">
                    <div className="w-16 h-16 bg-white rounded-full flex items-center justify-center mx-auto shadow-sm">
                        <Heart className="w-8 h-8 text-accent" />
                    </div>
                    <h1 className="text-2xl sm:text-3xl font-serif text-black">찜한 작품을 모아보세요</h1>
                    <p className="text-sm text-gray-600 leading-relaxed">
                        로그인하시면 마음에 드는 작품을 위시리스트에 저장하고, 여러 작품을 한 번에 렌탈·구매 상담 문의하실 수 있습니다.
                    </p>
                    <div className="flex flex-col sm:flex-row gap-3 pt-2">
                        <Link
                            href="/login?callbackUrl=/gallery/wishlist"
                            className="flex-1 inline-flex items-center justify-center gap-2 py-3.5 px-6 bg-black text-white rounded-full text-sm font-bold hover:bg-accent hover:text-charcoal transition-colors"
                        >
                            <LogIn className="w-4 h-4" />
                            로그인하기
                        </Link>
                        <Link
                            href="/gallery"
                            className="flex-1 py-3.5 px-6 bg-white border border-gray-200 text-charcoal rounded-full text-sm font-bold hover:border-black transition-colors"
                        >
                            작품 둘러보기
                        </Link>
                    </div>
                </div>
            </main>
        );
    }

    const wishlist = await fetchUserWishlist(session.user.id);

    return (
        <main className="min-h-screen bg-white pt-20 pb-28 px-6 lg:px-12">
            <div className="max-w-7xl mx-auto">
                <header className="mb-14">
                    <span className="text-accent font-black tracking-[0.25em] text-xs uppercase block mb-3">나의 컬렉션</span>
                    <h1 className="text-4xl sm:text-5xl font-serif text-black">위시리스트</h1>
                    <div className="mt-6 h-px w-full bg-gray-100" />
                </header>

                <WishlistContainer initialWishlist={wishlist} />
            </div>
        </main>
    );
}
