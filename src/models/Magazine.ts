import mongoose, { Document, Schema } from 'mongoose';

export interface IMagazinePage {
    url: string;
    storagePath?: string;
    caption?: string;
}

export interface IMagazine extends Document {
    title: string;
    content: string;
    summary?: string;
    layoutType?: 'article' | 'image_magazine';
    defaultViewMode?: 'vertical' | 'slide';
    pages?: IMagazinePage[];
    thumbnail_url: string;
    thumbnail_storage_path?: string;
    category: 'Notice' | 'Interview' | 'Story' | 'Exhibition';
    author: string;
    is_published: boolean;
    isFeatured: boolean;
    view_count: number;
    like_count?: number;
    liked_keys?: string[];
    comment_count?: number;
    createdAt: Date;
    updatedAt: Date;
}

const MagazinePageSchema = new mongoose.Schema(
    {
        url: {
            type: String,
            required: true,
        },
        storagePath: {
            type: String,
            default: '',
        },
        caption: {
            type: String,
            default: '',
        },
    },
    { _id: false }
);

const MagazineSchema: Schema = new mongoose.Schema({
    title: {
        type: String,
        required: [true, '제목을 입력해주세요.'],
        trim: true,
    },
    content: {
        type: String,
        required: false,
        default: '',
    },
    summary: {
        type: String,
        default: '',
        trim: true,
    },
    layoutType: {
        type: String,
        enum: ['article', 'image_magazine'],
        default: 'article',
    },
    defaultViewMode: {
        type: String,
        enum: ['vertical', 'slide'],
        default: 'vertical',
    },
    pages: {
        type: [MagazinePageSchema],
        default: [],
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
    },
    like_count: {
        type: Number,
        default: 0,
        min: 0,
    },
    liked_keys: {
        type: [String],
        default: [],
    },
    comment_count: {
        type: Number,
        default: 0,
        min: 0,
    },
}, {
    timestamps: true,
});

MagazineSchema.index({ is_published: 1, createdAt: -1 });
MagazineSchema.index({ isFeatured: 1 });

export default mongoose.models.Magazine || mongoose.model('Magazine', MagazineSchema);
