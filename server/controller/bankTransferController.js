import cloudinary from "../config/cloudinary.js";
import Payment from "../model/Payment.js";
import User from "../model/User.js";
import {
    fulfillPayment,
    getItemDetails,
    normalizeMerchantTradeNo
} from "./paymentController.js";
import {
    getBankTransferSettings,
    isBankTransferConfigured,
    serializeBankTransferSettings,
    DEFAULT_BANK_TRANSFER_SETTINGS
} from "../services/bankTransferSettings.js";
import {
    scanPaymentProofTimestamp,
    validateTransferTimestampAge
} from "../services/paymentProofOcr.js";
import {
    sendBankTransferDecisionEmail,
    sendBankTransferReviewNotificationEmail
} from "../services/emailVerification.js";

const isValidImage = (buffer) => {
    if (!Buffer.isBuffer(buffer)) return false;
    const isPng = buffer.length >= 8
        && buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    const isJpeg = buffer.length >= 3
        && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    return isPng || isJpeg;
};

const uploadImage = (buffer, folder, type) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
        { folder, resource_type: "image", type },
        (error, result) => error ? reject(error) : resolve(result)
    );
    stream.end(buffer);
});

const getPrivateProofUrl = (publicId) => cloudinary.url(publicId, {
    resource_type: "image",
    type: "authenticated",
    secure: true,
    sign_url: true
});

const serializeReview = async (payment, user) => {
    const itemDetails = await getItemDetails({
        itemType: payment.itemType,
        itemId: payment.itemId,
        plan: payment.plan
    });
    return {
        id: payment.id,
        merchantTradeNo: payment.merchantTradeNo,
        customerName: user?.name || user?.email || "Customer",
        customerEmail: user?.email || "",
        itemTitle: itemDetails?.title || "Unavailable item",
        itemType: payment.itemType,
        amount: payment.amount,
        currency: payment.currency,
        plan: payment.plan,
        transferTimestamp: payment.transferTimestamp,
        submittedAt: payment.updatedAt,
        proofUrl: getPrivateProofUrl(payment.paymentProofPublicId)
    };
};

export const getPublicBankTransferSettings = async (_req, res) => {
    try {
        const settings = await getBankTransferSettings();
        return res.status(200).json({
            success: true,
            settings: serializeBankTransferSettings(settings)
        });
    } catch (error) {
        console.error("Bank transfer details could not be loaded.", { message: error.message });
        return res.status(503).json({ success: false, message: "Bank transfer details could not be loaded." });
    }
};

export const getBankTransferOrder = async (req, res) => {
    try {
        const merchantTradeNo = normalizeMerchantTradeNo(req.params.merchantTradeNo);
        const payment = await Payment.findOne({
            merchantTradeNo,
            provider: "bank_transfer",
            userId: String(req.user._id)
        });
        if (!payment) {
            return res.status(404).json({ success: false, message: "Bank transfer order was not found." });
        }
        const itemDetails = await getItemDetails({
            itemType: payment.itemType,
            itemId: payment.itemId,
            plan: payment.plan
        });
        return res.status(200).json({
            success: true,
            order: {
                merchantTradeNo: payment.merchantTradeNo,
                status: payment.status,
                itemTitle: itemDetails?.title || "Unavailable item",
                amount: payment.amount,
                currency: payment.currency,
                plan: payment.plan
            }
        });
    } catch (error) {
        console.error("Bank transfer order could not be loaded.", { message: error.message });
        return res.status(503).json({ success: false, message: "Bank transfer order could not be loaded." });
    }
};

