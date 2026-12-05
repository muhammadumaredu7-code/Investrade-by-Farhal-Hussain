import express from "express";
import {
    createAdminCourseEnrollment,
    createCourseEnrollment,
    deleteCourseEnrollment,
    getCourseEnrollmentReceipt,
    listCourseEnrollments,
    listMyCourseEnrollments,
    resendCourseEnrollmentReceipt,
    updateCourseEnrollment
} from "../controller/courseEnrollmentController.js";
import { adminAuth, protect } from "../middleware/Auth.js";

const router = express.Router();

router.get("/me", protect, listMyCourseEnrollments);
router.post("/checkout", protect, createCourseEnrollment);
router.get("/", protect, adminAuth, listCourseEnrollments);
router.post("/", protect, adminAuth, createAdminCourseEnrollment);
router.get("/:enrollmentId/receipt", protect, getCourseEnrollmentReceipt);
router.post("/:enrollmentId/receipt", protect, adminAuth, resendCourseEnrollmentReceipt);
router.patch("/:enrollmentId", protect, adminAuth, updateCourseEnrollment);
router.delete("/:enrollmentId", protect, adminAuth, deleteCourseEnrollment);

export default router;
