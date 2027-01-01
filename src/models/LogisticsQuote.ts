import mongoose, { Schema, Document } from 'mongoose';
import type {
    CustomerSegment,
    FrameMaterial,
    LogisticsB2GDocs,
    LogisticsCostSettlement,
    LogisticsCustomLineItem,
    LogisticsIntakeType,
    LogisticsSiteSurvey,
    ServicePackage,
} from '@/lib/logistics-pricing';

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
    frameMaterial?: FrameMaterial;
    sizeTier: '10' | '30' | '50' | '100' | '120';
    width?: number;
    height?: number;
    depth?: number;
    weight?: number;
    details?: string;
    photos?: string[];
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
    customItems?: LogisticsCustomLineItem[];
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
    is_partner_vehicle?: boolean;
    assigned_partner_id?: mongoose.Types.ObjectId;
    partner_company?: string;
    partner_driver_phone?: string;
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
    signature_storage_url?: string;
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
    intake_type: LogisticsIntakeType;
    customer_segment: CustomerSegment;
    service_package: ServicePackage;
    needs_condition_report: boolean;
    is_rental_cost_only: boolean;
    user_id?: mongoose.Types.ObjectId;
    organization: string;
    name: string;
    phone: string;
    email?: string;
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
    b2g_docs?: LogisticsB2GDocs;
    site_survey?: LogisticsSiteSurvey;
    cost_settlement?: LogisticsCostSettlement;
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
        frameMaterial: {
            type: String,
            enum: ['none', 'frame_only', 'acrylic', 'glass'],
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
        photos: { type: [String], default: [] },
        quantity: { type: Number, required: true, min: 1, default: 1 },
        declaredValue: { type: Number, required: true, min: 0, default: 0 },
    },
    { _id: false }
);

const CustomLineItemSchema = new Schema(
    {
        id: { type: String, required: true },
        label: { type: String, required: true, trim: true },
        quantity: { type: Number, required: true, min: 1, default: 1 },
        unitPrice: { type: Number, required: true, default: 0 },
        amount: { type: Number, required: true, default: 0 },
        note: { type: String, trim: true },
    },
    { _id: false }
);

const QuoteBreakdownSchema = new Schema(
    {
        recommendedTruck: { type: String, required: true, default: '1톤 미술품 전용 탑차' },
        handlersCount: { type: Number, required: true, min: 1, default: 2 },
        baseVehicleCost: { type: Number, required: true, min: 0, default: 0 },
        laborCost: { type: Number, required: true, min: 0, default: 0 },
        packagingCost: { type: Number, required: true, min: 0, default: 0 },
        installCost: { type: Number, required: true, min: 0, default: 0 },
        ladderCost: { type: Number, required: true, min: 0, default: 0 },
        insuranceCost: { type: Number, required: true, min: 0, default: 0 },
        customItems: { type: [CustomLineItemSchema], default: [] },
        extraAdjustment: { type: Number, default: 0 },
        adjustmentNote: { type: String, trim: true },
        subtotal: { type: Number, required: true, min: 0, default: 0 },
        vat: { type: Number, required: true, min: 0, default: 0 },
        totalWithVat: { type: Number, required: true, min: 0, default: 0 },
        updatedBy: { type: String },
        updatedAt: { type: Date },
    },
    { _id: false }
);

