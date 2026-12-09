import dbConnect from "@/lib/mongodb";
import Settings from "@/models/Settings";
import User from "@/models/User";
import Artwork from "@/models/Artwork";
import Magazine from "@/models/Magazine";
import Notice from "@/models/Notice";
import Order from "@/models/Order";
import LogisticsConfig from "@/models/LogisticsConfig";
import { PUBLIC_ARTIST_PROJECTION, SAFE_USER_PROJECTION, isValidObjectId } from "@/lib/auth-guards";
import {
    DEFAULT_LOGISTICS_CONFIG,
    DEFAULT_LOGISTICS_CONSULT_PHONE,
    LogisticsPricingConfig,
} from "@/lib/logistics-pricing";

/**
 * Pure server-side data fetchers for Server Components.
 * Unlike 'use server' Server Actions, these can be called safely during initial SSR / prerender.
 */

export async function fetchSiteSettings() {
    try {
        const conn = await dbConnect();
        if (!conn) return null;
        const settings = await Settings.findOne({}).lean();
        return settings ? JSON.parse(JSON.stringify(settings)) : null;
    } catch (error) {
        console.error("fetchSiteSettings error:", error);
        return null;
    }
}

export async function fetchLogisticsPageConfig(): Promise<{
    config: LogisticsPricingConfig;
    consultPhone: string;
}> {
    try {
        const conn = await dbConnect();
        if (!conn) {
            return {
                config: { ...DEFAULT_LOGISTICS_CONFIG },
                consultPhone: DEFAULT_LOGISTICS_CONSULT_PHONE,
            };
        }
        const [doc, settings] = await Promise.all([
            LogisticsConfig.findOne({ singletonKey: "default" })
                .lean<(Partial<LogisticsPricingConfig> & { consultPhone?: string }) | null>(),
            Settings.findOne({}).select("phone").lean<{ phone?: string } | null>(),
        ]);

        const merged: LogisticsPricingConfig = { ...DEFAULT_LOGISTICS_CONFIG };
        if (doc) {
            (Object.keys(DEFAULT_LOGISTICS_CONFIG) as (keyof LogisticsPricingConfig)[]).forEach((key) => {
                const val = doc[key];
                if (typeof val === "number" && Number.isFinite(val)) {
                    merged[key] = val;
                }
            });
        }

        const customPhone = typeof doc?.consultPhone === "string" ? doc.consultPhone.trim() : "";
        const fallbackPhone =
            (typeof settings?.phone === "string" && settings.phone.trim()) || DEFAULT_LOGISTICS_CONSULT_PHONE;

        return {
            config: merged,
            consultPhone: customPhone || fallbackPhone,
        };
    } catch (error) {
        console.error("fetchLogisticsPageConfig error:", error);
        return {
            config: { ...DEFAULT_LOGISTICS_CONFIG },
            consultPhone: DEFAULT_LOGISTICS_CONSULT_PHONE,
        };
    }
}

export async function fetchLogisticsConfig(): Promise<LogisticsPricingConfig> {
    const { config } = await fetchLogisticsPageConfig();
    return config;
}

export async function fetchApprovedArtists() {
    try {
        const conn = await dbConnect();
        if (!conn) return [];
        const artists = await User.find({ role: 'partner', status: 'approved' })
            .select(PUBLIC_ARTIST_PROJECTION)
            .sort({ isSpotlight: -1, createdAt: -1 })
            .limit(200)
            .lean();
        return JSON.parse(JSON.stringify(artists));
    } catch (error) {
        console.error("fetchApprovedArtists error:", error);
        return [];
    }
}

export async function fetchPublicArtistById(id: string) {
    try {
        if (!isValidObjectId(id)) return null;
        const conn = await dbConnect();
        if (!conn) return null;
        const artist = await User.findOne({ _id: id, role: 'partner', status: 'approved' })
            .select(PUBLIC_ARTIST_PROJECTION)
            .lean();
        return artist ? JSON.parse(JSON.stringify(artist)) : null;
    } catch (error) {
        console.error("fetchPublicArtistById error:", error);
        return null;
    }
}

