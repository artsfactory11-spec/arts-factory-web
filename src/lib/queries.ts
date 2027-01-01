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
import { getKstMonthStartUtc, getKstYmd } from "@/lib/kst";

const INTERNAL_FINANCE_CONFIG_KEYS = new Set<keyof LogisticsPricingConfig>([
    'monthlyInsuranceFee',
    'monthlyMaintenanceReserve',
    'monthlyItMarketingFee',
    'monthlyAdminReserve',
    'licenseCapitalTarget',
    'initialCapitalBalance',
]);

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
            Settings.findOne({}).select("phone logisticsPhone").lean<{ phone?: string; logisticsPhone?: string } | null>(),
        ]);

        const merged: LogisticsPricingConfig = { ...DEFAULT_LOGISTICS_CONFIG };
        if (doc) {
            (Object.keys(DEFAULT_LOGISTICS_CONFIG) as (keyof LogisticsPricingConfig)[]).forEach((key) => {
                if (INTERNAL_FINANCE_CONFIG_KEYS.has(key)) return;
                const val = doc[key];
                if (typeof val === "number" && Number.isFinite(val)) {
                    merged[key] = val;
                }
            });
        }
        // 공개 페이지 RSC 페이로드에는 법인 내부 고정비·기초 자본금 정보를 노출하지 않음
        merged.monthlyInsuranceFee = 0;
        merged.monthlyMaintenanceReserve = 0;
        merged.monthlyItMarketingFee = 0;
        merged.monthlyAdminReserve = 0;
        merged.licenseCapitalTarget = 0;
        merged.initialCapitalBalance = 0;

        const settingsLogisticsPhone =
            typeof settings?.logisticsPhone === "string" ? settings.logisticsPhone.trim() : "";
        const customConfigPhone = typeof doc?.consultPhone === "string" ? doc.consultPhone.trim() : "";
        const fallbackPhone =
            (typeof settings?.phone === "string" && settings.phone.trim()) || DEFAULT_LOGISTICS_CONSULT_PHONE;

        return {
            config: merged,
            consultPhone: settingsLogisticsPhone || customConfigPhone || fallbackPhone,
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
        const artists = await User.find({
            role: 'partner',
            status: 'approved',
            partnerType: { $ne: 'logistics' },
        })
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
        const artist = await User.findOne({ _id: id, role: 'partner', status: 'approved', isDeleted: { $ne: true } })
            .select(PUBLIC_ARTIST_PROJECTION)
            .lean();
        return artist ? JSON.parse(JSON.stringify(artist)) : null;
    } catch (error) {
        console.error("fetchPublicArtistById error:", error);
        return null;
    }
}

export async function fetchPublicArtistArtworks(artistId: string, limit = 24) {
    try {
        if (!isValidObjectId(artistId)) {
            return { artworks: [], totalCount: 0, hasMore: false };
        }
        const conn = await dbConnect();
        if (!conn) return { artworks: [], totalCount: 0, hasMore: false };

        const query = { artist_id: artistId, status: 'approved', isDeleted: { $ne: true } };
        const [totalCount, artworks] = await Promise.all([
            Artwork.countDocuments(query),
            Artwork.find(query)
                .sort({ createdAt: -1 })
                .limit(limit)
                .populate('artist_id', 'name')
                .lean(),
        ]);

        return {
            artworks: JSON.parse(JSON.stringify(artworks)),
            totalCount,
            hasMore: totalCount > limit,
        };
    } catch (error) {
        console.error("fetchPublicArtistArtworks error:", error);
        return { artworks: [], totalCount: 0, hasMore: false };
    }
}

export async function fetchActiveNoticesServer() {
    try {
        const conn = await dbConnect();
        if (!conn) return [];
        const kstYmd = getKstYmd();
        const startOfTodayKstAsUtc = new Date(`${kstYmd}T00:00:00.000Z`);
        const endOfTodayKstAsUtc = new Date(`${kstYmd}T23:59:59.999Z`);

        const notices = await Notice.find({
            isActive: true,
            startDate: { $lte: endOfTodayKstAsUtc },
            endDate: { $gte: startOfTodayKstAsUtc },
        })
            .sort({ priority: -1, createdAt: -1 })
            .limit(50)
            .lean();

        return JSON.parse(JSON.stringify(notices));
    } catch (error) {
        console.error("fetchActiveNoticesServer error:", error);
        return [];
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
        const magazine = await Magazine.findOne({ _id: id, is_published: true })
            .select('-liked_keys')
            .lean();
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

    const startOfMonth = getKstMonthStartUtc();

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
        User.countDocuments({ role: 'partner', status: 'approved', partnerType: { $ne: 'logistics' } }),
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
        User.find({
            $or: [{ role: 'partner' }, { status: { $in: ['pending', 'rejected'] } }],
            isDeleted: { $ne: true },
        }).select(SAFE_USER_PROJECTION).sort({ createdAt: -1 }).limit(300).lean(),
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