export const updateBankTransferSettings = async (req, res) => {
    let uploadedQr;
    try {
        const settings = await getBankTransferSettings();
        const oldQrPublicId = settings.qrCodePublicId;
        const body = req.body || {};
        for (const field of ["bankName", "accountName", "accountNumber", "iban"]) {
            if (body[field] !== undefined) settings[field] = String(body[field]).trim();
        }
        if (body.iban !== undefined) settings.iban = settings.iban.replace(/\s/g, "").toUpperCase();
        if (body.maxScreenshotAgeValue !== undefined || body.maxScreenshotAgeUnit !== undefined) {
            const maxAge = Number(body.maxScreenshotAgeValue);
            const unit = String(body.maxScreenshotAgeUnit || settings.maxScreenshotAgeUnit || "hours");
            const unitMaxima = { hours: 48, days: 365, months: 120, years: 10 };
            if (!Object.hasOwn(unitMaxima, unit) || !Number.isInteger(maxAge) || maxAge < 1 || maxAge > unitMaxima[unit]) {
                return res.status(400).json({
                    success: false,
                    message: "Screenshot age must be within the allowed range for the selected unit."
                });
            }
            const hoursPerUnit = { hours: 1, days: 24, months: 30 * 24, years: 365 * 24 };
            settings.maxScreenshotAgeValue = maxAge;
            settings.maxScreenshotAgeUnit = unit;
            settings.maxScreenshotAgeHours = maxAge * hoursPerUnit[unit];
        } else if (body.maxScreenshotAgeHours !== undefined) {
            const maxAge = Number(body.maxScreenshotAgeHours);
            if (!Number.isInteger(maxAge) || maxAge < 1 || maxAge > 87600) {
                return res.status(400).json({
                    success: false,
                    message: "Screenshot age must be a whole number from 1 to 87,600 hours."
                });
            }
            settings.maxScreenshotAgeHours = maxAge;
            settings.maxScreenshotAgeValue = maxAge;
            settings.maxScreenshotAgeUnit = "hours";
        }
        if (req.file) {
            if (!isValidImage(req.file.buffer)) {
                return res.status(400).json({ success: false, message: "QR code must be a valid PNG or JPG image." });
            }
            uploadedQr = await uploadImage(req.file.buffer, "investrade/bank-transfer-qr", "upload");
            settings.qrCodeUrl = uploadedQr.secure_url;
            settings.qrCodePublicId = uploadedQr.public_id;
        } else if (body.qrCodeUrl !== undefined) {
            const qrCodeUrl = String(body.qrCodeUrl).trim();
            if (qrCodeUrl) {
                let parsedUrl;
                try {
                    parsedUrl = new URL(qrCodeUrl);
                } catch {
                    return res.status(400).json({ success: false, message: "Enter a valid HTTPS QR code image URL." });
                }
                if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password) {
                    return res.status(400).json({ success: false, message: "Enter a valid HTTPS QR code image URL." });
                }
            }
            settings.qrCodeUrl = qrCodeUrl;
            settings.qrCodePublicId = "";
        }
        await settings.save();
        if (oldQrPublicId && oldQrPublicId !== settings.qrCodePublicId) {
            await cloudinary.uploader.destroy(oldQrPublicId, { resource_type: "image" }).catch((cleanupError) => {
                console.error("Unable to remove a replaced bank QR image.", { message: cleanupError.message });
            });
        }
        return res.status(200).json({
            success: true,
            settings: serializeBankTransferSettings(settings)
        });
    } catch (error) {
        if (uploadedQr?.public_id) {
            await cloudinary.uploader.destroy(uploadedQr.public_id, { resource_type: "image" }).catch((cleanupError) => {
                console.error("Unable to clean up an unused bank QR image.", { message: cleanupError.message });
            });
        }
        console.error("Bank transfer settings could not be saved.", { message: error.message });
        return res.status(400).json({
            success: false,
            message: error.message || "Bank transfer settings could not be saved."
        });
    }
};

export const resetBankTransferSettings = async (_req, res) => {
    try {
        const settings = await getBankTransferSettings();
        const oldQrPublicId = settings.qrCodePublicId;
        Object.assign(settings, DEFAULT_BANK_TRANSFER_SETTINGS);
        await settings.save();
        if (oldQrPublicId) {
            await cloudinary.uploader.destroy(oldQrPublicId, { resource_type: "image" }).catch((cleanupError) => {
                console.error("Unable to remove the reset bank QR image.", { message: cleanupError.message });
            });
        }
        return res.status(200).json({
            success: true,
            settings: serializeBankTransferSettings(settings)
        });
    } catch (error) {
        console.error("Bank transfer settings could not be reset.", { message: error.message });
        return res.status(503).json({ success: false, message: "Bank transfer settings could not be reset." });
    }
};

