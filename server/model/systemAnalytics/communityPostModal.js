import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

const MAX_IMAGE_LENGTH = 600_000;
const IMAGE_DATA_URI_PATTERN = /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/i;
const MAX_COMMENTS_PER_POST = 1000;

const safeImageSource = (value) => {
    if (!value) return true;
    if (value.length > MAX_IMAGE_LENGTH) return false;
    if (IMAGE_DATA_URI_PATTERN.test(value)) return true;
    try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.username && !url.password;
    } catch {
        return false;
    }
};

const authorSchema = new mongoose.Schema({
    userId: { type: String, trim: true, default: "", maxlength: 100 },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
    role: { type: String, trim: true, default: "Community Member", maxlength: 160 },
    avatar: {
        type: String,
        trim: true,
        default: "",
        maxlength: MAX_IMAGE_LENGTH,
        validate: { validator: safeImageSource, message: "Author avatar must be a secure image URL or supported image data URI." }
    },
    isVerified: { type: Boolean, default: false }
}, { _id: false, strict: "throw" });

const commentSchema = new mongoose.Schema({
    id: { type: String, trim: true, default: () => randomUUID(), maxlength: 100 },
    userId: { type: String, trim: true, default: "" },
    userName: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
    userAvatar: {
        type: String,
        trim: true,
        default: "",
        maxlength: MAX_IMAGE_LENGTH,
        validate: { validator: safeImageSource, message: "Comment avatar must be a secure image URL or supported image data URI." }
    },
    time: { type: String, trim: true, default: "Just now", maxlength: 100 },
    date: { type: Date, default: Date.now },
    text: { type: String, required: true, trim: true, minlength: 1, maxlength: 5000 },
    isUnavailable: { type: Boolean, default: false },
    moderatedAt: { type: Date, default: null },
    moderatedBy: { type: String, trim: true, default: "" }
}, { _id: false, strict: "throw" });

const communityPostSchema = new mongoose.Schema({
    id: { type: String, required: true, trim: true, default: () => randomUUID(), maxlength: 100 },
    author: { type: authorSchema, required: true },
    category: { type: String, required: true, trim: true, minlength: 1, maxlength: 100 },
    time: { type: String, trim: true, default: "Just now", maxlength: 100 },
    content: { type: String, required: true, trim: true, minlength: 1, maxlength: 10000 },
    isUnavailable: { type: Boolean, default: false },
    moderatedAt: { type: Date, default: null },
    moderatedBy: { type: String, trim: true, default: "" },
    image: {
        type: String,
        trim: true,
        default: "",
        maxlength: MAX_IMAGE_LENGTH,
        validate: { validator: safeImageSource, message: "Post image must be a secure image URL or supported image data URI." }
    },
    mediaUrl: {
        type: String,
        trim: true,
        default: "",
        maxlength: MAX_IMAGE_LENGTH,
        validate: { validator: safeImageSource, message: "Post media must use a secure HTTPS URL." }
    },
    mediaType: { type: String, enum: ["image", "video", "audio", "embed", "link"], default: "image" },
    mediaPublicId: { type: String, trim: true, default: "", maxlength: 255 },
    thumbnailUrl: {
        type: String,
        trim: true,
        default: "",
        maxlength: MAX_IMAGE_LENGTH,
        validate: { validator: safeImageSource, message: "Post thumbnail must use a secure HTTPS URL." }
    },
    thumbnailPublicId: { type: String, trim: true, default: "", maxlength: 255 },
    likesCount: { type: Number, min: 0, max: 1_000_000_000, default: 0 },
    likedBy: { type: [String], default: [] },
    isLiked: { type: Boolean, default: false },
    comments: {
        type: [commentSchema],
        default: [],
        validate: {
            validator: (comments) => comments.length <= MAX_COMMENTS_PER_POST,
            message: `A community post supports at most ${MAX_COMMENTS_PER_POST} comments.`
        }
    }
}, {
    timestamps: true,
    optimisticConcurrency: true,
    strict: "throw"
});

communityPostSchema.pre("validate", function validateVideoThumbnail() {
    if (this.thumbnailUrl && this.mediaType !== "video") {
        this.invalidate("thumbnailUrl", "A post thumbnail can only be attached to video media.");
    }
    if (this.thumbnailPublicId && !this.thumbnailUrl) {
        this.invalidate("thumbnailPublicId", "A thumbnail URL is required when a thumbnail upload ID is provided.");
    }
});

communityPostSchema.index({ id: 1 }, { unique: true });
communityPostSchema.index({ category: 1, createdAt: -1 });
communityPostSchema.index({ createdAt: -1 });
communityPostSchema.index({ "author.userId": 1 });
communityPostSchema.index({ "comments.userId": 1 });

const CommunityPost = mongoose.models.CommunityPost
    || mongoose.model("CommunityPost", communityPostSchema);

export default CommunityPost;
