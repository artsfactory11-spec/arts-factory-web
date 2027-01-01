import mongoose, { Schema, Document } from 'mongoose';

export type EmailVerificationPurpose = 'signup' | 'reset_password';

export interface IEmailVerification extends Document {
    email: string;
    purpose: EmailVerificationPurpose;
    codeHash: string;
    attempts: number;
    verifiedAt?: Date | null;
    expiresAt: Date;
    createdAt: Date;
    updatedAt: Date;
}

const EmailVerificationSchema: Schema = new Schema(
    {
        email: {
            type: String,
            required: true,
            lowercase: true,
            trim: true,
        },
        purpose: {
            type: String,
            enum: ['signup', 'reset_password'],
            required: true,
        },
        codeHash: {
            type: String,
            required: true,
        },
        attempts: {
            type: Number,
            default: 0,
            min: 0,
        },
        verifiedAt: {
            type: Date,
            default: null,
        },
        expiresAt: {
            type: Date,
            required: true,
        },
    },
    { timestamps: true }
);

// 동일 이메일·목적 조합당 1건만 유지
EmailVerificationSchema.index({ email: 1, purpose: 1 }, { unique: true });
// 만료 시간 도달 시 MongoDB TTL 자동 삭제 (M0 용량 부담 0)
EmailVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export default mongoose.models.EmailVerification ||
    mongoose.model<IEmailVerification>('EmailVerification', EmailVerificationSchema);