export const submitBankTransferProof = async (req, res) => {
    let uploadedProof;
    let paymentSaved = false;
    try {
        const merchantTradeNo = normalizeMerchantTradeNo(req.params.merchantTradeNo);
        const payment = await Payment.findOne({ merchantTradeNo });
        if (!payment || String(payment.userId) !== String(req.user._id)) {
            return res.status(404).json({ success: false, message: "Payment order was not found." });
        }
        if (payment.provider !== "bank_transfer" || payment.status !== "pending") {
            return res.status(409).json({ success: false, message: "This payment order cannot accept a screenshot." });
        }
        if (!req.file || !isValidImage(req.file.buffer)) {
            return res.status(400).json({ success: false, message: "Upload a valid PNG or JPG transfer screenshot." });
        }
        const settings = await getBankTransferSettings();
        if (!isBankTransferConfigured(settings)) {
            return res.status(503).json({ success: false, message: "Bank transfer is currently unavailable." });
        }

        const transferTimestamp = await scanPaymentProofTimestamp(req.file.buffer);
        const timestampError = validateTransferTimestampAge({
            transferTimestamp,
            maxAgeValue: settings.maxScreenshotAgeValue ?? settings.maxScreenshotAgeHours ?? 2,
            maxAgeUnit: settings.maxScreenshotAgeUnit || "hours"
        });
        if (timestampError) {
            return res.status(400).json({ success: false, message: timestampError });
        }

        uploadedProof = await uploadImage(
            req.file.buffer,
            "investrade/bank-transfer-proofs",
            "authenticated"
        );
        payment.status = "pending_review";
        payment.paymentProofPublicId = uploadedProof.public_id;
        payment.paymentProofUrl = uploadedProof.secure_url;
        payment.transferTimestamp = transferTimestamp;
        await payment.save();
        paymentSaved = true;

        const warnings = [];
        try {
            const user = await User.findById(payment.userId).select("name email");
            const itemDetails = await getItemDetails({
                itemType: payment.itemType,
                itemId: payment.itemId,
                plan: payment.plan
            });
            const admins = await User.find({
                role: "admin",
                status: "active",
                email: { $nin: [""] }
            }).select("email");
            const proofUrl = getPrivateProofUrl(uploadedProof.public_id);
            const emailResults = await Promise.allSettled([...new Set(admins.map((admin) => admin.email).filter(Boolean))]
                .map((email) => sendBankTransferReviewNotificationEmail({
                    email,
                    payment,
                    customerName: user?.name || user?.email || "Customer",
                    customerEmail: user?.email || "",
                    itemTitle: itemDetails?.title || "Unavailable item",
                    proofUrl
                })));
            if (emailResults.some((result) => result.status === "rejected")) {
                warnings.push("The payment is in the admin review queue, but an admin email could not be delivered.");
            }
        } catch (notificationError) {
            console.error("Bank transfer was submitted but admin email notification failed.", { message: notificationError.message });
            warnings.push("The payment is in the admin review queue, but an admin email could not be delivered.");
        }
        return res.status(201).json({
            success: true,
            status: payment.status,
            transferTimestamp,
            message: "Screenshot received. Your payment is waiting for admin review.",
            warnings
        });
    } catch (error) {
        if (uploadedProof?.public_id && !paymentSaved) {
            await cloudinary.uploader.destroy(uploadedProof.public_id, {
                resource_type: "image",
                type: "authenticated"
            }).catch((cleanupError) => {
                console.error("Unable to clean up an unused bank transfer screenshot.", { message: cleanupError.message });
            });
        }
        console.error("Bank transfer screenshot could not be submitted.", { message: error.message });
        return res.status(error.status || 503).json({
            success: false,
            message: error.status ? error.message : "The screenshot could not be scanned or submitted. Please try again."
        });
    }
};

