import mongoose, { Schema, Document } from 'mongoose';

export interface IArtistClaimToken extends Document {
    artistId: mongoose.Types.ObjectId;
    tokenHash: string;
    createdBy: mongoose.Types.ObjectId;
    expiresAt: Date;
    usedAt?: Date | null;
    createdAt: Date;
    updatedAt: Date;
}

const ArtistClaimTokenSchema: Schema = new Schema(
    {
        artistId: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
            unique: true,
        },
        tokenHash: {
            type: String,
            required: true,
            unique: true,
        },
        createdBy: {
            type: Schema.Types.ObjectId,
            ref: 'User',
            required: true,
        },
        expiresAt: {
            type: Date,
            required: true,
        },
        usedAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

// 만료 시간 도달 시 MongoDB TTL 자동 삭제 (M0 용량 부담 0)
ArtistClaimTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.ArtistClaimToken ||
    mongoose.model<IArtistClaimToken>('ArtistClaimToken', ArtistClaimTokenSchema);
