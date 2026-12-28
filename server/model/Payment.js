import mongoose from "mongoose";

const paymentSchema = new mongoose.Schema({
    userId: { type: String, required: true, index: true, ref: "User" },
    itemType: { type: String, required: true, enum: ["course", "product", "vip"] },
    itemId: { type: String, required: true, trim: true },
    plan: { type: String, trim: true, default: "" },
    provider: { type: String, required: true, enum: ["safepay", "binance", "bank_transfer"] },
    merchantTradeNo: { type: String, required: true, unique: true, trim: true },
    providerOrderId: { type: String, trim: true, default: "" },
    status: { type: String, required: true, enum: ["pending", "pending_review", "approving", "paid", "failed", "rejected"], default: "pending" },
    amount: { type: Number, required: true, min: 0 },
    currency: { type: String, required: true, enum: ["PKR", "USDT"] },
    redirectUrl: { type: String, trim: true, default: "", maxlength: 2048 },
    fulfillmentId: { type: String, trim: true, default: "" },
    fulfilledAt: { type: Date, default: null },
    paymentProofUrl: { type: String, trim: true, default: "", maxlength: 2048 },
    paymentProofPublicId: { type: String, trim: true, default: "" },
    transferTimestamp: { type: Date, default: null },
    reviewedBy: { type: String, trim: true, default: "" },
    reviewedAt: { type: Date, default: null },
    reviewNote: { type: String, trim: true, default: "", maxlength: 500 },
    providerPayload: { type: mongoose.Schema.Types.Mixed, default: {} }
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

paymentSchema.index({ userId: 1, createdAt: -1 });
paymentSchema.index({ status: 1, createdAt: -1 });

const Payment = mongoose.models.Payment || mongoose.model("Payment", paymentSchema);

export default Payment;