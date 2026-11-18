import express from "express";
import multer from "multer";
import {
    addFooterCollectionItem,
    addFooterLegalLink,
    deleteFooterCollectionItem,
    deleteFooterLegalLink,
    getFooter,
    getFooterCollection,
    replaceFooter,
    updateFooter,
    updateFooterCollectionItem,
    updateFooterLegalLink
} from "../../controller/systemAnalytics/footerController.js";
import { adminAuth, protect } from "../../middleware/Auth.js";

const router = express.Router();
const legalDocumentUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 20 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
        const allowedTypes = new Set([
            "application/pdf",
            "image/jpeg",
            "image/png",
            "image/webp",
            "image/gif"
        ]);
        if (!allowedTypes.has(file.mimetype)) {
            return callback(new Error("Only PDF, JPEG, PNG, WebP, or GIF files are allowed."));
        }
        return callback(null, true);
    }
});

const uploadLegalLinkDocument = (req, res, next) => legalDocumentUpload.single("file")(req, res, (error) => {
    if (error) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({ success: false, message: error.message });
    }
    return next();
});

router.get("/", getFooter);
router.get("/collections/:collection", getFooterCollection);

router.use(protect);
router.use(adminAuth);

router.put("/", replaceFooter);
router.patch("/", updateFooter);
router.post("/collections/legalLinks", uploadLegalLinkDocument, addFooterLegalLink);
router.patch("/collections/legalLinks/:itemId", uploadLegalLinkDocument, updateFooterLegalLink);
router.delete("/collections/legalLinks/:itemId", deleteFooterLegalLink);
router.post("/collections/:collection", addFooterCollectionItem);
router.patch("/collections/:collection/:itemId", updateFooterCollectionItem);
router.delete("/collections/:collection/:itemId", deleteFooterCollectionItem);

export default router;