import mongoose from "mongoose";

const signedFormSchema = new mongoose.Schema({
    url: { type: String, trim: true, maxlength: 2048, default: "" },
    publicId: { type: String, required: true, select: false },
    resourceType: { type: String, required: true, select: false },
    format: { type: String, default: "" },
    originalName: { type: String, required: true, trim: true },
    bytes: { type: Number, min: 0, required: true }
}, { _id: false });

const accountManagementSchema = new mongoose.Schema({
    marketId: {
        type: String,
        required: true,
        enum: ["forex", "psx"],
        index: true
    },
    market: { type: String, required: true, trim: true },
    formNumber: { type: String, trim: true, maxlength: 64, default: "" },
    trackingTokenHash: { type: String, default: "", index: true, select: false },
    fullName: { type: String, required: true, trim: true, minlength: 2, maxlength: 120 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 254, index: true },
    phone: { type: String, required: true, trim: true, minlength: 7, maxlength: 32 },
    accountNumber: { type: String, required: true, trim: true, maxlength: 64 },
    credentialAccountNumber: { type: String, trim: true, maxlength: 64, default: "", select: false },
    investorPasswordCiphertext: { type: String, default: "", select: false },
    investorPasswordIv: { type: String, default: "", select: false },
    investorPasswordAuthTag: { type: String, default: "", select: false },
    credentialsSubmittedAt: { type: Date, default: null },
    termsAccepted: {
        type: Boolean,
        required: true,
        validate: {
            validator: (value) => value === true,
            message: "Terms must be accepted"
        }
    },
    signedForm: { type: signedFormSchema, required: true },
    status: {
        type: String,
        enum: ["PENDING", "REVIEWING", "CREDENTIALS_REQUIRED", "CREDENTIALS_SUBMITTED", "APPROVED", "REJECTED"],
        default: "PENDING",
        index: true
    },
    reviewNote: { type: String, trim: true, maxlength: 2000, default: "" }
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

accountManagementSchema.index({ status: 1, createdAt: -1 });
accountManagementSchema.index({ marketId: 1, status: 1, createdAt: -1 });

const AccountManagement = mongoose.models.AccountManagement
    || mongoose.model("AccountManagement", accountManagementSchema);

export default AccountManagement;