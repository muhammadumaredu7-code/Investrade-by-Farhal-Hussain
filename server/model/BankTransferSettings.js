import mongoose from "mongoose";

const bankTransferSettingsSchema = new mongoose.Schema({
    key: { type: String, required: true, unique: true, default: "primary" },
    bankName: { type: String, required: true, trim: true, maxlength: 120, default: "Demo Bank (replace before use)" },
    accountName: { type: String, required: true, trim: true, maxlength: 120, default: "Demo Account (replace before use)" },
    accountNumber: { type: String, required: true, trim: true, maxlength: 40, default: "0000000000" },
    iban: { type: String, required: true, trim: true, uppercase: true, maxlength: 34, default: "PK00TEST0000000000000000" },
    qrCodeUrl: { type: String, trim: true, maxlength: 2048, default: "" },
    qrCodePublicId: { type: String, trim: true, default: "" },
    maxScreenshotAgeHours: { type: Number, required: true, min: 1, max: 87600, default: 2 },
    maxScreenshotAgeValue: { type: Number, min: 1, max: 365 },
    maxScreenshotAgeUnit: { type: String, enum: ["hours", "days", "months", "years"] }
}, { timestamps: true });

const BankTransferSettings = mongoose.models.BankTransferSettings
    || mongoose.model("BankTransferSettings", bankTransferSettingsSchema);

export default BankTransferSettings;
