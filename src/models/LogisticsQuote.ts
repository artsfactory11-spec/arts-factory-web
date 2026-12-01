import mongoose, { Schema, Document } from 'mongoose';

export type LogisticsQuoteStatus =
    | 'pending'
    | 'reviewing'
    | 'quoted'
    | 'confirmed'
    | 'in_transit'
    | 'completed'
    | 'cancelled';

export interface ILogisticsArtworkItem {
    id?: string;
    title: string;
    type: 'painting' | 'glass_frame' | 'sculpture' | 'installation';
    sizeTier: '10' | '30' | '50' | '100' | '120';
    width?: number;
    height?: number;
    depth?: number;
    weight?: number;
    details?: string;
    quantity: number;
    declaredValue: number;
}

export interface ILogisticsQuoteBreakdown {
    recommendedTruck: string;
    handlersCount: number;
    baseVehicleCost: number;
    laborCost: number;
    packagingCost: number;
    installCost: number;
    ladderCost: number;
    insuranceCost: number;
    extraAdjustment?: number;
    adjustmentNote?: string;
    subtotal: number;
    vat: number;
    totalWithVat: number;
    updatedBy?: string;
    updatedAt?: Date;
}

export interface ILogisticsDispatch {
    confirmed_date?: string;
    return_date?: string;
    origin_detail_address?: string;
    dest_detail_address?: string;
    vehicle_info?: string;
    handler_team?: string;
    dispatch_memo?: string;
    packing_materials?: Record<string, number>;
}

export interface ILogisticsSitePhoto {
    url: string;
    category: 'site_survey' | 'artwork' | 'before_load' | 'after_install';
    caption?: string;
    uploadedBy?: string;
    uploadedAt: Date;
}

export interface ILogisticsContract {
    signed_at?: Date;
    signer_name?: string;
    signature_data_url?: string;
    agreed_terms?: boolean;
}

export interface ILogisticsStatusHistory {
    status: LogisticsQuoteStatus;
    actor: string;
    note?: string;
    createdAt: Date;
}

export interface ILogisticsQuote extends Document {
    quote_number: string;
    sign_token?: string;
    user_id?: mongoose.Types.ObjectId;
    organization: string;
    name: string;
    phone: string;
    email: string;
    desired_schedule_date?: string;
    desired_return_date?: string;
    memo?: string;
    trip_type: 'one_way' | 'round_trip' | 'consolidation';
    origin_region: 'capital' | 'chungcheong' | 'jeolla' | 'gyeongsang' | 'gangwon_jeju';
    dest_region: 'capital' | 'chungcheong' | 'jeolla' | 'gyeongsang' | 'gangwon_jeju';
    origin_elevator: 'cargo' | 'passenger' | 'stairs';
    dest_elevator: 'cargo' | 'passenger' | 'stairs';
    ladder_truck: boolean;
    packaging: 'standard' | 'museum' | 'crate';
    installation: 'none' | 'basic' | 'laser';
    insurance_enabled: boolean;
    requires_site_survey: boolean;
    total_pieces: number;
    total_value_krw: number;
    artworks: ILogisticsArtworkItem[];
    estimated_quote: ILogisticsQuoteBreakdown;
    final_quote?: ILogisticsQuoteBreakdown;
    dispatch?: ILogisticsDispatch;
    site_photos?: ILogisticsSitePhoto[];
    contract?: ILogisticsContract;
    status: LogisticsQuoteStatus;
    admin_reply?: string;
    replied_at?: Date;
    replied_by?: string;
    internal_note?: string;
    status_history: ILogisticsStatusHistory[];
    createdAt: Date;
    updatedAt: Date;
}

const ArtworkItemSchema = new Schema(
    {
        id: { type: String },
        title: { type: String, required: true, trim: true },
        type: {
            type: String,
            enum: ['painting', 'glass_frame', 'sculpture', 'installation'],
            required: true,
        },
        sizeTier: {
            type: String,
            enum: ['10', '30', '50', '100', '120'],
            default: '30',
        },
        width: { type: Number, min: 0 },
        height: { type: Number, min: 0 },
        depth: { type: Number, min: 0 },
        weight: { type: Number, min: 0 },
        details: { type: String, trim: true },
        quantity: { type: Number, required: true, min: 1, default: 1 },
        declaredValue: { type: Number, required: true, min: 0, default: 0 },
    },
    { _id: false }
);

const QuoteBreakdownSchema = new Schema(
    {
        recommendedTruck: { type: String, required: true },
        handlersCount: { type: Number, required: true, min: 1 },
        baseVehicleCost: { type: Number, required: true, min: 0 },
        laborCost: { type: Number, required: true, min: 0 },
        packagingCost: { type: Number, required: true, min: 0 },
        installCost: { type: Number, required: true, min: 0 },
        ladderCost: { type: Number, required: true, min: 0 },
        insuranceCost: { type: Number, required: true, min: 0 },
        extraAdjustment: { type: Number, default: 0 },
        adjustmentNote: { type: String, trim: true },
        subtotal: { type: Number, required: true, min: 0 },
        vat: { type: Number, required: true, min: 0 },
        totalWithVat: { type: Number, required: true, min: 0 },
        updatedBy: { type: String },
        updatedAt: { type: Date },
    },
    { _id: false }
);

