import mongoose, { Schema, Document } from 'mongoose';

export interface IInquiry extends Document {
    name: string;
    email: string;
    phone: string;
    organization?: string;
    type: 'purchase' | 'rental' | 'general';
    artwork_id?: mongoose.Types.ObjectId;
    artist_id?: mongoose.Types.ObjectId;
    user_id?: mongoose.Types.ObjectId;
    message?: string;
    status: 'pending' | 'contacted' | 'completed';
    admin_reply?: string;
    replied_at?: Date;
    replied_by?: string;
    internal_note?: string;
    createdAt: Date;
    updatedAt: Date;
}

const InquirySchema: Schema = new Schema({
    name: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true },
    phone: { type: String, required: true, trim: true },
    organization: { type: String },
    type: { type: String, enum: ['purchase', 'rental', 'general'], required: true },
    artwork_id: { type: Schema.Types.ObjectId, ref: 'Artwork' },
    artist_id: { type: Schema.Types.ObjectId, ref: 'User' },
    user_id: { type: Schema.Types.ObjectId, ref: 'User' },
    message: { type: String },
    status: { type: String, enum: ['pending', 'contacted', 'completed'], default: 'pending' },
    admin_reply: { type: String },
    replied_at: { type: Date },
    replied_by: { type: String },
    internal_note: { type: String },
}, { timestamps: true });

InquirySchema.index({ status: 1, createdAt: -1 });
InquirySchema.index({ artwork_id: 1 });
InquirySchema.index({ artist_id: 1, createdAt: -1 });
InquirySchema.index({ email: 1, createdAt: -1 });
InquirySchema.index({ user_id: 1, createdAt: -1 });

export default mongoose.models.Inquiry || mongoose.model<IInquiry>('Inquiry', InquirySchema);
