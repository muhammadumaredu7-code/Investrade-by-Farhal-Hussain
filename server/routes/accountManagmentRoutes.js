import express from "express";
import multer from "multer";
import {
    createAccountManagement,
    deleteAccountManagementRequest,
    getAccountManagementRequest,
    listAccountManagementRequests,
    updateAccountManagementRequest
} from "../controller/accountManagmentController.js";
import { adminAuth, protect } from "../middleware/Auth.js";

const router = express.Router();
const signedFormUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 10 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
        if (!file.mimetype.startsWith("image/") && file.mimetype !== "application/pdf") {
            return callback(new Error("Only image and PDF signed forms are allowed"));
        }
        return callback(null, true);
    }
}).single("signedFormFile");
const uploadSignedForm = (req, res, next) => signedFormUpload(req, res, (error) => {
    if (error) {
        return res.status(400).json({ success: false, message: error.message });
    }
    return next();
});

router.post("/:marketId", uploadSignedForm, createAccountManagement);
router.post("/", uploadSignedForm, createAccountManagement);

router.use(protect);
router.use(adminAuth);
router.get("/", listAccountManagementRequests);
router.get("/:requestId", getAccountManagementRequest);
router.patch("/:requestId", uploadSignedForm, updateAccountManagementRequest);
router.put("/:requestId", uploadSignedForm, updateAccountManagementRequest);
router.delete("/:requestId", deleteAccountManagementRequest);

export default router;