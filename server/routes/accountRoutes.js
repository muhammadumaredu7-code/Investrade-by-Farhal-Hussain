import express from "express";
import multer from "multer";
import {
    createAccount,
    createAdminAccount,
    createForexAccount,
    completeForexAccount,
    deleteAccount,
    deleteMyAccount,
    deleteMyForexAccount,
    downloadAllAccountDocuments,
    downloadMyReferralAccountDocuments,
    getAccountById,
    getForexAccountForCompletion,
    getMyForexAccountById,
    listMyAccounts,
    listMyReferralAccounts,
    listMyForexAccounts,
    listAccounts,
    updateMyAccount,
    updateMyReferralAccountReview,
    updateAccount
} from "../controller/accountController.js";
import { adminAuth, protect, teamMemberAuth } from "../middleware/Auth.js";
import { SUPPORTED_DOCUMENT_TYPES } from "../services/fileValidation.js";

const documentFields = [
    "applicantNicFront", "applicantNicBack", "nomineeNicFront", "nomineeNicBack",
    "ibanChequeProof", "signatureProof", "incomeProof", "bankStatement",
    "fbr114Statement", "depositSlip"
];
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: documentFields.length },
    fileFilter: (_req, file, callback) => {
        if (!SUPPORTED_DOCUMENT_TYPES.has(file.mimetype)) {
            return callback(new Error("Upload a JPG, PNG, WebP, GIF, or PDF document"));
        }
        return callback(null, true);
    }
});
const accountDocuments = (req, res, next) => upload.fields(
    documentFields.map((name) => ({ name, maxCount: 1 }))
)(req, res, (error) => {
    if (error) return res.status(400).json({ success: false, message: error.message });
    return next();
});
const forexScreenshotUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
        const acceptedTypes = ["image/jpeg", "image/png", "image/webp"];
        if (!acceptedTypes.includes(file.mimetype)) {
            return callback(new Error("Upload a PNG, JPG, or WebP screenshot"));
        }
        return callback(null, true);
    }
});
const forexScreenshot = (req, res, next) => forexScreenshotUpload.single("screenshot")(
    req,
    res,
    (error) => {
        if (error) return res.status(400).json({ success: false, message: error.message });
        return next();
    }
);

const router = express.Router();

router.post("/admin-intake", protect, adminAuth, createAdminAccount);
router.post("/", protect, accountDocuments, createAccount);
router.post("/forex", protect, createForexAccount);
router.get("/forex/complete/:accountId", getForexAccountForCompletion);
router.get("/mine", protect, listMyAccounts);
router.get("/referrals/mine", protect, teamMemberAuth, listMyReferralAccounts);
router.get("/referrals/:accountId/documents/download-all", protect, teamMemberAuth, downloadMyReferralAccountDocuments);
router.patch("/referrals/:accountId/review", protect, teamMemberAuth, updateMyReferralAccountReview);
router.patch("/mine/:accountId", protect, accountDocuments, updateMyAccount);
router.delete("/mine/:accountId", protect, deleteMyAccount);
router.get("/forex/mine", protect, listMyForexAccounts);
router.get("/forex/mine/:accountId", protect, getMyForexAccountById);
router.patch("/forex/:accountId/complete", forexScreenshot, completeForexAccount);
router.delete("/forex/mine/:accountId", protect, deleteMyForexAccount);

router.use(protect);
router.use(adminAuth);
router.get("/", listAccounts);
router.get("/:accountId/documents/download-all", downloadAllAccountDocuments);
router.get("/:accountId", getAccountById);
router.patch("/:accountId", accountDocuments, updateAccount);
router.put("/:accountId", accountDocuments, updateAccount);
router.delete("/:accountId", deleteAccount);

export default router;