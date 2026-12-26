import type { Metadata } from 'next';
import dbConnect from '@/lib/mongodb';
import Magazine from '@/models/Magazine';
import Notice, { IBaseNotice } from '@/models/Notice';
import { isValidObjectId } from '@/lib/auth-guards';
import MagazineClientView, { SerializedMagazine } from '@/components/magazine/MagazineClientView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: '매거진 · 소식',
    description: '예술공장(Arts Factory)이 전하는 현대 미술 아티스트 인터뷰, 전시 소식 및 공식 공지사항을 확인하세요.',
    alternates: {
        canonical: '/magazine',
    },
    openGraph: {
        title: 'ARTS FACTORY | 매거진 · 소식',
        description: '예술공장이 전하는 예술가들의 이야기와 동시대 미술의 새로운 흐름',
        type: 'website',
    },
};

interface Props {
    searchParams: Promise<{ tab?: string; id?: string }>;
}

export default async function MagazinePage({ searchParams }: Props) {
    const resolved = await searchParams;
    const noticeId = typeof resolved.id === 'string' && isValidObjectId(resolved.id) ? resolved.id : null;

    let initialMagazines: SerializedMagazine[] = [];
    let initialNotices: IBaseNotice[] = [];
    let initialSelectedNotice: IBaseNotice | null = null;

    const conn = await dbConnect();
    if (conn) {
        const now = new Date();
        const kstYmd = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Seoul',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(now);
        const startOfTodayKstAsUtc = new Date(`${kstYmd}T00:00:00.000Z`);
        const endOfTodayKstAsUtc = new Date(`${kstYmd}T23:59:59.999Z`);
        const [magRows, noticeRows, selectedRow] = await Promise.all([
            Magazine.find({ is_published: true })
                .select('-liked_keys')
                .sort({ createdAt: -1 })
                .limit(100)
                .lean(),
            Notice.find({
                isActive: true,
                startDate: { $lte: endOfTodayKstAsUtc },
                endDate: { $gte: startOfTodayKstAsUtc },
            })
                .sort({ priority: -1, createdAt: -1 })
                .limit(50)
                .lean(),
            noticeId ? Notice.findOne({ _id: noticeId, isActive: true }).lean() : Promise.resolve(null),
        ]);

        initialMagazines = JSON.parse(JSON.stringify(magRows));
        initialNotices = JSON.parse(JSON.stringify(noticeRows));
        initialSelectedNotice = selectedRow ? JSON.parse(JSON.stringify(selectedRow)) : null;
    }

    // 매거진 글이 없고 공지사항이 존재하면 자동으로 공지사항 탭을 기본 노출 (빈 화면 방지)
    let initialTab: 'magazine' | 'notice' = 'magazine';
    if (resolved.tab === 'notice' || noticeId) {
        initialTab = 'notice';
    } else if (resolved.tab === 'magazine') {
        initialTab = 'magazine';
    } else if (initialMagazines.length === 0 && initialNotices.length > 0) {
        initialTab = 'notice';
    }

    return (
        <main className="min-h-screen bg-white">
            {/* Premium Header */}
            <header className="pt-10 sm:pt-14 pb-12 px-6 lg:px-12 bg-surface">
                <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
                        <div>
                            <span className="text-xs font-black tracking-[0.25em] text-accent uppercase mb-4 block">
                                아트팩토리 소식
                            </span>
                            <h1 className="text-5xl sm:text-7xl font-serif font-light tracking-tighter text-black mb-6">
                                매거진 &amp; 공지
                            </h1>
                            <p className="max-w-xl text-base sm:text-xl text-gray-600 font-serif leading-relaxed">
                                예술공장이 전하는 전시·아티스트 소식과 <br className="hidden sm:block" />
                                주요 안내사항을 확인하실 수 있습니다.
                            </p>
                        </div>
                    </div>
                </div>
            </header>

            <section className="px-6 lg:px-12 py-14 sm:py-20">
                <div className="max-w-7xl mx-auto">
                    <MagazineClientView
                        initialMagazines={initialMagazines}
                        initialNotices={initialNotices}
                        initialSelectedNotice={initialSelectedNotice}
                        initialTab={initialTab}
                    />
                </div>
            </section>
        </main>
    );
}
