'use server';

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
