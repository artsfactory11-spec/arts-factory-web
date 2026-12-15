import mongoose, { Schema, Document } from 'mongoose';

export interface IOrder extends Document {
    order_number?: string;
    user_id?: mongoose.Types.ObjectId;
    is_guest?: boolean;
    guest_email?: string;
    items: {
        artwork_id: mongoose.Types.ObjectId;
        price: number;
        type: 'purchase' | 'rental';
        rental_months?: number;
        artwork_snapshot?: {
            title?: string;
            artist_name?: string;
            image_url?: string;
        };
    }[];
    total_amount: number;
    payment_method: 'bank_transfer';
    depositor_name: string;
    status: 'pending_deposit' | 'paid' | 'shipping' | 'completed' | 'cancelled';
    paid_at?: Date;
    confirmed_by?: mongoose.Types.ObjectId;
    tracking_carrier?: string;
    tracking_number?: string;
    shipped_at?: Date;
    delivered_at?: Date;
    cancellation_reason?: string;
    shipping_address: {
        recipient: string;
        phone: string;
        address: string;
        detailAddress?: string;
        zipCode: string;
    };
    bank_info: {
        bankName: string;
        accountNumber: string;
        accountHolder: string;
    };
    terms_agreed_at?: Date;
    privacy_agreed_at?: Date;
    createdAt: Date;
    updatedAt: Date;
}

const OrderSchema: Schema = new Schema({
    order_number: { type: String, unique: true, sparse: true },
    user_id: { type: Schema.Types.ObjectId, ref: 'User', required: false },
    is_guest: { type: Boolean, default: false },
    guest_email: { type: String, trim: true, lowercase: true },
    items: [{
        artwork_id: { type: Schema.Types.ObjectId, ref: 'Artwork', required: true },
        price: { type: Number, required: true, min: 0 },
        type: { type: String, enum: ['purchase', 'rental'], required: true },
        rental_months: { type: Number, min: 1 },
        artwork_snapshot: {
            title: { type: String },
            artist_name: { type: String },
            image_url: { type: String },
        },
    }],
    total_amount: { type: Number, required: true, min: 0 },
    payment_method: { type: String, enum: ['bank_transfer'], default: 'bank_transfer' },
    depositor_name: { type: String, required: true, trim: true },
    status: {
        type: String,
        enum: ['pending_deposit', 'paid', 'shipping', 'completed', 'cancelled'],
        default: 'pending_deposit'
    },
    paid_at: { type: Date },
    confirmed_by: { type: Schema.Types.ObjectId, ref: 'User' },
    tracking_carrier: { type: String },
    tracking_number: { type: String },
    shipped_at: { type: Date },
    delivered_at: { type: Date },
    cancellation_reason: { type: String },
    shipping_address: {
        recipient: { type: String, required: true },
        phone: { type: String, required: true },
        address: { type: String, required: true },
        detailAddress: { type: String },
        zipCode: { type: String, required: true }
    },
    bank_info: {
        bankName: { type: String, required: true },
        accountNumber: { type: String, required: true },
        accountHolder: { type: String, required: true }
    },
    terms_agreed_at: { type: Date },
    privacy_agreed_at: { type: Date },
}, { timestamps: true });

OrderSchema.index({ user_id: 1, createdAt: -1 });
OrderSchema.index({ status: 1, createdAt: -1 });
OrderSchema.index({ 'items.artwork_id': 1 });

export default mongoose.models.Order || mongoose.model<IOrder>('Order', OrderSchema);
