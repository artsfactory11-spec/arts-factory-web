'use server';

import mongoose from "mongoose";
import dbConnect from "@/lib/mongodb";
import Artwork from "@/models/Artwork";
import User from "@/models/User";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import {
    escapeRegex,
    asCleanString,
    isValidObjectId,
    getErrorMessage,
} from "@/lib/auth-guards";

interface IFilter {
    category?: string;
    style?: string;
    subject?: string;
    season?: string;
    space?: string;
    artist_id?: string;
    price_range?: string;
    size?: string;
    sort?: string;
    availableOnly?: boolean;
}

export async function getArtworks({
    page = 1,
    limit = 20,
    filter = {},
    search = ''
}: {
    page?: number;
    limit?: number;
    filter?: IFilter;
    search?: string;
}) {
    try {
        const conn = await dbConnect();
        if (!conn) return { success: false, error: "데이터베이스 연결에 실패했습니다." };

        const safePage = Math.max(1, Math.floor(Number(page) || 1));
        const safeLimit = Math.min(60, Math.max(1, Math.floor(Number(limit) || 20)));

        const query: Record<string, unknown> = { status: 'approved' };
        const andConditions: Record<string, unknown>[] = [];

        if (filter.availableOnly) {
            andConditions.push({
                $or: [
                    { rental_status: 'available' },
                    { rental_status: { $exists: false } },
                    { rental_status: null },
                ],
            });
        }

        const cleanSearch = asCleanString(search, 100);
        if (cleanSearch) {
            const safePattern = escapeRegex(cleanSearch);
            const matchingArtists = await User.find({
                role: 'partner',
                status: 'approved',
                name: { $regex: safePattern, $options: 'i' }
            })
                .select('_id')
                .limit(100)
                .lean();
            const artistIds = matchingArtists.map((a) => a._id);

            andConditions.push({
                $or: [
                    { title: { $regex: safePattern, $options: 'i' } },
                    { artist_id: { $in: artistIds } }
                ],
            });
        }

        if (andConditions.length > 0) {
            query.$and = andConditions;
        }

        const category = asCleanString(filter.category, 100);
        if (category && category !== 'All') query.category = category;

        const style = asCleanString(filter.style, 100);
        if (style && style !== 'All') query.style = style;

        const subject = asCleanString(filter.subject, 100);
        if (subject && subject !== 'All') query.subject = subject;

        const season = asCleanString(filter.season, 100);
        if (season && season !== 'All') query.season = season;

        const space = asCleanString(filter.space, 100);
        if (space && space !== 'All') query.space = space;

        if (filter.artist_id && isValidObjectId(filter.artist_id)) {
            query.artist_id = new mongoose.Types.ObjectId(filter.artist_id);
        }

        // Price range filtering (가격 미정 0원 "별도 문의" 작품은 금액 필터에서 제외)
        const priceRange = asCleanString(filter.price_range, 60);
        if (priceRange && priceRange !== 'All') {
            const [rawMin, rawMax] = priceRange.split('-');
            const min = rawMin !== '' && rawMin !== undefined ? Number(rawMin) : NaN;
            const max = rawMax !== '' && rawMax !== undefined ? Number(rawMax) : NaN;
            const priceQuery: Record<string, number> = {};
            if (Number.isFinite(min) && min > 0) {
                priceQuery.$gte = min;
            } else {
                priceQuery.$gt = 0;
            }
            if (Number.isFinite(max) && max > 0) priceQuery.$lte = max;
            if (Object.keys(priceQuery).length > 0) {
                query.price = priceQuery;
            }
        }

        // Size filtering mapped accurately to numeric `ho` ranges (with width/height cm fallback when ho is missing)
        const sizeFilter = asCleanString(filter.size, 20);
        if (sizeFilter && sizeFilter !== 'All') {
            let sizeCondition: Record<string, unknown> | null = null;
            if (sizeFilter === 'S') {
                sizeCondition = {
                    $or: [
                        { ho: { $gt: 0, $lte: 10 } },
                        {
                            $and: [
                                { $or: [{ ho: { $exists: false } }, { ho: null }, { ho: { $lte: 0 } }] },
                                { $or: [{ width: { $gt: 0, $lte: 55 } }, { height: { $gt: 0, $lte: 55 } }] },
                                { width: { $lte: 55 } },
                                { height: { $lte: 55 } },
                            ],
                        },
                    ],
                };
            } else if (sizeFilter === 'M') {
                sizeCondition = {
                    $or: [
                        { ho: { $gte: 11, $lte: 30 } },
                        {
                            $and: [
                                { $or: [{ ho: { $exists: false } }, { ho: null }, { ho: { $lte: 0 } }] },
                                { $or: [{ width: { $gt: 55, $lte: 95 } }, { height: { $gt: 55, $lte: 95 } }] },
                                { width: { $lte: 95 } },
                                { height: { $lte: 95 } },
                            ],
                        },
                    ],
                };
            } else if (sizeFilter === 'L') {
                sizeCondition = {
                    $or: [
                        { ho: { $gte: 31, $lte: 60 } },
                        {
                            $and: [
                                { $or: [{ ho: { $exists: false } }, { ho: null }, { ho: { $lte: 0 } }] },
                                { $or: [{ width: { $gt: 95, $lte: 135 } }, { height: { $gt: 95, $lte: 135 } }] },
                                { width: { $lte: 135 } },
                                { height: { $lte: 135 } },
                            ],
                        },
                    ],
                };
            } else if (sizeFilter === 'XL') {
                sizeCondition = {
                    $or: [
                        { ho: { $gte: 61 } },
                        {
                            $and: [
                                { $or: [{ ho: { $exists: false } }, { ho: null }, { ho: { $lte: 0 } }] },
                                { $or: [{ width: { $gt: 135 } }, { height: { $gt: 135 } }] },
                            ],
                        },
                    ],
                };
            }
            if (sizeCondition) {
                andConditions.push(sizeCondition);
                query.$and = andConditions;
            }
        }

        const skip = (safePage - 1) * safeLimit;
        let artworksPromise: Promise<unknown[]>;
        if (filter.sort === 'price_asc') {
            // 가격 낮은순 정렬 시 0원(별도 문의) 작품은 목록 최하단으로 배치
            artworksPromise = Artwork.aggregate([
                { $match: query },
                {
                    $addFields: {
                        _sortPrice: {
                            $cond: [{ $gt: ['$price', 0] }, '$price', 999999999999],
                        },
                    },
                },
                { $sort: { _sortPrice: 1, createdAt: -1 } },
                { $skip: skip },
                { $limit: safeLimit },
                {
                    $lookup: {
                        from: 'users',
                        localField: 'artist_id',
                        foreignField: '_id',
                        pipeline: [{ $project: { name: 1 } }],
                        as: '_artistDoc',
                    },
                },
                {
                    $addFields: {
                        artist_id: { $arrayElemAt: ['$_artistDoc', 0] },
                    },
                },
                { $project: { _sortPrice: 0, _artistDoc: 0 } },
            ]);
        } else {
            const sortOption: Record<string, 1 | -1> =
                filter.sort === 'price_desc' ? { price: -1, createdAt: -1 } : { createdAt: -1 };
            artworksPromise = Artwork.find(query)
                .sort(sortOption)
                .skip(skip)
                .limit(safeLimit)
                .populate('artist_id', 'name')
                .lean();
        }

        const [totalCount, artworks, session] = await Promise.all([
            Artwork.countDocuments(query),
            artworksPromise,
            getServerSession(authOptions),
        ]);

        // 로그인 사용자의 위시리스트 상태를 정확히 하이드레이션
        let wishedIdSet = new Set<string>();
        if (session?.user?.id && isValidObjectId(session.user.id)) {
            const currentUser = await User.findById(session.user.id)
                .select('wishlist')
                .lean<{ wishlist?: { toString(): string }[] } | null>();
            if (currentUser?.wishlist) {
                wishedIdSet = new Set(currentUser.wishlist.map((id) => id.toString()));
            }
        }

        const serialized = JSON.parse(JSON.stringify(artworks)).map(
            (art: Record<string, unknown> & { _id: string }) => ({
                ...art,
                isWished: wishedIdSet.has(art._id),
            })
        );

        return {
            success: true,
            artworks: serialized,
            pagination: {
                currentPage: safePage,
                totalPages: Math.ceil(totalCount / safeLimit),
                totalCount,
                hasMore: safePage * safeLimit < totalCount
            }
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}
