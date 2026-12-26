import mongoose, { Document, Schema } from 'mongoose';

export type MagazineCommentAuthorRole = 'admin' | 'partner' | 'user' | 'guest';

export interface IMagazineComment extends Document {
    magazine_id: mongoose.Types.ObjectId;
    user_id?: mongoose.Types.ObjectId;
    author_name: string;
    author_role: MagazineCommentAuthorRole;
    guest_password_hash?: string;
    content: string;
    createdAt: Date;
    updatedAt: Date;
}

const MagazineCommentSchema: Schema = new mongoose.Schema(
    {
        magazine_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'Magazine',
            required: true,
            index: true,
        },
        user_id: {
            type: mongoose.Schema.Types.ObjectId,
            ref: 'User',
            required: false,
        },
        author_name: {
            type: String,
            required: [true, '작성자 이름을 입력해주세요.'],
            trim: true,
            maxlength: 40,
        },
        author_role: {
            type: String,
            enum: ['admin', 'partner', 'user', 'guest'],
            default: 'guest',
        },
        guest_password_hash: {
            type: String,
            select: false,
        },
        content: {
            type: String,
            required: [true, '댓글 내용을 입력해주세요.'],
            trim: true,
            maxlength: 1000,
        },
    },
    {
        timestamps: true,
    }
);

MagazineCommentSchema.index({ magazine_id: 1, createdAt: -1 });

export default mongoose.models.MagazineComment ||
    mongoose.model<IMagazineComment>('MagazineComment', MagazineCommentSchema);
