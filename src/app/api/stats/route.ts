import { NextResponse } from 'next/server';
import dbConnect from "@/lib/mongodb";
import Artwork from "@/models/Artwork";
import User from "@/models/User";

export async function GET() {
    try {
        const conn = await dbConnect();
        if (!conn) {
            return NextResponse.json({ error: 'Database unavailable' }, { status: 503 });
        }

        const [artworkCount, artistCount] = await Promise.all([
            Artwork.countDocuments({ status: 'approved' }),
            User.countDocuments({ role: 'partner', status: 'approved' }),
        ]);

        return NextResponse.json(
            { artworks: artworkCount, artists: artistCount },
            { headers: { 'Cache-Control': 'public, s-maxage=300, stale-while-revalidate=600' } }
        );
    } catch {
        return NextResponse.json({ error: 'Failed to load stats' }, { status: 500 });
    }
}