const LogisticsQuoteSchema = new Schema<ILogisticsQuote>(
    {
        quote_number: { type: String, required: true, unique: true, trim: true },
        sign_token: { type: String, unique: true, sparse: true, trim: true },
        intake_type: {
            type: String,
            enum: ['quick_consult', 'calculator', 'field_survey'],
            default: 'calculator',
        },
        customer_segment: {
            type: String,
            enum: ['association', 'public_b2g', 'gallery_fair', 'rental_internal'],
            default: 'association',
        },
        service_package: {
            type: String,
            enum: ['basic_transport', 'transport_dp', 'regional_shuttle', 'crate_storage'],
            default: 'basic_transport',
        },
        needs_condition_report: { type: Boolean, default: false },
        is_rental_cost_only: { type: Boolean, default: false },
        user_id: { type: Schema.Types.ObjectId, ref: 'User' },
        organization: { type: String, required: true, trim: true },
        name: { type: String, required: true, trim: true },
        phone: { type: String, required: true, trim: true },
        email: { type: String, trim: true, lowercase: true, default: '' },
        desired_schedule_date: { type: String, trim: true },
        desired_return_date: { type: String, trim: true },
        memo: { type: String, trim: true },
        trip_type: {
            type: String,
            enum: ['one_way', 'round_trip', 'consolidation'],
            default: 'one_way',
        },
        origin_region: {
            type: String,
            enum: ['capital', 'chungcheong', 'jeolla', 'gyeongsang', 'gangwon_jeju'],
            default: 'jeolla',
        },
        dest_region: {
            type: String,
            enum: ['capital', 'chungcheong', 'jeolla', 'gyeongsang', 'gangwon_jeju'],
            default: 'capital',
        },
        origin_elevator: {
            type: String,
            enum: ['cargo', 'passenger', 'stairs'],
            default: 'cargo',
        },
        dest_elevator: {
            type: String,
            enum: ['cargo', 'passenger', 'stairs'],
            default: 'cargo',
        },
        ladder_truck: { type: Boolean, default: false },
        packaging: {
            type: String,
            enum: ['standard', 'museum', 'crate'],
            default: 'standard',
        },
        installation: {
            type: String,
            enum: ['none', 'basic', 'laser'],
            default: 'none',
        },
        insurance_enabled: { type: Boolean, default: true },
        requires_site_survey: { type: Boolean, default: false },
        total_pieces: { type: Number, default: 0, min: 0 },
        total_value_krw: { type: Number, default: 0, min: 0 },
        artworks: { type: [ArtworkItemSchema], default: [] },
        estimated_quote: { type: QuoteBreakdownSchema, required: true },
        final_quote: { type: QuoteBreakdownSchema },
        dispatch: {
            confirmed_date: { type: String, trim: true },
            return_date: { type: String, trim: true },
            origin_detail_address: { type: String, trim: true },
            dest_detail_address: { type: String, trim: true },
            vehicle_info: { type: String, trim: true },
            handler_team: { type: String, trim: true },
            is_partner_vehicle: { type: Boolean, default: false },
            assigned_partner_id: { type: Schema.Types.ObjectId, ref: 'User' },
            partner_company: { type: String, trim: true },
            partner_driver_phone: { type: String, trim: true },
            dispatch_memo: { type: String, trim: true },
            packing_materials: { type: Schema.Types.Mixed, default: {} },
        },
        b2g_docs: {
            comparison_quote: { type: Boolean, default: false },
            business_license: { type: Boolean, default: false },
            bank_copy: { type: Boolean, default: false },
            insurance_cert: { type: Boolean, default: false },
            pre_registration: { type: Boolean, default: false },
        },
        site_survey: {
            surveyed_at: { type: String, trim: true },
            surveyed_by: { type: String, trim: true },
            origin_floor: { type: String, trim: true },
            origin_ev_width_cm: { type: Number, min: 0 },
            origin_ev_depth_cm: { type: Number, min: 0 },
            origin_ev_height_cm: { type: Number, min: 0 },
            origin_ev_load_kg: { type: Number, min: 0 },
            origin_door_width_cm: { type: Number, min: 0 },
            origin_dock_height_m: { type: Number, min: 0 },
            origin_stair_note: { type: String, trim: true },
            dest_floor: { type: String, trim: true },
            dest_ev_width_cm: { type: Number, min: 0 },
            dest_ev_depth_cm: { type: Number, min: 0 },
            dest_ev_height_cm: { type: Number, min: 0 },
            dest_ev_load_kg: { type: Number, min: 0 },
            dest_door_width_cm: { type: Number, min: 0 },
            dest_dock_height_m: { type: Number, min: 0 },
            dest_wall_type: {
                type: String,
                enum: ['gypsum', 'plywood', 'concrete', 'partition', 'other'],
            },
            dest_stair_note: { type: String, trim: true },
            ladder_accessible: { type: Boolean, default: false },
            night_or_weekend: { type: Boolean, default: false },
            overnight_trip: { type: Boolean, default: false },
            partner_vehicle_needed: { type: Boolean, default: false },
            survey_memo: { type: String, trim: true },
        },
        cost_settlement: {
            labor_cost: { type: Number, default: 0, min: 0 },
            fuel_toll_cost: { type: Number, default: 0, min: 0 },
            lodging_meal_cost: { type: Number, default: 0, min: 0 },
            material_cost: { type: Number, default: 0, min: 0 },
            partner_vehicle_cost: { type: Number, default: 0, min: 0 },
            misc_cost: { type: Number, default: 0, min: 0 },
            total_direct_cost: { type: Number, default: 0, min: 0 },
            net_profit_to_corp: { type: Number, default: 0 },
            settled: { type: Boolean, default: false },
            settled_at: { type: Date },
            settlement_note: { type: String, trim: true },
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
            signature_storage_url: { type: String, trim: true },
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
LogisticsQuoteSchema.index({ createdAt: -1 });
LogisticsQuoteSchema.index({ 'dispatch.confirmed_date': 1 });
LogisticsQuoteSchema.index({ 'dispatch.return_date': 1 });
LogisticsQuoteSchema.index({ 'dispatch.assigned_partner_id': 1 }, { sparse: true });
LogisticsQuoteSchema.index({ user_id: 1, createdAt: -1 });
LogisticsQuoteSchema.index({ requires_site_survey: 1, createdAt: -1 });
LogisticsQuoteSchema.index({ 'site_photos.url': 1 }, { sparse: true });
LogisticsQuoteSchema.index({ 'contract.signature_storage_url': 1 }, { sparse: true });

export default mongoose.models.LogisticsQuote ||
    mongoose.model<ILogisticsQuote>('LogisticsQuote', LogisticsQuoteSchema);
