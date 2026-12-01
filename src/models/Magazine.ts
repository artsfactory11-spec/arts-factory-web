import mongoose, { Document, Schema } from 'mongoose';

export interface IMagazine extends Document {
    title: string;
    content: string;
    thumbnail_url: string;
    thumbnail_storage_path?: string;
    category: 'Notice' | 'Interview' | 'Story' | 'Exhibition';
    author: string;
    is_published: boolean;
    isFeatured: boolean;
    view_count: number;
    createdAt: Date;
    updatedAt: Date;
}

const MagazineSchema: Schema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, '제목을 입력해주세요.'],
        trim: true,
    },
    content: {
        type: String,
        required: [true, '내용을 입력해주세요.'],
    },
    thumbnail_url: {
        type: String,
        required: [true, '썸네일 이미지를 등록해주세요.'],
    },
    thumbnail_storage_path: {
        type: String,
    },
    category: {
        type: String,
        enum: ['Notice', 'Interview', 'Story', 'Exhibition'],
        default: 'Story',
    },
    author: {
        type: String,
        default: 'Arts Factory Admin',
    },
    is_published: {
        type: Boolean,
        default: true,
    },
    isFeatured: {
        type: Boolean,
        default: false,
    },
    view_count: {
        type: Number,
        default: 0,
        min: 0,
    }
}, {
    timestamps: true,
});

MagazineSchema.index({ is_published: 1, createdAt: -1 });
MagazineSchema.index({ isFeatured: 1 });

export default mongoose.models.Magazine || mongoose.model('Magazine', MagazineSchema);
