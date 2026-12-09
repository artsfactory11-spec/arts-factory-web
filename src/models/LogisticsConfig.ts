import mongoose, { Schema, Document } from 'mongoose';
import {
    DEFAULT_LOGISTICS_CONFIG,
    DEFAULT_LOGISTICS_CONSULT_PHONE,
    LogisticsPricingConfig,
    PartnerVehicleItem,
} from '@/lib/logistics-pricing';

export interface ILogisticsConfig extends LogisticsPricingConfig, Document {
    singletonKey: string;
    consultPhone?: string;
    partnerVehicles?: PartnerVehicleItem[];
    updatedBy?: string;
    createdAt: Date;
    updatedAt: Date;
}

const PartnerVehicleSchema = new Schema(
    {
        id: { type: String, required: true },
        region: {
            type: String,
            enum: ['capital', 'chungcheong', 'jeolla', 'gyeongsang', 'gangwon_jeju'],
            required: true,
        },
        companyName: { type: String, required: true, trim: true },
        driverName: { type: String, required: true, trim: true },
        phone: { type: String, required: true, trim: true },
        vehicleSpec: { type: String, required: true, trim: true },
        isAirRide: { type: Boolean, default: true },
        baseRateNote: { type: String, trim: true },
        memo: { type: String, trim: true },
    },
    { _id: false }
);

const LogisticsConfigSchema = new Schema<ILogisticsConfig>(
    {
        singletonKey: { type: String, default: 'default', unique: true },
        local1Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.local1Ton, min: 0 },
        local2_5Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.local2_5Ton, min: 0 },
        localGangwonJeju1Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.localGangwonJeju1Ton, min: 0 },
        localGangwonJeju2_5Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.localGangwonJeju2_5Ton, min: 0 },
        interNear1Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.interNear1Ton, min: 0 },
        interNear2_5Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.interNear2_5Ton, min: 0 },
        interFar1Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.interFar1Ton, min: 0 },
        interFar2_5Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.interFar2_5Ton, min: 0 },
        interIsland1Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.interIsland1Ton, min: 0 },
        interIsland2_5Ton: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.interIsland2_5Ton, min: 0 },
        roundTripDiscountRate: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.roundTripDiscountRate, min: 0, max: 0.5 },
        consolidationDiscountRate: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.consolidationDiscountRate, min: 0, max: 0.7 },
        laborOneWayPerPerson: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.laborOneWayPerPerson, min: 0 },
        laborRoundTripPerPerson: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.laborRoundTripPerPerson, min: 0 },
        stairSurchargePerPerson: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.stairSurchargePerPerson, min: 0 },
        packagingMuseumPerPiece: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.packagingMuseumPerPiece, min: 0 },
        packagingCratePerPiece: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.packagingCratePerPiece, min: 0 },
        installBasicPerPiece: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.installBasicPerPiece, min: 0 },
        installLaserPerPiece: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.installLaserPerPiece, min: 0 },
        ladderTruckFee: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.ladderTruckFee, min: 0 },
        insuranceRate: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.insuranceRate, min: 0, max: 0.1 },
        insuranceMinFee: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.insuranceMinFee, min: 0 },
        insuranceMaxCoverage: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.insuranceMaxCoverage, min: 0 },
        glassFrameSurchargePerPiece: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.glassFrameSurchargePerPiece, min: 0 },
        acrylicFrameSurchargePerPiece: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.acrylicFrameSurchargePerPiece, min: 0 },
        dpMinHandlers: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.dpMinHandlers, min: 1, max: 10 },
        shuttlePricePerPerson: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.shuttlePricePerPerson, min: 0 },
        lodgingPerNight2Rooms: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.lodgingPerNight2Rooms, min: 0 },
        mealPerPersonPerDay: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.mealPerPersonPerDay, min: 0 },
        monthlyInsuranceFee: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.monthlyInsuranceFee, min: 0 },
        monthlyMaintenanceReserve: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.monthlyMaintenanceReserve, min: 0 },
        monthlyItMarketingFee: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.monthlyItMarketingFee, min: 0 },
        monthlyAdminReserve: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.monthlyAdminReserve, min: 0 },
        licenseCapitalTarget: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.licenseCapitalTarget, min: 0 },
        initialCapitalBalance: { type: Number, default: DEFAULT_LOGISTICS_CONFIG.initialCapitalBalance },
        consultPhone: { type: String, default: DEFAULT_LOGISTICS_CONSULT_PHONE, trim: true },
        partnerVehicles: { type: [PartnerVehicleSchema], default: [] },
        updatedBy: { type: String },
    },
    { timestamps: true }
);

export default mongoose.models.LogisticsConfig ||
    mongoose.model<ILogisticsConfig>('LogisticsConfig', LogisticsConfigSchema);
