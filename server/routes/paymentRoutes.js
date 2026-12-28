import express from "express";
import multer from "multer";
import { adminAuth, protect } from "../middleware/Auth.js";
import {
    approveBankTransfer,
    getBankTransferOrder,
    getPublicBankTransferSettings,
    listBankTransferReviews,
    rejectBankTransfer,
    resetBankTransferSettings,
    submitBankTransferProof,
    updateBankTransferSettings
} from "../controller/bankTransferController.js";
import {
    binanceWebhook,
    createPaymentCheckout,
    getPaymentStatus,
    safepayWebhook
} from "../controller/paymentController.js";

const router = express.Router();
const proofUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
        if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
            return callback(new Error("Upload a PNG or JPG payment screenshot."));
        }
        return callback(null, true);
    }
});
const qrUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
        if (!["image/jpeg", "image/png"].includes(file.mimetype)) {
            return callback(new Error("Upload a PNG or JPG QR code."));
        }
        return callback(null, true);
    }
});
const parseUpload = (upload, field) => (req, res, next) => upload.single(field)(req, res, (error) => {
    if (!error) return next();
    const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
    return res.status(status).json({
        success: false,
        message: error.code === "LIMIT_FILE_SIZE"
            ? "Images must be 5 MB or smaller."
            : error.message || "Image upload failed."
    });
});

router.post(
    "/checkout",
    express.json({ limit: "16kb" }),
    protect,
    createPaymentCheckout
);
router.get("/bank-transfer/settings", getPublicBankTransferSettings);
router.get("/bank-transfer/orders/:merchantTradeNo", protect, getBankTransferOrder);
router.put(
    "/bank-transfer/settings",
    protect,
    adminAuth,
    parseUpload(qrUpload, "qrCode"),
    updateBankTransferSettings
);
router.delete("/bank-transfer/settings", protect, adminAuth, resetBankTransferSettings);
router.post(
    "/bank-transfer/submit/:merchantTradeNo",
    protect,
    parseUpload(proofUpload, "paymentProof"),
    submitBankTransferProof
);
router.get("/bank-transfer/reviews", protect, adminAuth, listBankTransferReviews);
router.post(
    "/bank-transfer/reviews/:paymentId/approve",
    protect,
    adminAuth,
    approveBankTransfer
);
router.post(
    "/bank-transfer/reviews/:paymentId/reject",
    express.json({ limit: "16kb" }),
    protect,
    adminAuth,
    rejectBankTransfer
);
router.get("/status/:merchantTradeNo", getPaymentStatus);
router.post(
    "/webhooks/safepay",
    express.raw({ type: "application/json", limit: "1mb" }),
    safepayWebhook
);
router.post(
    "/webhooks/binance",
    express.raw({ type: "application/json", limit: "1mb" }),
    binanceWebhook
);

export default router;