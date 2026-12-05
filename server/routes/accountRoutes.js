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
    getAccountById,
    getForexAccountForCompletion,
    getMyForexAccountById,
    listMyAccounts,
    listMyForexAccounts,
    listAccounts,
    updateMyAccount,
    updateAccount
} from "../controller/accountController.js";
import { adminAuth, protect } from "../middleware/Auth.js";

const documentFields = [
    "applicantNicFront", "applicantNicBack", "nomineeNicFront", "nomineeNicBack",
    "ibanChequeProof", "signatureProof", "incomeProof", "bankStatement",
    "fbr114Statement", "depositSlip"
];
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: documentFields.length },
    fileFilter: (_req, file, callback) => {
        const isImage = file.mimetype.startsWith("image/");
        const isPdf = file.mimetype === "application/pdf";
        if (!isImage && !isPdf) {
            return callback(new Error("Only image and PDF documents are allowed"));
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