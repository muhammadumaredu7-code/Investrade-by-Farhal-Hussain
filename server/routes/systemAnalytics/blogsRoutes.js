import express from "express";
import multer from "multer";
import {
    createBlog,
    deleteBlog,
    addBlogComment,
    createBlogMediaUploadSignature,
    getBlogById,
    listBlogs,
    setBlogLike,
    updateBlog
} from "../../controller/systemAnalytics/blogsController.js";
import { adminAuth, optionalProtect, protect } from "../../middleware/Auth.js";

const router = express.Router();
const blogMediaUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
        const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
        if (!allowedTypes.has(file.mimetype)) {
            return callback(new Error("Blog media must be a JPEG, PNG, WebP, or GIF image."));
        }
        return callback(null, true);
    }
});

const uploadBlogMedia = (req, res, next) => blogMediaUpload.single("media")(req, res, (error) => {
    if (error) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({ success: false, message: error.message });
    }
    return next();
});

router.get("/", optionalProtect, listBlogs);
router.get("/:blogId", optionalProtect, getBlogById);

router.use(protect);
router.put("/:blogId/like", (req, res) => {
    req.body = { liked: true };
    return setBlogLike(req, res);
});
router.delete("/:blogId/like", (req, res) => {
    req.body = { liked: false };
    return setBlogLike(req, res);
});
router.post("/:blogId/comments", addBlogComment);

router.use(adminAuth);

router.post("/media-signature", createBlogMediaUploadSignature);
router.post("/", uploadBlogMedia, createBlog);
router.patch("/:blogId", uploadBlogMedia, updateBlog);
router.put("/:blogId", uploadBlogMedia, updateBlog);
router.delete("/:blogId", deleteBlog);

export default router;