export async function fetchPartnerDashboardStats(artistId: string) {
    try {
        if (!isValidObjectId(artistId)) {
            return { total: 0, approved: 0, pending: 0, rejected: 0 };
        }
        const conn = await dbConnect();
        if (!conn) return { total: 0, approved: 0, pending: 0, rejected: 0 };

        const [total, approved, pending, rejected] = await Promise.all([
            Artwork.countDocuments({ artist_id: artistId }),
            Artwork.countDocuments({ artist_id: artistId, status: 'approved' }),
            Artwork.countDocuments({ artist_id: artistId, status: 'pending' }),
            Artwork.countDocuments({ artist_id: artistId, status: 'rejected' }),
        ]);

        return { total, approved, pending, rejected };
    } catch (error) {
        console.error("fetchPartnerDashboardStats error:", error);
        return { total: 0, approved: 0, pending: 0, rejected: 0 };
    }
}

export async function fetchUserWishlist(userId: string) {
    try {
        if (!isValidObjectId(userId)) return [];
        const conn = await dbConnect();
        if (!conn) return [];
        const user = await User.findById(userId)
            .select('wishlist')
            .populate({
                path: 'wishlist',
                match: { status: 'approved' },
                populate: { path: 'artist_id', select: 'name' },
            })
            .lean<{ wishlist?: unknown[] } | null>();
        return JSON.parse(JSON.stringify((user?.wishlist || []).filter(Boolean)));
    } catch (error) {
        console.error("fetchUserWishlist error:", error);
        return [];
    }
}

export async function fetchPublishedMagazineById(id: string, incrementView = false) {
    try {
        if (!isValidObjectId(id)) return null;
        const conn = await dbConnect();
        if (!conn) return null;
        const magazine = await Magazine.findOne({ _id: id, is_published: true }).lean();
        if (!magazine) return null;
        if (incrementView) {
            await Magazine.findByIdAndUpdate(id, { $inc: { view_count: 1 } });
        }
        return JSON.parse(JSON.stringify(magazine));
    } catch (error) {
        console.error("fetchPublishedMagazineById error:", error);
        return null;
    }
}

export async function fetchAdminDashboardInitialData() {
    const conn = await dbConnect();
    if (!conn) {
        return {
            stats: { totalArtworks: 0, pendingArtworks: 0, totalArtists: 0, pendingArtists: 0, monthlyRevenue: 0 },
            artworks: [],
            partners: [],
            regularUsers: [],
            magazines: [],
            notices: [],
        };
    }

    const now = new Date();
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);

    const [
        totalArtworks,
        pendingArtworks,
        totalArtists,
        pendingArtists,
        revenueAgg,
        artworks,
        partners,
        regularUsers,
        magazines,
        notices,
    ] = await Promise.all([
        Artwork.countDocuments({}),
        Artwork.countDocuments({ status: 'pending' }),
        User.countDocuments({ role: 'partner', status: 'approved' }),
        User.countDocuments({ status: 'pending' }),
        Order.aggregate([
            {
                $match: {
                    status: { $in: ['paid', 'shipping', 'completed'] },
                    createdAt: { $gte: startOfMonth },
                },
            },
            { $group: { _id: null, total: { $sum: '$total_amount' } } },
        ]),
        Artwork.find({}).sort({ createdAt: -1 }).limit(300).populate('artist_id', 'name').lean(),
        User.find({ role: 'partner' }).select(SAFE_USER_PROJECTION).sort({ createdAt: -1 }).limit(300).lean(),
        User.find({ role: 'user' }).select(SAFE_USER_PROJECTION).sort({ createdAt: -1 }).limit(300).lean(),
        Magazine.find({}).sort({ createdAt: -1 }).limit(200).lean(),
        Notice.find({}).sort({ createdAt: -1 }).limit(200).lean(),
    ]);

    return {
        stats: {
            totalArtworks,
            pendingArtworks,
            totalArtists,
            pendingArtists,
            monthlyRevenue: revenueAgg[0]?.total ?? 0,
        },
        artworks: JSON.parse(JSON.stringify(artworks)),
        partners: JSON.parse(JSON.stringify(partners)),
        regularUsers: JSON.parse(JSON.stringify(regularUsers)),
        magazines: JSON.parse(JSON.stringify(magazines)),
        notices: JSON.parse(JSON.stringify(notices)),
    };
}
