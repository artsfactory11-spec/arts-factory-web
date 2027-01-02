export const dynamic = 'force-dynamic';

import type { Metadata } from 'next';
import Link from 'next/link';
import { getServerSession } from 'next-auth';
import { AlertCircle } from 'lucide-react';
import { authOptions } from '@/lib/auth';
import { getArtistClaimPreview } from '@/app/actions/artist-claim';
import ArtistClaimClient from '@/components/partner/ArtistClaimClient';

export const metadata: Metadata = {
    title: '작가 계정 연결 초대',
    description: '아트팩토리 등록 작가 프로필 및 작품을 본인 계정으로 안전하게 연결합니다.',
};

interface PageProps {
    params: Promise<{ token: string }>;
}

export default async function ArtistClaimPage({ params }: PageProps) {
    const { token } = await params;
    const [previewRes, session] = await Promise.all([
        getArtistClaimPreview(token),
        getServerSession(authOptions),
    ]);

    const sessionUser = session?.user?.id
        ? {
              id: session.user.id,
              name: session.user.name || '회원',
              email: session.user.email || '',
              role: session.user.role || 'user',
          }
        : null;

    return (
        <main className="min-h-screen bg-surface pt-10 sm:pt-16 pb-24 px-4 sm:px-6">
            <div className="max-w-lg mx-auto">
                {!previewRes.success || !previewRes.preview ? (
                    <div className="bg-white rounded-[32px] border border-gray-100 shadow-sm p-8 sm:p-10 text-center space-y-5">
                        <div className="w-14 h-14 rounded-full bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
                            <AlertCircle className="w-7 h-7" />
                        </div>
                        <div className="space-y-2">
                            <h1 className="text-xl sm:text-2xl font-serif text-charcoal">
                                {previewRes.reason === 'used'
                                    ? '이미 연결이 완료된 링크입니다'
                                    : '초대 링크를 사용할 수 없습니다'}
                            </h1>
                            <p className="text-sm text-gray-600 leading-relaxed">
                                {previewRes.error ||
                                    '링크가 만료되었거나 잘못되었습니다. 아트팩토리 관리자에게 새 초대 링크를 요청해 주세요.'}
                            </p>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2.5 pt-2">
                            <Link
                                href="/partner/login"
                                className="flex-1 py-3 rounded-2xl bg-charcoal hover:bg-black text-white text-xs sm:text-sm font-bold transition-colors"
                            >
                                작가 포털 로그인
                            </Link>
                            <Link
                                href="/"
                                className="flex-1 py-3 rounded-2xl bg-gray-100 hover:bg-gray-200 text-charcoal text-xs sm:text-sm font-bold transition-colors"
                            >
                                홈으로 이동
                            </Link>
                        </div>
                    </div>
                ) : (
                    <ArtistClaimClient
                        token={token}
                        preview={previewRes.preview}
                        sessionUser={sessionUser}
                    />
                )}
            </div>
        </main>
    );
}