const LogisticsQuoteSchema = new Schema<ILogisticsQuote>(
    {
        quote_number: { type: String, required: true, unique: true, trim: true },
        sign_token: { type: String, unique: true, sparse: true, trim: true },
        user_id: { type: Schema.Types.ObjectId, ref: 'User' },
        organization: { type: String, required: true, trim: true },
        name: { type: String, required: true, trim: true },
        phone: { type: String, required: true, trim: true },
        email: { type: String, required: true, trim: true, lowercase: true },
        desired_schedule_date: { type: String, trim: true },
        desired_return_date: { type: String, trim: true },
        memo: { type: String, trim: true },
        trip_type: {
            type: String,
            enum: ['one_way', 'round_trip', 'consolidation'],
            required: true,
        },
        origin_region: {
            type: String,
            enum: ['capital', 'chungcheong', 'jeolla', 'gyeongsang', 'gangwon_jeju'],
            required: true,
        },
        dest_region: {
            type: String,
            enum: ['capital', 'chungcheong', 'jeolla', 'gyeongsang', 'gangwon_jeju'],
            required: true,
        },
        origin_elevator: {
            type: String,
            enum: ['cargo', 'passenger', 'stairs'],
            required: true,
        },
        dest_elevator: {
            type: String,
            enum: ['cargo', 'passenger', 'stairs'],
            required: true,
        },
        ladder_truck: { type: Boolean, default: false },
        packaging: {
            type: String,
            enum: ['standard', 'museum', 'crate'],
            required: true,
        },
        installation: {
            type: String,
            enum: ['none', 'basic', 'laser'],
            required: true,
        },
        insurance_enabled: { type: Boolean, default: true },
        requires_site_survey: { type: Boolean, default: false },
        total_pieces: { type: Number, required: true, min: 1 },
        total_value_krw: { type: Number, required: true, min: 0 },
        artworks: { type: [ArtworkItemSchema], required: true },
        estimated_quote: { type: QuoteBreakdownSchema, required: true },
        final_quote: { type: QuoteBreakdownSchema },
        dispatch: {
            confirmed_date: { type: String, trim: true },
            return_date: { type: String, trim: true },
            origin_detail_address: { type: String, trim: true },
            dest_detail_address: { type: String, trim: true },
            vehicle_info: { type: String, trim: true },
            handler_team: { type: String, trim: true },
            dispatch_memo: { type: String, trim: true },
            packing_materials: { type: Schema.Types.Mixed, default: {} },
        },
        site_photos: {
            type: [
                {
                    url: { type: String, required: true, trim: true },
                    category: {
                        type: String,
                        enum: ['site_survey', 'artwork', 'before_load', 'after_install'],
                        default: 'site_survey',
                    },
                    caption: { type: String, trim: true },
                    uploadedBy: { type: String, trim: true },
                    uploadedAt: { type: Date, default: Date.now },
                },
            ],
            default: [],
        },
        contract: {
            signed_at: { type: Date },
            signer_name: { type: String, trim: true },
            signature_data_url: { type: String },
            agreed_terms: { type: Boolean, default: false },
        },
        status: {
            type: String,
            enum: ['pending', 'reviewing', 'quoted', 'confirmed', 'in_transit', 'completed', 'cancelled'],
            default: 'pending',
        },
        admin_reply: { type: String },
        replied_at: { type: Date },
        replied_by: { type: String },
        internal_note: { type: String },
        status_history: {
            type: [
                {
                    status: {
                        type: String,
                        enum: ['pending', 'reviewing', 'quoted', 'confirmed', 'in_transit', 'completed', 'cancelled'],
                        required: true,
                    },
                    actor: { type: String, required: true },
                    note: { type: String },
                    createdAt: { type: Date, default: Date.now },
                },
            ],
            default: [],
        },
    },
    { timestamps: true }
);

LogisticsQuoteSchema.index({ status: 1, createdAt: -1 });
LogisticsQuoteSchema.index({ 'dispatch.confirmed_date': 1 });
LogisticsQuoteSchema.index({ 'dispatch.return_date': 1 });
LogisticsQuoteSchema.index({ user_id: 1, createdAt: -1 });
LogisticsQuoteSchema.index({ requires_site_survey: 1, createdAt: -1 });

export default mongoose.models.LogisticsQuote ||
    mongoose.model<ILogisticsQuote>('LogisticsQuote', LogisticsQuoteSchema);
