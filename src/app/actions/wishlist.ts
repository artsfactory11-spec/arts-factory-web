'use server';

import dbConnect from "@/lib/mongodb";
import User from "@/models/User";
import Artwork from "@/models/Artwork";
import { revalidatePath } from "next/cache";
import mongoose from "mongoose";
import { requireSession, isValidObjectId, getErrorMessage } from "@/lib/auth-guards";

export async function toggleWishlist(artworkId: string) {
    try {
        const auth = await requireSession();
        if (!auth.ok) {
            return { success: false, error: 'Unauthorized' };
        }

        if (!isValidObjectId(artworkId)) {
            return { success: false, error: '유효하지 않은 작품 ID입니다.' };
        }

        const exists = await Artwork.exists({ _id: artworkId });
        if (!exists) {
            return { success: false, error: '존재하지 않는 작품입니다.' };
        }

        const objectId = new mongoose.Types.ObjectId(artworkId);
        const alreadyWished = await User.exists({ _id: auth.user.id, wishlist: objectId });

        let isWished = false;
        if (alreadyWished) {
            await User.updateOne({ _id: auth.user.id }, { $pull: { wishlist: objectId } });
            isWished = false;
        } else {
            await User.updateOne({ _id: auth.user.id }, { $addToSet: { wishlist: objectId } });
            isWished = true;
        }

        revalidatePath('/gallery');
        revalidatePath('/gallery/wishlist');
        revalidatePath('/mypage');
        revalidatePath(`/artwork/${artworkId}`);

        return {
            success: true,
            isWished
        };
    } catch (error: unknown) {
        console.error("Toggle Wishlist Error:", error);
        return { success: false, error: getErrorMessage(error) };
    }
}

export async function getWishlist() {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, wishlist: [] };

        const user = await User.findById(auth.user.id)
            .select('wishlist')
            .populate({
                path: 'wishlist',
                match: { status: 'approved' },
                populate: { path: 'artist_id', select: 'name' }
            })
            .lean<{ wishlist?: unknown[] } | null>();

        const wishlist = JSON.parse(JSON.stringify((user?.wishlist || []).filter(Boolean)));

        return {
            success: true,
            wishlist
        };
    } catch (error: unknown) {
        console.error("Get Wishlist Error:", error);
        return { success: false, error: getErrorMessage(error), wishlist: [] };
    }
}

export async function getMyWishlistIds() {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, ids: [] as string[] };

        const user = await User.findById(auth.user.id)
            .select('wishlist')
            .populate({
                path: 'wishlist',
                match: { status: 'approved' },
                select: '_id',
            })
            .lean<{ wishlist?: Array<{ _id: { toString(): string } } | null> } | null>();

        const ids = (user?.wishlist || [])
            .filter((item): item is { _id: { toString(): string } } => Boolean(item && item._id))
            .map((item) => item._id.toString());

        return { success: true, ids };
    } catch (error: unknown) {
        console.error("Get Wishlist IDs Error:", error);
        return { success: false, ids: [] as string[] };
    }
}

/**
 * 비회원 로컬 위시리스트 작품 정보 조회 (공개 승인 작품만 반환)
 */
export async function getArtworksByIds(ids: string[]) {
    try {
        if (!Array.isArray(ids) || ids.length === 0) {
            return { success: true, artworks: [] };
        }
        const validIds = Array.from(new Set(ids.filter((id) => isValidObjectId(id)))).slice(0, 50);
        if (validIds.length === 0) {
            return { success: true, artworks: [] };
        }

        const conn = await dbConnect();
        if (!conn) return { success: false, error: 'DB 연결 실패', artworks: [] };

        const artworks = await Artwork.find({ _id: { $in: validIds }, status: 'approved' })
            .select('title artist_id firebase_image_url price rental_price category rental_status')
            .populate('artist_id', 'name')
            .lean();

        return {
            success: true,
            artworks: JSON.parse(JSON.stringify(artworks)),
        };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error), artworks: [] };
    }
}

/**
 * 비회원 로컬 위시리스트 → 로그인 시 계정 위시리스트 자동 병합
 */
export async function mergeGuestWishlist(ids: string[]) {
    try {
        const auth = await requireSession();
        if (!auth.ok) return { success: false, error: auth.error };

        if (!Array.isArray(ids) || ids.length === 0) return { success: true, merged: 0 };
        const validIds = Array.from(new Set(ids.filter((id) => isValidObjectId(id)))).slice(0, 50);
        if (validIds.length === 0) return { success: true, merged: 0 };

        const existing = await Artwork.find({ _id: { $in: validIds }, status: 'approved' })
            .select('_id')
            .lean<{ _id: mongoose.Types.ObjectId }[]>();

        if (existing.length === 0) return { success: true, merged: 0 };

        await User.updateOne(
            { _id: auth.user.id },
            { $addToSet: { wishlist: { $each: existing.map((a) => a._id) } } }
        );

        revalidatePath('/gallery');
        revalidatePath('/gallery/wishlist');
        revalidatePath('/mypage');
        return { success: true, merged: existing.length };
    } catch (error: unknown) {
        return { success: false, error: getErrorMessage(error) };
    }
}
