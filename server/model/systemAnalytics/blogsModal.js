import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

const MAX_IMAGE_DATA_LENGTH = 600_000;
const MAX_COMMENTS_PER_BLOG = 1000;
const IMAGE_DATA_URI_PATTERN = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/i;
const BLOG_PUBLIC_ID_PATTERN = /^investrade\/blogs\/[a-f0-9-]{36}$/i;

const isSecureUrl = (value) => {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.username && !url.password;
    } catch {
        return false;
    }
};

const safeImageSource = (value) => {
    if (!value) return true;
    if (value.length > MAX_IMAGE_DATA_LENGTH) return false;
    if (IMAGE_DATA_URI_PATTERN.test(value)) return true;
    return isSecureUrl(value);
};

const isAllowedVideoSource = (value) => {
    try {
        const url = new URL(value);
        if (url.protocol !== "https:" || url.username || url.password) return false;
        if (
            ["youtube.com", "www.youtube.com", "youtube-nocookie.com", "www.youtube-nocookie.com"].includes(url.hostname)
            && /^\/embed\/[A-Za-z0-9_-]+$/.test(url.pathname)
        ) return true;
        if (url.hostname === "player.vimeo.com" && /^\/video\/\d+$/.test(url.pathname)) return true;
        return /\.(?:mp4|webm|mov|m4v|ogv|m3u8)$/i.test(url.pathname);
    } catch {
        return false;
    }
};

const isAllowedAudioSource = (value) => {
    if (!isSecureUrl(value)) return false;
    try {
        return /\.(?:mp3|m4a|wav|aac|flac|ogg|oga)$/i.test(new URL(value).pathname);
    } catch {
        return false;
    }
};

const isCloudinaryBlogMedia = (value, mediaType, mediaPublicId) => {
    if (!BLOG_PUBLIC_ID_PATTERN.test(mediaPublicId)) return false;
    try {
        const url = new URL(value);
        const escapedPublicId = mediaPublicId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const allowedExtensions = mediaType === "image" ? "jpe?g|png|webp|gif" : "mp4|webm|mov";
        const uploadedMediaPath = new RegExp(
            `^/[^/]+/${mediaType}/upload/(?:v\\d+/)?${escapedPublicId}\\.(?:${allowedExtensions})$`,
            "i"
        );
        return url.protocol === "https:"
            && url.hostname === "res.cloudinary.com"
            && !url.username
            && !url.password
            && uploadedMediaPath.test(url.pathname);
    } catch {
        return false;
    }
};

const authorSchema = new mongoose.Schema({
    userId: { type: String, trim: true, default: "", maxlength: 100, select: false },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
    role: { type: String, trim: true, default: "", maxlength: 160 },
    avatar: {
        type: String,
        trim: true,
        default: "",
        maxlength: MAX_IMAGE_DATA_LENGTH,
        validate: { validator: safeImageSource, message: "Author avatar must be a secure image URL or supported image data URI." }
    }
}, { _id: false, strict: "throw" });

const commentSchema = new mongoose.Schema({
    id: { type: String, trim: true, default: () => randomUUID(), maxlength: 100 },
    userId: { type: String, trim: true, default: "", maxlength: 100 },
    userName: { type: String, required: true, trim: true, maxlength: 120 },
    userAvatar: {
        type: String,
        trim: true,
        default: "",
        maxlength: MAX_IMAGE_DATA_LENGTH,
        validate: { validator: safeImageSource, message: "Comment avatar must be a secure image URL or supported image data URI." }
    },
    date: { type: String, trim: true, default: "", maxlength: 100 },
    comment: { type: String, required: true, trim: true, minlength: 1, maxlength: 5000 }
}, { _id: false, strict: "throw" });

const blogSchema = new mongoose.Schema({
    id: { type: String, required: true, trim: true, default: () => randomUUID(), maxlength: 100 },
    slug: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        maxlength: 180,
        match: /^[a-z0-9]+(?:-[a-z0-9]+)*$/
    },
    title: { type: String, required: true, trim: true, minlength: 1, maxlength: 240 },
    category: { type: String, required: true, trim: true, maxlength: 100 },
    badge: { type: String, trim: true, default: "", maxlength: 80 },
    publishDate: { type: String, required: true, trim: true, maxlength: 80 },
    readTime: { type: String, required: true, trim: true, maxlength: 80 },
    author: { type: authorSchema, required: true },
    mediaType: { type: String, required: true, enum: ["image", "video", "audio", "link"] },
    mediaPublicId: { type: String, trim: true, default: "", maxlength: 180 },
    mediaUrl: { type: String, required: true, trim: true, maxlength: MAX_IMAGE_DATA_LENGTH },
    thumbnailPublicId: { type: String, trim: true, default: "", maxlength: 180 },
    thumbnailUrl: {
        type: String,
        trim: true,
        default: "",
        maxlength: MAX_IMAGE_DATA_LENGTH,
        validate: {
            validator(value) {
                if (!value) return !this.thumbnailPublicId;
                if (this.mediaType !== "video") return false;
                if (this.thumbnailPublicId) return isCloudinaryBlogMedia(value, "image", this.thumbnailPublicId);
                return safeImageSource(value);
            },
            message: "Blog thumbnails must use an HTTPS media URL or a matching Cloudinary upload."
        }
    },
    shortDesc: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 },
    content: { type: String, required: true, trim: true, minlength: 1, maxlength: 100000 },
    likesCount: { type: Number, min: 0, max: 1000000000, default: 0 },
    likedBy: { type: [String], default: [], select: false },
    comments: {
        type: [commentSchema],
        default: [],
        validate: {
            validator: (comments) => comments.length <= MAX_COMMENTS_PER_BLOG,
            message: `A blog supports at most ${MAX_COMMENTS_PER_BLOG} comments.`
        }
    }
}, {
    timestamps: true,
    toJSON: {
        transform: (_document, result) => {
            if (result.author) delete result.author.userId;
            return result;
        }
    },
    optimisticConcurrency: true,
    strict: "throw"
});

blogSchema.path("mediaUrl").validate(function validateMediaUrl(value) {
    if (this.mediaPublicId) {
        return isCloudinaryBlogMedia(value, this.mediaType, this.mediaPublicId);
    }
    if (this.mediaType === "image") return safeImageSource(value);
    if (this.mediaType === "video") return isAllowedVideoSource(value);
    if (this.mediaType === "audio") return isAllowedAudioSource(value);
    if (this.mediaType === "link") return isSecureUrl(value);
    return false;
}, "Blog media must use a supported secure image, video, audio, or HTTPS link URL.");

blogSchema.index({ id: 1 }, { unique: true });
blogSchema.index({ slug: 1 }, { unique: true });
blogSchema.index({ category: 1, createdAt: -1 });
blogSchema.index({ mediaType: 1, createdAt: -1 });
blogSchema.index({ "author.userId": 1 });
blogSchema.index({ "comments.userId": 1 });

const Blog = mongoose.models.Blog || mongoose.model("Blog", blogSchema);

export default Blog;
