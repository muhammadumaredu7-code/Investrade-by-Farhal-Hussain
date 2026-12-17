import express from "express";
import {
    createAdminReview,
    createReview,
    deleteOwnReview,
    deleteReview,
    listAllReviews,
    listMyReviews,
    listPublicReviews,
    updateOwnReview,
    updateReview
} from "../controller/reviewController.js";
import { adminAuth, optionalProtect, protect } from "../middleware/Auth.js";

const router = express.Router();

router.get("/", optionalProtect, listPublicReviews);
router.get("/mine", protect, listMyReviews);
router.post("/", protect, createReview);

router.get("/admin", protect, adminAuth, listAllReviews);
router.post("/admin", protect, adminAuth, createAdminReview);
router.patch("/admin/:reviewId", protect, adminAuth, updateReview);
router.delete("/admin/:reviewId", protect, adminAuth, deleteReview);

router.patch("/:reviewId", protect, updateOwnReview);
router.delete("/:reviewId", protect, deleteOwnReview);

export default router;