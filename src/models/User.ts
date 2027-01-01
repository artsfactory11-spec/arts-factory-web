import mongoose, { Schema, Document } from 'mongoose';

export interface IUser extends Document {
    email: string;
    password?: string;
    role: 'admin' | 'partner' | 'user';
    name: string;
    artist_specialty?: string;
    artist_bio?: string;
    avatar_url?: string;
    signature_url?: string;
    activity_region?: string;
    activity_material?: string;
    activity_exhibitions?: string;
    instagram_url?: string;
    youtube_url?: string;
    blog_url?: string;
    tiktok_url?: string;
    isApproved: boolean;
    isSpotlight: boolean;
    status: 'pending' | 'approved' | 'rejected' | 'none';
    partner_rejection_reason?: string;
    wishlist: mongoose.Types.ObjectId[];
    // Extended Profile for Commerce
    phone?: string;
    address?: string;
    detailAddress?: string;
    zipCode?: string;
    mustChangePassword?: boolean;
    settlement_bank?: {
        bankName?: string;
        accountNumber?: string;
        accountHolder?: string;
        taxType?: 'individual_33' | 'business_vat';
        businessNumber?: string;
    };
    isDeleted?: boolean;
    deletedAt?: Date;
    emailVerified?: Date | null;
    terms_agreed_at?: Date;
    privacy_agreed_at?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const UserSchema: Schema = new Schema({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, select: false },
    role: { type: String, enum: ['admin', 'partner', 'user'], default: 'user' },
    name: { type: String, required: true, trim: true },
    artist_specialty: { type: String },
    artist_bio: { type: String },
    avatar_url: { type: String },
    signature_url: { type: String },
    activity_region: { type: String },
    activity_material: { type: String },
    activity_exhibitions: { type: String },
    instagram_url: { type: String },
    youtube_url: { type: String },
    blog_url: { type: String },
    tiktok_url: { type: String },
    isApproved: { type: Boolean, default: false },
    isSpotlight: { type: Boolean, default: false },
    status: { type: String, enum: ['pending', 'approved', 'rejected', 'none'], default: 'none' },
    partner_rejection_reason: { type: String },
    wishlist: [{ type: Schema.Types.ObjectId, ref: 'Artwork' }],
    // Commerce Fields
    phone: { type: String },
    address: { type: String },
    detailAddress: { type: String },
    zipCode: { type: String },
    mustChangePassword: { type: Boolean, default: false },
    settlement_bank: {
        bankName: { type: String, trim: true },
        accountNumber: { type: String, trim: true },
        accountHolder: { type: String, trim: true },
        taxType: { type: String, enum: ['individual_33', 'business_vat'], default: 'individual_33' },
        businessNumber: { type: String, trim: true },
    },
    isDeleted: { type: Boolean, default: false },
    deletedAt: { type: Date },
    emailVerified: { type: Date, default: null },
    terms_agreed_at: { type: Date },
    privacy_agreed_at: { type: Date },
}, { timestamps: true });

UserSchema.index({ role: 1, status: 1, createdAt: -1 });
UserSchema.index({ isSpotlight: 1 });
UserSchema.index({ status: 1 });
UserSchema.index({ avatar_url: 1 }, { sparse: true });
UserSchema.index({ signature_url: 1 }, { sparse: true });

export default mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
