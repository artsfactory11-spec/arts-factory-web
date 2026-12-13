import { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://artsfactory.co.kr';

    return {
        rules: [
            {
                userAgent: '*',
                allow: '/',
                disallow: [
                    '/admin/',
                    '/partner/',
                    '/mypage',
                    '/checkout',
                    '/login',
                    '/signup',
                    '/gallery/wishlist',
                    '/gallery/compare',
                    '/logistics/sign/',
                    '/api/',
                ],
            },
        ],
        sitemap: `${baseUrl}/sitemap.xml`,
    };
}
