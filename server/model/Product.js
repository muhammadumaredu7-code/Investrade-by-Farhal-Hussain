import mongoose from "mongoose";

const pricingPlanSchema = new mongoose.Schema({
    duration: { type: String, required: true, trim: true },
    pricePKR: { type: String, required: true, trim: true },
    priceUSD: { type: String, required: true, trim: true },
    discount: { type: String, trim: true, default: "" },
    isPopular: { type: Boolean, default: false }
}, { _id: false });

const productSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    category: {
        type: String,
        required: true,
        enum: ["Bots & Signals", "Staking & Earn", "Copy Trading"]
    },
    badge: { type: String, trim: true, default: "" },
    shortDesc: { type: String, trim: true, default: "" },
    detailedDescription: { type: String, trim: true, default: "" },
    pricingPlans: {
        type: [pricingPlanSchema],
        validate: {
            validator: (plans) => Array.isArray(plans) && plans.length > 0,
            message: "At least one pricing plan is required"
        },
        required: true
    },
    winRate: { type: String, trim: true, default: "" },
    subscribers: { type: String, trim: true, default: "" },
    pricePKR: { type: String, trim: true, default: "" },
    priceUSD: { type: String, trim: true, default: "" },
    mediaUrl: { type: String, required: true, trim: true },
    imagePublicId: { type: String, trim: true, default: "" },
    features: [{ type: String, trim: true }],
    specs: [{ type: String, trim: true }],
    isActive: { type: Boolean, default: true }
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_document, result) => {
            result.id = result._id.toString();
            delete result._id;
            delete result.__v;
            return result;
        }
    }
});

const Product = mongoose.models.Product || mongoose.model("Product", productSchema);

export default Product;