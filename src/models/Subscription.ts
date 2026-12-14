import mongoose, { Schema, Document } from 'mongoose';

export interface ISubscription extends Document {
    user_id?: mongoose.Types.ObjectId;
    guest_name?: string;
    guest_phone?: string;
    guest_email?: string;
    artwork_id: mongoose.Types.ObjectId;
    order_id: mongoose.Types.ObjectId;
    status: 'pending_approve' | 'active' | 'overdue' | 'ended' | 'cancelled';
    billing_cycle: 'monthly' | 'yearly';
    start_date?: Date;
    end_date?: Date;
    next_payment_due?: Date;
    monthly_fee: number;
    return_requested_at?: Date;
    returned_at?: Date;
    cancellation_reason?: string;
    penalty_amount?: number;
    settlement_status?: 'pending' | 'settled';
    deposit_history: {
        date: Date;
        amount: number;
        confirmed_by: string;
        note?: string;
    }[];
    createdAt: Date;
    updatedAt: Date;
}

const SubscriptionSchema: Schema = new Schema({
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: false },
    guest_name: { type: String, trim: true },
    guest_phone: { type: String, trim: true },
    guest_email: { type: String, trim: true, lowercase: true },
    artwork_id: { type: Schema.Types.ObjectId, ref: 'Artwork', required: true },
    order_id: { type: Schema.Types.ObjectId, ref: 'Order', required: true },
    status: {
        type: String,
        enum: ['pending_approve', 'active', 'overdue', 'ended', 'cancelled'],
        default: 'pending_approve'
    },
    billing_cycle: { type: String, enum: ['monthly', 'yearly'], default: 'monthly' },
    start_date: { type: Date },
    end_date: { type: Date },
    next_payment_due: { type: Date },
    monthly_fee: { type: Number, required: true, min: 0 },
    return_requested_at: { type: Date },
    returned_at: { type: Date },
    cancellation_reason: { type: String },
    penalty_amount: { type: Number, min: 0, default: 0 },
    settlement_status: { type: String, enum: ['pending', 'settled'], default: 'pending' },
    deposit_history: [{
        date: { type: Date, default: Date.now },
        amount: { type: Number, required: true, min: 0 },
        confirmed_by: { type: String },
        note: { type: String }
    }]
}, { timestamps: true });

SubscriptionSchema.index({ user_id: 1, status: 1 });
SubscriptionSchema.index({ order_id: 1 });
SubscriptionSchema.index({ status: 1, next_payment_due: 1 });
// DB 레벨에서 동일 원화의 중복 활성·연체 렌탈 차단 (Partial Unique Index)
SubscriptionSchema.index(
    { artwork_id: 1 },
    { unique: true, partialFilterExpression: { status: { $in: ['active', 'overdue'] } } }
);

export default mongoose.models.Subscription || mongoose.model<ISubscription>('Subscription', SubscriptionSchema);
