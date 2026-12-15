import mongoose, { Schema, Document } from 'mongoose';
import './User';

export interface IArtwork extends Document {
    title: string;
    description: string;
    artist_id: mongoose.Types.ObjectId;
    category: string; // 장르 및 매체
    style?: string; // 작품 스타일
    subject?: string; // 소재 및 주제
    season?: string;
    space?: string; // 공간 및 인테리어 목적
    size?: string; // 예: 10호 (53 x 45.5cm)
    width?: number; // 가로 (cm)
    height?: number; // 세로 (cm)
    ho?: number; // 호수
    year?: string; // 제작연도
    material?: string; // 재료 (예: Oil on canvas)
    price: number;
    rental_price: number;
    firebase_image_url: string;
    firebase_storage_path: string;
    vr_url?: string;
    status: 'pending' | 'approved' | 'rejected';
    rejection_reason?: string;
    rejected_at?: Date;
    rental_status: 'available' | 'processing' | 'rented' | 'unavailable' | 'sold';
    isCurated: boolean;
    edition_total?: number;
    edition_remaining?: number;
    isDeleted?: boolean;
    deletedAt?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const ArtworkSchema: Schema = new Schema({
    title: { type: String, required: true, trim: true },
    description: { type: String, default: '' },
    artist_id: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    category: { type: String, default: '회화' },
    style: { type: String },
    subject: { type: String },
    season: { type: String },
    space: { type: String },
    size: { type: String },
    width: { type: Number, min: 0 },
    height: { type: Number, min: 0 },
    ho: { type: Number, min: 0 },
    year: { type: String },
    material: { type: String },
    price: { type: Number, default: 0, min: 0 },
    rental_price: { type: Number, default: 0, min: 0 },
    firebase_image_url: { type: String, required: true },
    firebase_storage_path: { type: String, required: true },
    vr_url: { type: String },
    status: { type: String, enum: ['pending', 'approved', 'rejected'], default: 'pending' },
    rejection_reason: { type: String, trim: true },
    rejected_at: { type: Date },
    rental_status: {
        type: String,
        enum: ['available', 'processing', 'rented', 'unavailable', 'sold'],
        default: 'available'
    },
    isCurated: { type: Boolean, default: false },
    edition_total: { type: Number, min: 1 },
    edition_remaining: { type: Number, min: 0 },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
}, { timestamps: true });

ArtworkSchema.index({ status: 1, createdAt: -1 });
ArtworkSchema.index({ artist_id: 1, status: 1 });
ArtworkSchema.index({ status: 1, category: 1, price: 1 });
ArtworkSchema.index({ status: 1, isCurated: 1, createdAt: -1 });
ArtworkSchema.index({ status: 1, ho: 1 });
ArtworkSchema.index({ rental_status: 1 });
ArtworkSchema.index({ firebase_storage_path: 1 }, { sparse: true });
ArtworkSchema.index({ firebase_image_url: 1 });

export default mongoose.models.Artwork || mongoose.model<IArtwork>('Artwork', ArtworkSchema);
