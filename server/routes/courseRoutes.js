import express from "express";
import multer from "multer";
import {
    createCourse,
    deleteCourse,
    getCourseById,
    listCourses,
    updateCourse
} from "../controller/courseController.js";
import { adminAuth, protect } from "../middleware/Auth.js";

const router = express.Router();
const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024 },
    fileFilter: (_req, file, callback) => {
        if (!file.mimetype.startsWith("image/")) {
            return callback(new Error("Only image files are allowed"));
        }
        return callback(null, true);
    }
});
const courseImages = (req, res, next) => upload.fields([
    { name: "thumbnail", maxCount: 1 },
    { name: "instructorAvatar", maxCount: 1 }
])(req, res, (error) => {
    if (error) {
        return res.status(400).json({ success: false, message: error.message });
    }
    return next();
});

router.get("/", listCourses);
router.get("/:courseId", getCourseById);

router.use(protect);
router.use(adminAuth);
router.post("/", courseImages, createCourse);
router.patch("/:courseId", courseImages, updateCourse);
router.put("/:courseId", courseImages, updateCourse);
router.delete("/:courseId", deleteCourse);

export default router;