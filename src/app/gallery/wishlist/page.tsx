export const dynamic = 'force-dynamic';

import { fetchUserWishlist } from "@/lib/queries";
import WishlistContainer from "@/components/gallery/WishlistContainer";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { Metadata } from "next";

export const metadata: Metadata = {
    title: "위시리스트",
    description: "아트팩토리에서 찜한 작품들을 모아 보고 장바구니 담기 및 일괄 상담 문의를 할 수 있습니다.",
    robots: { index: false, follow: false },
};

export default async function WishlistPage() {
    const session = await getServerSession(authOptions);
    const isGuest = !session?.user?.id;
    const wishlist = session?.user?.id ? await fetchUserWishlist(session.user.id) : [];

    return (
        <main className="min-h-screen bg-white pt-8 sm:pt-10 pb-28 px-6 lg:px-12">
            <div className="max-w-7xl mx-auto">
                <header className="mb-14">
                    <span className="text-accent font-black tracking-[0.25em] text-xs uppercase block mb-3">나의 컬렉션</span>
                    <h1 className="text-4xl sm:text-5xl font-serif text-black">위시리스트</h1>
                    <div className="mt-6 h-px w-full bg-gray-100" />
                </header>

                <WishlistContainer initialWishlist={wishlist} isGuest={isGuest} />
            </div>
        </main>
    );
}
