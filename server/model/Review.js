import { randomUUID } from "node:crypto";
import mongoose from "mongoose";

const isSecureImage = (value) => {
    if (!value) return true;
    if (/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+=*$/i.test(value)) return true;
    try {
        return new URL(value).protocol === "https:";
    } catch {
        return false;
    }
};

const reviewSchema = new mongoose.Schema({
    id: { type: String, required: true, default: () => randomUUID(), maxlength: 100 },
    userId: { type: String, trim: true, default: "", maxlength: 100, select: false },
    name: { type: String, required: true, trim: true, minlength: 1, maxlength: 120 },
    role: { type: String, trim: true, default: "", maxlength: 120 },
    location: { type: String, trim: true, default: "", maxlength: 120 },
    image: {
        type: String,
        trim: true,
        default: "",
        maxlength: 600_000,
        validate: { validator: isSecureImage, message: "Review images must use a secure HTTPS URL." }
    },
    rating: { type: Number, required: true, min: 1, max: 5, validate: Number.isInteger },
    review: { type: String, required: true, trim: true, minlength: 10, maxlength: 2000 },
    status: { type: String, enum: ["pending", "approved", "rejected"], default: "pending" }
}, {
    timestamps: true,
    optimisticConcurrency: true,
    strict: "throw"
});

reviewSchema.index({ id: 1 }, { unique: true });
reviewSchema.index(
    { userId: 1 },
    { unique: true, partialFilterExpression: { userId: { $type: "string", $gt: "" } } }
);
reviewSchema.index({ status: 1, createdAt: -1 });

const Review = mongoose.models.Review || mongoose.model("Review", reviewSchema);

export default Review;