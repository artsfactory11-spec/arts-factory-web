import type { Metadata } from 'next';
import dbConnect from '@/lib/mongodb';
import Magazine from '@/models/Magazine';
import Notice, { IBaseNotice } from '@/models/Notice';
import { isValidObjectId } from '@/lib/auth-guards';
import MagazineClientView, { SerializedMagazine } from '@/components/magazine/MagazineClientView';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
    title: '매거진 & 공지사항 (컬렉티브)',
    description: '예술공장(Arts Factory)이 전하는 현대 미술 아티스트 인터뷰, 전시 소식 및 공식 공지사항을 확인하세요.',
    openGraph: {
        title: 'ARTS FACTORY | Magazine & Notices',
        description: '예술공장이 전하는 예술가들의 이야기와 동시대 미술의 새로운 흐름',
        type: 'website',
    },
};

interface Props {
    searchParams: Promise<{ tab?: string; id?: string }>;
}

export default async function MagazinePage({ searchParams }: Props) {
    const resolved = await searchParams;
    const initialTab: 'magazine' | 'notice' = resolved.tab === 'notice' ? 'notice' : 'magazine';
    const noticeId = typeof resolved.id === 'string' && isValidObjectId(resolved.id) ? resolved.id : null;

    let initialMagazines: SerializedMagazine[] = [];
    let initialNotices: IBaseNotice[] = [];
    let initialSelectedNotice: IBaseNotice | null = null;

    const conn = await dbConnect();
    if (conn) {
        const now = new Date();
        const [magRows, noticeRows, selectedRow] = await Promise.all([
            Magazine.find({ is_published: true }).sort({ createdAt: -1 }).limit(100).lean(),
            Notice.find({
                isActive: true,
                startDate: { $lte: now },
                endDate: { $gte: now },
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

    return (
        <main className="min-h-screen bg-white">
            {/* Premium Header */}
            <header className="pt-32 pb-12 px-6 lg:px-12 bg-surface">
                <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col md:flex-row md:items-end justify-between gap-8">
                        <div>
                            <span className="text-xs font-black tracking-[0.25em] text-accent uppercase mb-6 block animate-in fade-in slide-in-from-bottom-2 duration-700">
                                아트팩토리 소식
                            </span>
                            <h1 className="text-7xl md:text-8xl font-serif font-light tracking-tighter text-black mb-10 animate-in fade-in slide-in-from-bottom-3 duration-1000">
                                컬렉티브
                            </h1>
                            <p className="max-w-xl text-xl text-gray-600 font-serif italic leading-relaxed animate-in fade-in slide-in-from-bottom-4 duration-1000 delay-200">
                                예술공장이 전하는 예술가들의 이야기와 <br />
                                동시대 미술의 새로운 흐름을 제안합니다.
                            </p>
                        </div>
                    </div>
                </div>
            </header>

            <section className="px-6 lg:px-12 py-20">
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
