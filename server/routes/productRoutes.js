import express from "express";
import multer from "multer";
import {
    createVipGroup,
    createProduct,
    deleteVipGroup,
    deleteProduct,
    createProductPurchase,
    listMyProductPurchases,
    listProductPurchases,
    getProductPurchaseReceipt,
    resendProductPurchaseReceipt,
    updateProductPurchaseStatus,
    getVipGroupById,
    getProductById,
    listVipGroups,
    listProducts,
    updateVipGroup,
    updateProduct,
    createVipSubscription,
    listMyVipSubscriptions,
    listVipSubscriptions,
    getVipSubscriptionById,
    createAdminVipSubscription,
    updateVipSubscription,
    deleteVipSubscription,
    resendVipSubscriptionReceipt,
    listVipAdminNotifications,
    markVipAdminNotificationRead,
    markAllVipAdminNotificationsRead
} from "../controller/Product.js";
import { adminAuth, protect } from "../middleware/Auth.js";

const router = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
        if (!file.mimetype.startsWith("image/")) {
            return callback(new Error("Product image must be a valid image file."));
        }
        return callback(null, true);
    }
});
const productMediaUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 50 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
        if (file.fieldname === "image" && !file.mimetype.startsWith("image/")) {
            return callback(new Error("Product image must be a valid image file."));
        }
        if (file.fieldname === "howItWorksVideo" && !["video/mp4", "video/webm", "video/quicktime"].includes(file.mimetype)) {
            return callback(new Error("Product videos must be MP4, WebM, or MOV files."));
        }
        return callback(null, true);
    }
});
const paymentProofUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
        if (!["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
            return callback(new Error("Payment proof must be a JPG, PNG, WebP, or PDF file."));
        }
        return callback(null, true);
    }
});
const parseProductMedia = (req, res, next) => productMediaUpload.fields([
    { name: "image", maxCount: 1 },
    { name: "howItWorksVideo", maxCount: 1 }
])(req, res, (error) => {
    if (error) {
        if (error.code === "LIMIT_FILE_SIZE") {
            const message = error.field === "howItWorksVideo"
                ? "Product videos must be 50 MB or smaller."
                : "Product images must be 5 MB or smaller.";
            return res.status(413).json({ success: false, message });
        }
        return res.status(400).json({ success: false, message: error.message || "Product media could not be uploaded." });
    }
    const image = req.files?.image?.[0];
    if (image && image.size > 5 * 1024 * 1024) {
        return res.status(413).json({ success: false, message: "Product images must be 5 MB or smaller." });
    }
    return next();
});
const parseVipPaymentProof = (req, res, next) => upload.single("paymentProof")(req, res, (error) => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ success: false, message: "Payment proof must be 5 MB or smaller." });
    }
    if (error instanceof multer.MulterError) {
        return res.status(400).json({ success: false, message: "Payment proof could not be uploaded." });
    }
    return next(error);
});
const parseProductPaymentProof = (req, res, next) => paymentProofUpload.single("paymentProof")(req, res, (error) => {
    if (!error) return next();
    if (error.code === "LIMIT_FILE_SIZE") {
        return res.status(413).json({ success: false, message: "Payment proof must be 5 MB or smaller." });
    }
    if (error instanceof multer.MulterError) {
        return res.status(400).json({ success: false, message: "Payment proof could not be uploaded." });
    }
    return res.status(400).json({
        success: false,
        message: error.message || "Payment proof could not be uploaded."
    });
});

router.get("/vip-groups", listVipGroups);
router.get("/vip-groups/:marketId", getVipGroupById);
router.post("/vip-groups", protect, adminAuth, createVipGroup);
router.patch("/vip-groups/:marketId", protect, adminAuth, updateVipGroup);
router.delete("/vip-groups/:marketId", protect, adminAuth, deleteVipGroup);

router.post("/vip-subscriptions/checkout", protect, parseVipPaymentProof, createVipSubscription);
router.get("/vip-subscriptions/me", protect, listMyVipSubscriptions);
router.get("/vip-subscriptions", protect, adminAuth, listVipSubscriptions);
router.get("/vip-subscriptions/:subscriptionId", protect, adminAuth, getVipSubscriptionById);
router.post("/vip-subscriptions", protect, adminAuth, createAdminVipSubscription);
router.patch("/vip-subscriptions/:subscriptionId", protect, adminAuth, updateVipSubscription);
router.delete("/vip-subscriptions/:subscriptionId", protect, adminAuth, deleteVipSubscription);
router.post("/vip-subscriptions/:subscriptionId/receipt", protect, adminAuth, resendVipSubscriptionReceipt);
router.get("/vip-notifications", protect, adminAuth, listVipAdminNotifications);
router.patch("/vip-notifications/read-all", protect, adminAuth, markAllVipAdminNotificationsRead);
router.patch("/vip-notifications/:notificationId/read", protect, adminAuth, markVipAdminNotificationRead);

router.post("/product-purchases/checkout", protect, parseProductPaymentProof, createProductPurchase);
router.get("/product-purchases/me", protect, listMyProductPurchases);
router.get("/product-purchases", protect, adminAuth, listProductPurchases);
router.get("/product-purchases/:purchaseId/receipt", protect, getProductPurchaseReceipt);
router.post("/product-purchases/:purchaseId/receipt", protect, adminAuth, resendProductPurchaseReceipt);
router.patch("/product-purchases/:purchaseId", protect, adminAuth, updateProductPurchaseStatus);

router.get("/", listProducts);
router.get("/:productId", getProductById);

router.use(protect);
router.use(adminAuth);
router.post("/", parseProductMedia, createProduct);
router.patch("/:productId", parseProductMedia, updateProduct);
router.put("/:productId", parseProductMedia, updateProduct);
router.delete("/:productId", deleteProduct);

export default router;