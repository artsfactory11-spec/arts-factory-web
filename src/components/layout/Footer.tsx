import Link from 'next/link';
import { fetchSiteSettings } from '@/lib/queries';
import { Instagram, Youtube, Chrome, MapPin, MessageCircle } from 'lucide-react';
import FooterVisibilityWrapper from './FooterVisibilityWrapper';

export default async function Footer() {
    const dbSettings = await fetchSiteSettings();
    const s = dbSettings || {
        siteName: 'ARTS FACTORY',
        companyName: '(주)아츠팩토리',
        representative: '이효주',
        businessNumber: '227-13-96095',
        mailOrderNumber: '제2020-광주동구-0011호',
        address: '광주광역시 동구 문화전당로23번길 7, 2층 202호(남동)',
        phone: '062.224.0801',
        fax: '062.224.0901',
        email: 'artrental09@naver.com',
        bankName: 'IBK기업은행',
        accountNumber: '187-082975-01-013',
        accountHolder: '(예술공장)',
        operationHours: 'MON-FRI 10:00 - 18:00 / SAT 10:00 - 14:00 (LUNCH 12:00 ~ 13:00 / 주말, 공휴일 휴무)',
        snsLinks: { instagram: '', blog: '', youtube: '', kakaotalk: '' }
    };

    const snsLinks = s.snsLinks || {};

    return (
        <FooterVisibilityWrapper>
            <footer className="bg-[#111111] text-white pt-10 pb-8 px-6 lg:px-12 mt-4">
                <div className="max-w-7xl mx-auto">
                    {/* Upper Section: Compact Grid */}
                    <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center gap-8 mb-8 pb-8 border-b border-white/[0.08]">
                        {/* Brand & Terms */}
                        <div className="flex flex-col md:flex-row items-start md:items-center gap-6">
                            <h2 className="text-2xl font-serif font-light tracking-tighter text-white">{s.siteName}</h2>
                            <nav className="flex gap-x-5 text-xs lg:text-[13px] font-bold tracking-wider uppercase text-gray-300">
                                <Link href="/about" className="hover:text-accent transition-colors">소개</Link>
                                <Link href="/terms" className="hover:text-accent transition-colors">이용약관</Link>
                                <Link href="/privacy" className="hover:text-accent transition-colors">개인정보처리방침</Link>
                            </nav>
                        </div>

                        {/* CS & Hours */}
                        <div className="flex flex-col md:flex-row items-start md:items-center gap-6 md:gap-12">
                            <div className="flex items-center gap-4">
                                <div className="text-xs font-black tracking-[0.2em] text-accent uppercase">고객센터</div>
                                <a href={`tel:${s.phone}`} className="text-2xl font-serif text-white tracking-tight hover:text-accent transition-colors">
                                    {s.phone}
                                </a>
                            </div>
                            <div className="text-xs lg:text-[13px] text-gray-300 font-sans tracking-wide leading-relaxed">
                                {s.operationHours}
                            </div>
                        </div>

                        {/* Banking - Responsive wrap */}
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 bg-white/[0.05] px-5 py-2.5 rounded-2xl lg:rounded-full border border-white/10 shadow-sm">
                            <div className="flex items-center gap-2">
                                <div className="w-1.5 h-1.5 rounded-full bg-accent" />
                                <span className="text-xs sm:text-sm font-bold text-gray-300">{s.bankName}</span>
                            </div>
                            <span className="text-sm font-sans text-gray-200 tracking-tight">{s.accountNumber}</span>
                            <span className="text-xs font-bold text-gray-400 uppercase tracking-wider">예금주. {s.accountHolder}</span>
                        </div>
                    </div>

                    {/* Lower Section: Corporate & Copyright Combined */}
                    <div className="flex flex-col lg:flex-row justify-between items-center gap-6">
                        <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-5 gap-y-2 text-xs lg:text-[13px] text-gray-300 font-medium tracking-tight leading-relaxed">
                            <span className="text-gray-400">대표. {s.representative}</span>
                            <span className="opacity-30 border-l border-white h-2 hidden md:inline" />
                            <span>사업자등록번호. {s.businessNumber}</span>
                            <span className="opacity-30 border-l border-white h-2 hidden md:inline" />
                            <span>통신판매업신고. {s.mailOrderNumber}</span>
                            <span className="opacity-30 border-l border-white h-2 hidden md:inline" />
                            <span className="flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5 opacity-60 text-accent" /> {s.address}</span>
                            <span className="opacity-30 border-l border-white h-2 hidden md:inline" />
                            <span className="flex items-center gap-1.5 font-sans lowercase text-gray-300 underline underline-offset-4 decoration-white/10">{s.email}</span>
                        </div>

                        <div className="flex items-center gap-10">
                            <div className="flex gap-5">
                                {snsLinks.instagram && (
                                    <a href={snsLinks.instagram} target="_blank" rel="noopener noreferrer" title="인스타그램" aria-label="인스타그램" className="text-gray-400 hover:text-accent transition-colors">
                                        <Instagram className="w-4 h-4" />
                                    </a>
                                )}
                                {snsLinks.blog && (
                                    <a href={snsLinks.blog} target="_blank" rel="noopener noreferrer" title="네이버 블로그" aria-label="네이버 블로그" className="text-gray-400 hover:text-accent transition-colors">
                                        <Chrome className="w-4 h-4" />
                                    </a>
                                )}
                                {snsLinks.youtube && (
                                    <a href={snsLinks.youtube} target="_blank" rel="noopener noreferrer" title="유튜브" aria-label="유튜브" className="text-gray-400 hover:text-accent transition-colors">
                                        <Youtube className="w-4 h-4" />
                                    </a>
                                )}
                                {snsLinks.kakaotalk && (
                                    <a href={snsLinks.kakaotalk} target="_blank" rel="noopener noreferrer" title="카카오톡" aria-label="카카오톡" className="text-gray-400 hover:text-accent transition-colors">
                                        <MessageCircle className="w-4 h-4" />
                                    </a>
                                )}
                            </div>
                            <p className="text-xs text-gray-400 font-bold tracking-[0.2em] uppercase whitespace-nowrap">
                                © {new Date().getFullYear()} {s.siteName}
                            </p>
                        </div>
                    </div>
                </div>
            </footer>
        </FooterVisibilityWrapper>
    );
}
