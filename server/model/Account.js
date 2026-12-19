import mongoose from "mongoose";

const accountDocumentSchema = new mongoose.Schema({
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    url: { type: String, required: true, trim: true },
    publicId: { type: String, required: true, select: false },
    resourceType: { type: String, required: true, select: false },
    format: { type: String, default: "" },
    originalName: { type: String, required: true, trim: true },
    bytes: { type: Number, min: 0, default: 0 }
}, { _id: false });

const selectedOccupationSchema = new mongoose.Schema({
    id: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true }
}, { _id: false });

const accountSchema = new mongoose.Schema({
    marketId: { type: String, required: true, enum: ["psx", "pmex", "forex"], index: true },
    market: { type: String, required: true, trim: true },
    accountType: { type: String, required: true, trim: true },
    userId: { type: String, index: true, default: "" },
    referralUserId: { type: String, trim: true, default: "" },
    referralRemarks: { type: String, trim: true, maxlength: 250, default: "" },
    completionTokenHash: { type: String, select: false, default: undefined },
    completionTokenExpiresAt: { type: Date, select: false, default: undefined },
    fullName: { type: String, required: true, trim: true },
    email: { type: String, required: true, trim: true, lowercase: true, index: true },
    phone: { type: String, required: true, trim: true },
    occupation: { type: String, trim: true, default: "" },
    selectedOccupations: { type: [selectedOccupationSchema], default: [] },
    message: { type: String, trim: true, default: "" },
    clientMessage: { type: String, trim: true, maxlength: 5000, default: "" },
    verificationVideoUrl: { type: String, trim: true, maxlength: 2048, default: "" },
    mt5LoginId: { type: String, trim: true, default: "" },
    source: { type: String, trim: true, default: "Account opening page" },
    status: {
        type: String,
        enum: ["PENDING", "REVIEWING", "VERIFICATION_CDC", "VERIFICATION_NCCPL", "APPROVED", "REJECTED"],
        default: "PENDING",
        index: true
    },
    details: { type: mongoose.Schema.Types.Mixed, default: {} },
    formResponses: { type: mongoose.Schema.Types.Mixed, default: {} },
    documents: { type: [accountDocumentSchema], default: [] }
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_document, result) => {
            result.id = result._id.toString();
            delete result._id;
            delete result.__v;
            delete result.completionTokenHash;
            delete result.completionTokenExpiresAt;
            return result;
        }
    }
});

accountSchema.index({ marketId: 1, status: 1, createdAt: -1 });
accountSchema.index({ userId: 1, marketId: 1, createdAt: -1 });

const Account = mongoose.models.Account || mongoose.model("Account", accountSchema);

export default Account;