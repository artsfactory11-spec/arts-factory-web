import { MetadataRoute } from 'next';
import dbConnect from "@/lib/mongodb";
import Artwork from "@/models/Artwork";
import User from "@/models/User";
import Magazine from "@/models/Magazine";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
    const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://artsfactory.co.kr';

    const staticPages: MetadataRoute.Sitemap = [
        '',
        '/gallery',
        '/artists',
        '/magazine',
        '/logistics',
        '/logistics/calculator',
        '/inquiry',
        '/about',
    ].map((route) => ({
        url: `${baseUrl}${route}`,
        lastModified: new Date(),
        changeFrequency: 'daily' as const,
        priority: route === '' ? 1 : 0.9,
    }));

    try {
        const conn = await dbConnect();
        if (!conn) return staticPages;

        const [artworks, artists, magazines] = await Promise.all([
            Artwork.find({ status: 'approved', isDeleted: { $ne: true } }).select('_id updatedAt').lean<{ _id: { toString(): string }; updatedAt?: Date }[]>(),
            User.find({ role: 'partner', status: 'approved', isDeleted: { $ne: true } }).select('_id updatedAt').lean<{ _id: { toString(): string }; updatedAt?: Date }[]>(),
            Magazine.find({ is_published: true }).select('_id updatedAt').lean<{ _id: { toString(): string }; updatedAt?: Date }[]>(),
        ]);

        const artworkUrls: MetadataRoute.Sitemap = artworks.map((art) => ({
            url: `${baseUrl}/artwork/${art._id.toString()}`,
            lastModified: art.updatedAt || new Date(),
            changeFrequency: 'weekly',
            priority: 0.8,
        }));

        const artistUrls: MetadataRoute.Sitemap = artists.map((artist) => ({
            url: `${baseUrl}/artists/${artist._id.toString()}`,
            lastModified: artist.updatedAt || new Date(),
            changeFrequency: 'monthly',
            priority: 0.7,
        }));

        const magazineUrls: MetadataRoute.Sitemap = magazines.map((mag) => ({
            url: `${baseUrl}/magazine/${mag._id.toString()}`,
            lastModified: mag.updatedAt || new Date(),
            changeFrequency: 'monthly',
            priority: 0.6,
        }));

        return [...staticPages, ...artworkUrls, ...artistUrls, ...magazineUrls];
    } catch (error) {
        console.error('Sitemap generation error:', error);
        return staticPages;
    }
}
