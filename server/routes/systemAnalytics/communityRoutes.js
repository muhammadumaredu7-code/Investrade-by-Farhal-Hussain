import express from "express";
import multer from "multer";
import {
    addCommunityPostComment,
    createCommunityMediaUploadSignature,
    createCommunityContent,
    createCommunityPost,
    createPublicCommunityPost,
    deleteCommunityContent,
    deleteCommunityPost,
    getCommunityContent,
    getCommunityPost,
    listCommunityPosts,
    moderateCommunityComment,
    moderateCommunityMember,
    moderateCommunityPost,
    replaceCommunityContent,
    setCommunityPostLike,
    updateCommunityContent,
    updateCommunityPost
} from "../../controller/systemAnalytics/communityController.js";
import { adminAuth, optionalProtect, protect } from "../../middleware/Auth.js";

const router = express.Router();
const communityImageUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: 5 * 1024 * 1024, files: 1 },
    fileFilter: (_req, file, callback) => {
        const allowedTypes = new Set(["image/jpeg", "image/png", "image/webp", "image/gif"]);
        if (!allowedTypes.has(file.mimetype)) {
            return callback(new Error("Community post image must be a JPEG, PNG, WebP, or GIF image."));
        }
        return callback(null, true);
    }
});

const uploadCommunityImage = (req, res, next) => communityImageUpload.single("image")(req, res, (error) => {
    if (error) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({ success: false, message: error.message });
    }
    return next();
});

router.get("/", optionalProtect, getCommunityContent);
router.get("/posts", optionalProtect, listCommunityPosts);
router.get("/posts/:postId", optionalProtect, getCommunityPost);
router.get("/collections/initialPosts", optionalProtect, listCommunityPosts);

router.use(protect);
router.post("/posts", createPublicCommunityPost);
router.post("/posts/media-signature", createCommunityMediaUploadSignature);
router.put("/posts/:postId/like", (req, res) => {
    req.body = { liked: true };
    return setCommunityPostLike(req, res);
});
router.delete("/posts/:postId/like", (req, res) => {
    req.body = { liked: false };
    return setCommunityPostLike(req, res);
});
router.post("/posts/:postId/comments", addCommunityPostComment);

router.use(adminAuth);

router.post("/", createCommunityContent);
router.put("/", replaceCommunityContent);
router.patch("/", updateCommunityContent);
router.delete("/", deleteCommunityContent);

router.patch("/moderation/posts/:postId", moderateCommunityPost);
router.patch("/moderation/posts/:postId/comments/:commentId", moderateCommunityComment);
router.patch("/moderation/members/:userId", moderateCommunityMember);
router.post("/collections/initialPosts", uploadCommunityImage, createCommunityPost);
router.patch("/collections/initialPosts/:postId", uploadCommunityImage, updateCommunityPost);
router.put("/collections/initialPosts/:postId", uploadCommunityImage, updateCommunityPost);
router.delete("/collections/initialPosts/:postId", deleteCommunityPost);

export default router;