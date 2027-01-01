import mongoose, { Schema, Document } from 'mongoose';

export type PartnerType = 'artist' | 'logistics';

export interface ILogisticsProfile {
    companyName?: string;
    vehicleType?: string;
    vehicleNumber?: string;
    serviceRegions?: string[];
    hasLiftGate?: boolean;
    hasCargoInsurance?: boolean;
    bio?: string;
}

export interface IOAuthAccount {
    provider: 'google' | 'kakao' | 'naver';
    providerAccountId: string;
    email?: string;
    connectedAt: Date;
}

export interface IUser extends Document {
    email: string;
    password?: string;
    role: 'admin' | 'partner' | 'user';
    partnerType?: PartnerType | null;
    logistics_profile?: ILogisticsProfile;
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
    oauthAccounts?: IOAuthAccount[];
    terms_agreed_at?: Date;
    privacy_agreed_at?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const UserSchema: Schema = new Schema({
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, select: false },
    role: { type: String, enum: ['admin', 'partner', 'user'], default: 'user' },
    partnerType: { type: String, enum: ['artist', 'logistics', null], default: null },
    logistics_profile: {
        companyName: { type: String, trim: true },
        vehicleType: { type: String, trim: true },
        vehicleNumber: { type: String, trim: true },
        serviceRegions: [{ type: String, trim: true }],
        hasLiftGate: { type: Boolean, default: false },
        hasCargoInsurance: { type: Boolean, default: false },
        bio: { type: String, trim: true },
    },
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
    oauthAccounts: {
        type: [
            {
                provider: {
                    type: String,
                    enum: ['google', 'kakao', 'naver'],
                    required: true,
                },
                providerAccountId: { type: String, required: true },
                email: { type: String, lowercase: true, trim: true },
                connectedAt: { type: Date, default: Date.now },
            },
        ],
        default: [],
    },
    terms_agreed_at: { type: Date },
    privacy_agreed_at: { type: Date },
}, { timestamps: true });

UserSchema.index({ role: 1, status: 1, createdAt: -1 });
UserSchema.index({ isSpotlight: 1 });
UserSchema.index({ status: 1 });
UserSchema.index({ avatar_url: 1 }, { sparse: true });
UserSchema.index({ signature_url: 1 }, { sparse: true });
UserSchema.index(
    { 'oauthAccounts.provider': 1, 'oauthAccounts.providerAccountId': 1 },
    { sparse: true }
);

export default mongoose.models.User || mongoose.model<IUser>('User', UserSchema);
