import mongoose from "mongoose";

const pricingPlanSchema = new mongoose.Schema({
    duration: { type: String, required: true, trim: true },
    pricePKR: { type: String, required: true, trim: true },
    priceUSD: { type: String, required: true, trim: true },
    basePricePKR: { type: String, trim: true, default: "" },
    basePriceUSD: { type: String, trim: true, default: "" },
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
    howItWorksVideoUrl: { type: String, trim: true, default: "", maxlength: 2048 },
    howItWorksVideoSource: { type: String, enum: ["external", "cloudinary"], default: "external" },
    howItWorksVideoPublicId: { type: String, trim: true, default: "" },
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

const vipGroupPricingPlanSchema = new mongoose.Schema({
    duration: { type: String, required: true, trim: true, maxlength: 60 },
    pricePKR: { type: String, required: true, trim: true, maxlength: 40 },
    priceUSD: { type: String, required: true, trim: true, maxlength: 40 },
    basePricePKR: { type: String, trim: true, default: "", maxlength: 40 },
    basePriceUSD: { type: String, trim: true, default: "", maxlength: 40 },
    discount: { type: String, trim: true, default: "", maxlength: 80 },
    isPopular: { type: Boolean, default: false }
}, { _id: false });

const vipGroupSchema = new mongoose.Schema({
    marketId: {
        type: String,
        required: true,
        unique: true,
        index: true,
        trim: true,
        lowercase: true,
        match: [/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "VIP group ID must use lowercase letters, numbers, and hyphens"]
    },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    badge: { type: String, required: true, trim: true, maxlength: 80 },
    description: { type: String, required: true, trim: true, maxlength: 1000 },
    features: {
        type: [{ type: String, trim: true, maxlength: 250 }],
        default: [],
        validate: {
            validator: (features) => features.length > 0,
            message: "Add at least one VIP group feature"
        }
    },
    pricing: {
        type: [vipGroupPricingPlanSchema],
        required: true,
        validate: {
            validator: (plans) => plans.length > 0,
            message: "Add at least one VIP group pricing plan"
        }
    }
}, {
    timestamps: true,
    toJSON: {
        transform: (_document, result) => {
            result.id = result.marketId;
            delete result.marketId;
            delete result._id;
            delete result.__v;
            return result;
        }
    }
});

export const VipGroup = mongoose.models.VipGroup || mongoose.model("VipGroup", vipGroupSchema);

const vipSubscriptionSchema = new mongoose.Schema({
    userId: { type: String, required: true, index: true, ref: "User" },
    customerName: { type: String, required: true, trim: true, maxlength: 100 },
    customerEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    marketId: { type: String, required: true, trim: true, lowercase: true, maxlength: 80 },
    marketName: { type: String, required: true, trim: true, maxlength: 120 },
    badge: { type: String, trim: true, default: "", maxlength: 80 },
    plan: { type: String, required: true, trim: true, maxlength: 60 },
    price: { type: String, required: true, trim: true, maxlength: 40 },
    priceUSD: { type: String, trim: true, default: "", maxlength: 40 },
    paymentMethod: { type: String, required: true, enum: ["card", "qr", "normal", "crypto"] },
    autoRecurring: { type: Boolean, default: false },
    isDemo: { type: Boolean, default: false },
    paymentStatus: { type: String, enum: ["Pending", "Paid", "Demo", "Rejected"], default: "Pending" },
    status: { type: String, enum: ["Pending", "Active", "Inactive", "Rejected"], default: "Pending" },
    paymentConfirmedAt: { type: Date, default: null },
    paymentProofUrl: { type: String, trim: true, default: "", maxlength: 2048 },
    startDate: { type: Date, default: null },
    expiryDate: { type: Date, default: null },
    accessLink: { type: String, trim: true, default: "", maxlength: 2048 },
    features: [{ type: String, trim: true, maxlength: 250 }],
    receiptSentAt: { type: Date, default: null }
}, {
    timestamps: true,
    toJSON: {
        transform: (_document, result) => {
            result.id = result._id.toString();
            delete result._id;
            delete result.__v;
            return result;
        }
    }
});

vipSubscriptionSchema.index({ userId: 1, createdAt: -1 });
vipSubscriptionSchema.index({ status: 1, paymentStatus: 1, createdAt: -1 });

export const VipSubscription = mongoose.models.VipSubscription
    || mongoose.model("VipSubscription", vipSubscriptionSchema);

const productPurchaseSchema = new mongoose.Schema({
    userId: { type: String, required: true, index: true, ref: "User" },
    customerName: { type: String, required: true, trim: true, maxlength: 100 },
    customerEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    productId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Product" },
    productTitle: { type: String, required: true, trim: true, maxlength: 160 },
    productCategory: { type: String, trim: true, default: "", maxlength: 80 },
    productBadge: { type: String, trim: true, default: "", maxlength: 80 },
    productShortDesc: { type: String, trim: true, default: "", maxlength: 500 },
    productMediaUrl: { type: String, trim: true, default: "", maxlength: 2048 },
    productFeatures: [{ type: String, trim: true, maxlength: 250 }],
    productSpecs: [{ type: String, trim: true, maxlength: 250 }],
    plan: { type: String, required: true, trim: true, maxlength: 60 },
    pricePKR: { type: String, required: true, trim: true, maxlength: 40 },
    priceUSD: { type: String, trim: true, default: "", maxlength: 40 },
    paymentMethod: { type: String, required: true, enum: ["card", "qr", "normal", "crypto"] },
    paymentStatus: { type: String, enum: ["Demo", "Paid", "Rejected"], default: "Demo" },
    status: { type: String, enum: ["PENDING", "APPROVED", "REJECTED"], default: "APPROVED" },
    isDemo: { type: Boolean, default: true },
    paymentProofUrl: { type: String, trim: true, default: "", maxlength: 2048 },
    activatedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null },
    receiptPdf: { type: Buffer, default: null },
    receiptFileName: { type: String, trim: true, default: "", maxlength: 160 },
    receiptGeneratedAt: { type: Date, default: null },
    receiptSentAt: { type: Date, default: null },
    adminEmailsSentAt: { type: Date, default: null },
    adminEmailsSentCount: { type: Number, min: 0, default: 0 }
}, {
    timestamps: true,
    toJSON: {
        transform: (_document, result) => {
            result.id = result._id.toString();
            result.productId = result.productId?.toString();
            result.receiptAvailable = Boolean(result.receiptPdf?.length || result.receiptPdf?.data?.length);
            delete result.receiptPdf;
            delete result._id;
            delete result.__v;
            return result;
        }
    }
});

productPurchaseSchema.index({ userId: 1, createdAt: -1 });
productPurchaseSchema.index({ status: 1, createdAt: -1 });

export const ProductPurchase = mongoose.models.ProductPurchase
    || mongoose.model("ProductPurchase", productPurchaseSchema);

const vipAdminNotificationSchema = new mongoose.Schema({
    type: { type: String, enum: ["vip-purchase"], required: true },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 300 },
    subscriptionId: { type: mongoose.Schema.Types.ObjectId, ref: "VipSubscription", required: true },
    customerName: { type: String, required: true, trim: true, maxlength: 100 },
    customerEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    marketName: { type: String, required: true, trim: true, maxlength: 120 },
    plan: { type: String, required: true, trim: true, maxlength: 60 },
    price: { type: String, required: true, trim: true, maxlength: 40 },
    readAt: { type: Date, default: null },
    adminEmailsSentAt: { type: Date, default: null }
}, {
    timestamps: true,
    toJSON: {
        transform: (_document, result) => {
            result.id = result._id.toString();
            delete result._id;
            delete result.__v;
            return result;
        }
    }
});

vipAdminNotificationSchema.index({ readAt: 1, createdAt: -1 });

export const VipAdminNotification = mongoose.models.VipAdminNotification
    || mongoose.model("VipAdminNotification", vipAdminNotificationSchema);

export default Product;