export const listBankTransferReviews = async (_req, res) => {
    try {
        const payments = await Payment.find({
            provider: "bank_transfer",
            $or: [
                { status: "pending_review" },
                { status: "paid", fulfillmentId: "" }
            ]
        }).sort({ createdAt: 1 }).limit(200);
        const users = await User.find({
            _id: { $in: payments.map((payment) => payment.userId) }
        }).select("name email");
        const userById = new Map(users.map((user) => [String(user._id), user]));
        const reviews = await Promise.all(payments.map((payment) => serializeReview(
            payment,
            userById.get(String(payment.userId))
        )));
        return res.status(200).json({ success: true, reviews });
    } catch (error) {
        console.error("Bank transfer reviews could not be loaded.", { message: error.message });
        return res.status(503).json({ success: false, message: "Bank transfer reviews could not be loaded." });
    }
};

export const approveBankTransfer = async (req, res) => {
    try {
        const reviewedAt = new Date();
        let payment = await Payment.findOneAndUpdate(
            {
                _id: req.params.paymentId,
                provider: "bank_transfer",
                status: "pending_review"
            },
            {
                $set: {
                    status: "approving",
                    reviewedBy: String(req.user._id),
                    reviewedAt
                }
            },
            { returnDocument: "after" }
        );
        if (!payment) {
            const existing = await Payment.findById(req.params.paymentId);
            if (!existing || existing.provider !== "bank_transfer") {
                return res.status(404).json({ success: false, message: "Bank transfer payment was not found." });
            }
            if (existing.status === "paid" && !existing.fulfillmentId) {
                payment = await Payment.findOneAndUpdate(
                    {
                        _id: existing._id,
                        provider: "bank_transfer",
                        status: "paid",
                        fulfillmentId: ""
                    },
                    {
                        $set: {
                            status: "approving",
                            reviewedBy: String(req.user._id),
                            reviewedAt
                        }
                    },
                    { returnDocument: "after" }
                );
            }
        }
        if (!payment) {
            return res.status(409).json({ success: false, message: "This payment has already been reviewed or is being approved." });
        }
        try {
            await fulfillPayment(payment);
            payment.status = "paid";
            await payment.save();
        } catch (fulfillmentError) {
            await Payment.findOneAndUpdate(
                { _id: payment._id, status: "approving" },
                { $set: { status: "pending_review" } }
            );
            throw fulfillmentError;
        }
        const updated = await Payment.findById(payment._id);
        const user = await User.findById(payment.userId).select("name email");
        const warnings = [];
        try {
            await sendBankTransferDecisionEmail({
                email: user.email,
                name: user.name || user.email,
                approved: true
            });
        } catch (emailError) {
            console.error("Bank transfer approval email could not be delivered.", { message: emailError.message });
            warnings.push("Purchase activated, but the customer email could not be delivered.");
        }
        return res.status(200).json({
            success: true,
            message: "Payment approved and purchase access has been fulfilled.",
            warnings,
            payment: {
                id: updated.id,
                status: updated.status,
                fulfillmentId: updated.fulfillmentId
            }
        });
    } catch (error) {
        console.error("Bank transfer could not be approved.", { message: error.message });
        return res.status(503).json({
            success: false,
            message: error.message || "Bank transfer could not be approved."
        });
    }
};

export const rejectBankTransfer = async (req, res) => {
    try {
        const payment = await Payment.findOneAndUpdate(
            {
                _id: req.params.paymentId,
                provider: "bank_transfer",
                status: "pending_review"
            },
            {
                $set: {
                    status: "rejected",
                    reviewedBy: String(req.user._id),
                    reviewedAt: new Date(),
                    reviewNote: String(req.body?.reason || "").trim().slice(0, 500)
                }
            },
            { returnDocument: "after" }
        );
        if (!payment) {
            return res.status(409).json({ success: false, message: "This payment has already been reviewed or was not found." });
        }
        const user = await User.findById(payment.userId).select("name email");
        const warnings = [];
        try {
            await sendBankTransferDecisionEmail({
                email: user.email,
                name: user.name || user.email,
                approved: false,
                message: payment.reviewNote
            });
        } catch (emailError) {
            console.error("Bank transfer rejection email could not be delivered.", { message: emailError.message });
            warnings.push("Payment rejected, but the customer email could not be delivered.");
        }
        return res.status(200).json({ success: true, message: "Payment screenshot rejected.", warnings });
    } catch (error) {
        console.error("Bank transfer could not be rejected.", { message: error.message });
        return res.status(503).json({ success: false, message: "Bank transfer could not be rejected." });
    }
};
