import mongoose from "mongoose";

const emailVerificationSchema = new mongoose.Schema({
    email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        unique: true
    },
    name: {
        type: String,
        required: true,
        trim: true
    },
    passwordHash: {
        type: String,
        required: false,
        select: false
    },
    purpose: {
        type: String,
        enum: ["signup", "account-deletion"],
        default: "signup",
        required: true
    },
    userId: {
        type: String,
        default: ""
    },
    codeHash: {
        type: String,
        required: true,
        select: false
    },
    attempts: {
        type: Number,
        default: 0
    },
    lastSentAt: {
        type: Date,
        required: true
    },
    expiresAt: {
        type: Date,
        required: true
    }
}, {
    timestamps: true
});

emailVerificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

const EmailVerification = mongoose.models.EmailVerification
    || mongoose.model("EmailVerification", emailVerificationSchema);

export default EmailVerification;
