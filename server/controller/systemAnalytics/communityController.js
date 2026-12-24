import { randomUUID } from "node:crypto";
import cloudinary from "../../config/cloudinary.js";
import User from "../../model/User.js";
import CommunityContent from "../../model/systemAnalytics/communityModal.js";
import CommunityPost from "../../model/systemAnalytics/communityPostModal.js";

const SINGLETON_ID = "site-community";
const COMMUNITY_MEDIA_FOLDER = "investrade/community";
const PAGE_FIELDS = new Set(["badge", "heading", "subheading"]);
const POST_FIELDS = new Set([
    "id",
    "author",
    "category",
    "time",
    "content",
    "image",
    "mediaUrl",
    "mediaType",
    "mediaPublicId",
    "thumbnailUrl",
    "thumbnailPublicId",
    "likesCount",
    "isLiked",
    "comments"
]);
const AUTHOR_FIELDS = new Set(["name", "role", "avatar", "isVerified"]);
const COMMENT_FIELDS = new Set(["id", "userName", "userAvatar", "time", "text"]);
const MAX_PAGE_SIZE = 100;
const MAX_COMMENTS_PER_POST = 1000;
const POST_UNAVAILABLE_MESSAGE = "This post is unavailable due to privacy and policy.";
const COMMENT_UNAVAILABLE_MESSAGE = "This comment is unavailable due to privacy and policy.";
const COMMUNITY_CATEGORIES = new Set([
    "Technical Analysis",
    "PSX Discussion",
    "Forex Signals",
    "General Market"
]);

const isPlainObject = (value) => value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const parseMultipartJson = (value, fieldName) => {
    if (typeof value !== "string") return { value };
    try {
        return { value: JSON.parse(value) };
    } catch {
        return { error: `${fieldName} must contain valid JSON.` };
    }
};

const matchesImageSignature = ({ buffer, mimetype }) => {
    if (mimetype === "image/jpeg") {
        return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (mimetype === "image/png") {
        return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
    if (mimetype === "image/gif") {
        const signature = buffer.subarray(0, 6).toString();
        return signature === "GIF87a" || signature === "GIF89a";
    }
    if (mimetype === "image/webp") {
        return buffer.subarray(0, 4).toString() === "RIFF"
            && buffer.subarray(8, 12).toString() === "WEBP";
    }
    return false;
};

const uploadCommunityImage = (buffer) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
        folder: COMMUNITY_IMAGE_FOLDER,
        resource_type: "image"
    }, (error, result) => {
        if (error) return reject(error);
        if (!result?.secure_url) return reject(new Error("Image upload did not return a secure URL."));
        return resolve(result);
    });
    stream.end(buffer);
});

const sendError = (res, error, operation) => {
    if (["ValidationError", "StrictModeError", "CastError"].includes(error.name)) {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "A community item with that ID already exists." });
    }
    if (error.name === "VersionError") {
        return res.status(409).json({ success: false, message: "Community content changed in another request. Reload it and retry." });
    }

    console.error(`${operation}:`, error);
    return res.status(500).json({ success: false, message: "The community request could not be completed." });
};

const readPagePayload = (req) => {
    const payload = req.body?.communityPage ?? req.body;
    if (!isPlainObject(payload)) return { error: "Request body must be a JSON object." };

    const unknownFields = Object.keys(payload).filter((field) => !PAGE_FIELDS.has(field));
    if (unknownFields.length > 0) {
        return { error: `Unsupported community page field: ${unknownFields.join(", ")}.` };
    }
    if (Object.keys(payload).length === 0) return { error: "At least one community page field is required." };
    return { payload };
};

const readPostPayload = (req) => {
    let payload = req.body?.post ?? req.body;
    if (typeof payload === "string") {
        const parsed = parseMultipartJson(payload, "post");
        if (parsed.error) return parsed;
        payload = parsed.value;
    }
    if (!isPlainObject(payload)) return { error: "Request body must be a JSON object." };
    payload = { ...payload };
    if (payload.image !== undefined) {
        return { error: "Upload the post image as a file using the multipart form-data field named \"image\"." };
    }
    for (const field of ["author", "comments"]) {
        if (payload[field] !== undefined && typeof payload[field] === "string") {
            const parsed = parseMultipartJson(payload[field], field);
            if (parsed.error) return parsed;
            payload[field] = parsed.value;
        }
    }

    const unknownFields = Object.keys(payload).filter((field) => !POST_FIELDS.has(field));
    if (unknownFields.length > 0) {
        return { error: `Unsupported community post field: ${unknownFields.join(", ")}.` };
    }
    if (payload.author !== undefined) {
        if (!isPlainObject(payload.author)) return { error: "author must be a JSON object." };
        const unknownAuthorFields = Object.keys(payload.author).filter((field) => !AUTHOR_FIELDS.has(field));
        if (unknownAuthorFields.length > 0) {
            return { error: `Unsupported author field: ${unknownAuthorFields.join(", ")}.` };
        }
    }
    if (payload.comments !== undefined) {
        if (!Array.isArray(payload.comments)) return { error: "comments must be an array." };
        for (const [index, comment] of payload.comments.entries()) {
            if (!isPlainObject(comment)) return { error: `comments[${index}] must be a JSON object.` };
            const unknownCommentFields = Object.keys(comment).filter((field) => !COMMENT_FIELDS.has(field));
            if (unknownCommentFields.length > 0) {
                return { error: `Unsupported comments[${index}] field: ${unknownCommentFields.join(", ")}.` };
            }
        }
    }
    return { payload: { ...payload } };
};

const getPagination = (query) => {
    const pageValue = query.page === undefined ? "1" : String(query.page);
    const limitValue = query.limit === undefined ? "20" : String(query.limit);
    if (!/^[1-9]\d*$/.test(pageValue) || !/^[1-9]\d*$/.test(limitValue)) return null;

    const page = Number(pageValue);
    const limit = Number(limitValue);
    if (!Number.isSafeInteger(page) || !Number.isSafeInteger(limit) || limit > MAX_PAGE_SIZE) return null;
    return { page, limit };
};

const getPageDocument = () => CommunityContent.findById(SINGLETON_ID);
const findPost = (postId) => CommunityPost.findOne({ id: postId });

const serializePost = (
    post,
    currentUser = null,
    includeModerationDetails = false,
    bannedUserIds = new Set(),
    adminUserIds = new Set()
) => {
    const user = currentUser && typeof currentUser === "object" ? currentUser : null;
    const userId = String(user?._id ?? currentUser ?? "");
    const result = typeof post.toObject === "function" ? post.toObject() : { ...post };
    if (result.author) result.author = { ...result.author };
    result.mediaUrl = result.mediaUrl || result.image || "";
    result.mediaType = result.mediaType || (result.mediaUrl ? "image" : "");
    const likedBy = Array.isArray(result.likedBy) ? result.likedBy.map(String) : [];
    result.likesCount = Math.max(Number(result.likesCount) || 0, likedBy.length);
    result.isLiked = Boolean(userId && likedBy.includes(String(userId)));
    delete result.likedBy;
    if (
        user
        && result.author
        && !result.isUnavailable
        && String(result.author.userId || "") === userId
    ) {
        result.author.name = getCommunityAuthorName(user);
        result.author.avatar = user.image || "";
    }
    if (includeModerationDetails) {
        result.author.isCommunityBanned = bannedUserIds.has(String(result.author.userId || ""));
        result.author.isAdmin = adminUserIds.has(String(result.author.userId || ""));
    } else {
        delete result.moderatedAt;
        delete result.moderatedBy;
        if (result.author) delete result.author.userId;
        if (result.isUnavailable) {
            result.author = { name: "Community Member", role: "", avatar: "", isVerified: false };
            result.content = POST_UNAVAILABLE_MESSAGE;
            result.image = "";
            result.mediaUrl = "";
            result.mediaType = "";
            result.mediaPublicId = "";
            result.thumbnailUrl = "";
            result.thumbnailPublicId = "";
            result.likesCount = 0;
            result.isLiked = false;
            result.comments = [];
            return result;
        }
    }
    result.comments = (result.comments || []).map((comment) => {
        const serializedComment = typeof comment.toObject === "function" ? comment.toObject() : { ...comment };
        if (
            user
            && !serializedComment.isUnavailable
            && String(serializedComment.userId || "") === userId
        ) {
            serializedComment.userName = getCommunityAuthorName(user);
            serializedComment.userAvatar = user.image || "";
        }
        if (includeModerationDetails) {
            serializedComment.isCommunityBanned = bannedUserIds.has(String(serializedComment.userId || ""));
            serializedComment.isAdmin = adminUserIds.has(String(serializedComment.userId || ""));
        } else {
            delete serializedComment.userId;
            delete serializedComment.moderatedAt;
            delete serializedComment.moderatedBy;
            if (serializedComment.isUnavailable) {
                serializedComment.userName = "Community Member";
                serializedComment.userAvatar = "";
                serializedComment.text = COMMENT_UNAVAILABLE_MESSAGE;
            }
        }
        return serializedComment;
    });
    return result;
};

const serializePosts = async (posts, user) => {
    const includeModerationDetails = user?.role === "admin";
    if (!includeModerationDetails) {
        return posts.map((post) => serializePost(post, user));
    }

    const userIds = [...new Set(posts.flatMap((post) => [
        post.author?.userId,
        ...(post.comments || []).map((comment) => comment.userId)
    ]).filter(Boolean).map(String))];
    const bannedUserIds = new Set();
    const adminUserIds = new Set();
    if (userIds.length > 0) {
        const users = await User.find({ _id: { $in: userIds } }).select("_id role communityBannedAt").lean();
        for (const member of users) {
            if (member.communityBannedAt) bannedUserIds.add(String(member._id));
            if (member.role === "admin") adminUserIds.add(String(member._id));
        }
    }
    return posts.map((post) => serializePost(post, user, true, bannedUserIds, adminUserIds));
};

const rejectCommunityBan = (req, res) => {
    if (!req.user?.communityBannedAt) return false;
    res.status(403).json({
        success: false,
        message: "Your account is currently banned from posting, commenting, and reacting in the community."
    });
    return true;
};

const rejectCommunityPublisher = (req, res) => {
    if (["admin", "team_member"].includes(req.user?.role)) return false;
    res.status(403).json({
        success: false,
        message: "Only team members and administrators can publish community posts."
    });
    return true;
};

const getCommunityAuthorName = (user) => (
    user.name?.trim()
    || user.username?.trim()
    || user.email?.trim()
    || "Community Member"
);

const isValidUploadedCommunityMedia = ({ mediaType, mediaUrl, mediaPublicId }) => {
    if (!["image", "video"].includes(mediaType) || typeof mediaUrl !== "string" || typeof mediaPublicId !== "string") {
        return false;
    }

    const config = cloudinary.config();
    const publicIdParts = mediaPublicId.split("/");
    const assetId = publicIdParts[publicIdParts.length - 1];
    const publicIdPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    const hasExpectedFolder = publicIdParts.length === 1
        || (publicIdParts.length === 3 && publicIdParts.slice(0, 2).join("/") === COMMUNITY_MEDIA_FOLDER);
    if (!config.cloud_name || !hasExpectedFolder || !publicIdPattern.test(assetId)) return false;

    try {
        const url = new URL(mediaUrl);
        const escapedCloudName = config.cloud_name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const escapedAssetId = assetId.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const uploadedMediaPath = new RegExp(`^/${escapedCloudName}/${mediaType}/upload/(?:v\\d+/)?(?:${COMMUNITY_MEDIA_FOLDER}/)?${escapedAssetId}\\.[a-z0-9]+$`, "i");
        return url.protocol === "https:"
            && url.hostname === "res.cloudinary.com"
            && !url.username
            && !url.password
            && uploadedMediaPath.test(url.pathname);
    } catch {
        return false;
    }
};

const isSecurePublicMediaUrl = (value) => {
    if (typeof value !== "string" || value.length > 600_000) return false;
    try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.username && !url.password;
    } catch {
        return false;
    }
};

const validateCommunityMediaFields = ({
    mediaUrl,
    mediaType,
    mediaPublicId = "",
    thumbnailUrl = "",
    thumbnailPublicId = ""
}) => {
    if (
        typeof mediaUrl !== "string"
        || (mediaType !== undefined && typeof mediaType !== "string")
        || typeof mediaPublicId !== "string"
        || typeof thumbnailUrl !== "string"
        || typeof thumbnailPublicId !== "string"
    ) {
        return "Media and thumbnail fields must be strings.";
    }
    if (mediaType !== undefined && !["image", "video", "audio", "embed", "link"].includes(mediaType)) {
        return "Choose a supported community media type.";
    }
    if (!mediaUrl) {
        return mediaPublicId || thumbnailUrl || thumbnailPublicId
            ? "A main media URL is required before adding a thumbnail or upload ID."
            : "";
    }
    if (!["image", "video", "audio", "embed", "link"].includes(mediaType)) {
        return "Choose a supported community media type.";
    }
    if (!isSecurePublicMediaUrl(mediaUrl)) return "Post media must use a public HTTPS URL.";
    if (mediaPublicId && !isValidUploadedCommunityMedia({ mediaType, mediaUrl, mediaPublicId })) {
        return "Uploaded media must match its signed Cloudinary URL.";
    }
    if (thumbnailUrl) {
        if (mediaType !== "video") return "A thumbnail can only be added to video posts.";
        if (!isSecurePublicMediaUrl(thumbnailUrl)) return "Post thumbnail must use a public HTTPS URL.";
        if (thumbnailPublicId && !isValidUploadedCommunityMedia({
            mediaType: "image",
            mediaUrl: thumbnailUrl,
            mediaPublicId: thumbnailPublicId
        })) {
            return "Uploaded thumbnails must match their signed Cloudinary URL.";
        }
    } else if (thumbnailPublicId) {
        return "A thumbnail URL is required when a thumbnail upload ID is provided.";
    }
    return "";
};

export const createCommunityMediaUploadSignature = async (req, res) => {
    if (rejectCommunityBan(req, res)) return;
    if (rejectCommunityPublisher(req, res)) return;
    const { mediaType } = req.body || {};
    if (!["image", "video"].includes(mediaType)) {
        return res.status(400).json({ success: false, message: "Choose an image or video to upload." });
    }

    const config = cloudinary.config();
    if (!config.cloud_name || !config.api_key || !config.api_secret) {
        return res.status(503).json({ success: false, message: "Community media uploads are not configured on the server." });
    }

    try {
        const timestamp = Math.floor(Date.now() / 1000);
        const folder = COMMUNITY_MEDIA_FOLDER;
        const publicId = randomUUID();
        const signature = cloudinary.utils.api_sign_request(
            { folder, public_id: publicId, timestamp },
            config.api_secret
        );
        if (!signature) throw new Error("Cloudinary did not sign the community media upload.");

        return res.status(200).json({
            success: true,
            upload: {
                cloudName: config.cloud_name,
                apiKey: config.api_key,
                timestamp,
                folder,
                publicId,
                signature
            }
        });
    } catch (error) {
        return sendError(res, error, "Unable to prepare community media upload");
    }
};

export const getCommunityContent = async (req, res) => {
    try {
        const [communityPage, initialPosts] = await Promise.all([
            getPageDocument().lean(),
            CommunityPost.find().sort({ createdAt: -1, _id: -1 }).lean()
        ]);
        const pageContent = communityPage || new CommunityContent().toObject();
        return res.status(200).json({
            success: true,
            isDefault: !communityPage,
            communityPage: {
                ...pageContent,
                initialPosts: await serializePosts(initialPosts, req.user)
            }
        });
    } catch (error) {
        return sendError(res, error, "Unable to load community content");
    }
};

export const createCommunityContent = async (req, res) => {
    const { payload, error } = readPagePayload(req);
    if (error) return res.status(400).json({ success: false, message: error });

    try {
        const existing = await getPageDocument();
        if (existing) return res.status(409).json({ success: false, message: "Community page content already exists; use PATCH to edit it." });
        const communityPage = await CommunityContent.create({ _id: SINGLETON_ID, ...payload });
        return res.status(201).json({ success: true, message: "Community page content created successfully.", communityPage });
    } catch (error) {
        return sendError(res, error, "Unable to create community content");
    }
};

export const replaceCommunityContent = async (req, res) => {
    const { payload, error } = readPagePayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    const missingFields = [...PAGE_FIELDS].filter((field) => payload[field] === undefined);
    if (missingFields.length > 0) {
        return res.status(400).json({ success: false, message: `PUT requires all page fields: ${missingFields.join(", ")}.` });
    }

    try {
        const communityPage = await getPageDocument();
        if (!communityPage) return res.status(404).json({ success: false, message: "Community page content has not been created yet." });
        communityPage.set(payload);
        await communityPage.save();
        return res.status(200).json({ success: true, message: "Community page content replaced successfully.", communityPage });
    } catch (error) {
        return sendError(res, error, "Unable to replace community content");
    }
};

export const updateCommunityContent = async (req, res) => {
    const { payload, error } = readPagePayload(req);
    if (error) return res.status(400).json({ success: false, message: error });

    try {
        const communityPage = await getPageDocument();
        if (!communityPage) return res.status(404).json({ success: false, message: "Community page content has not been created yet." });
        communityPage.set(payload);
        await communityPage.save();
        return res.status(200).json({ success: true, message: "Community page content updated successfully.", communityPage });
    } catch (error) {
        return sendError(res, error, "Unable to update community content");
    }
};

export const deleteCommunityContent = async (_req, res) => {
    try {
        const communityPage = await CommunityContent.findByIdAndDelete(SINGLETON_ID);
        if (!communityPage) return res.status(404).json({ success: false, message: "Community page content has not been created yet." });
        return res.status(200).json({ success: true, message: "Community page content deleted successfully.", communityPage });
    } catch (error) {
        return sendError(res, error, "Unable to delete community content");
    }
};

export const listCommunityPosts = async (req, res) => {
    const pagination = getPagination(req.query);
    if (!pagination) {
        return res.status(400).json({
            success: false,
            message: `page must be a positive integer and limit must be between 1 and ${MAX_PAGE_SIZE}.`
        });
    }

    const filter = {};
    if (req.query.category !== undefined) {
        if (typeof req.query.category !== "string" || !req.query.category.trim()) {
            return res.status(400).json({ success: false, message: "category must be a non-empty string." });
        }
        filter.category = new RegExp(`^${escapeRegex(req.query.category.trim())}$`, "i");
    }
    if (req.query.q !== undefined) {
        if (typeof req.query.q !== "string" || !req.query.q.trim() || req.query.q.trim().length > 100) {
            return res.status(400).json({ success: false, message: "q must be a non-empty search string of 100 characters or fewer." });
        }
        filter.content = new RegExp(escapeRegex(req.query.q.trim()), "i");
    }

    try {
        const skip = (pagination.page - 1) * pagination.limit;
        const [initialPosts, total] = await Promise.all([
            CommunityPost.find(filter)
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(pagination.limit)
                .lean(),
            CommunityPost.countDocuments(filter)
        ]);
        return res.status(200).json({
            success: true,
            initialPosts: await serializePosts(initialPosts, req.user),
            pagination: { page: pagination.page, limit: pagination.limit, total, pages: Math.ceil(total / pagination.limit) }
        });
    } catch (error) {
        return sendError(res, error, "Unable to list community posts");
    }
};

export const getCommunityPost = async (req, res) => {
    try {
        const post = await findPost(req.params.postId).lean();
        if (!post) return res.status(404).json({ success: false, message: "Community post not found." });
        const [serializedPost] = await serializePosts([post], req.user);
        return res.status(200).json({ success: true, post: serializedPost });
    } catch (error) {
        return sendError(res, error, "Unable to load community post");
    }
};

export const createPublicCommunityPost = async (req, res) => {
    if (rejectCommunityBan(req, res)) return;
    if (rejectCommunityPublisher(req, res)) return;
    const allowedFields = new Set([
        "category",
        "content",
        "image",
        "mediaUrl",
        "mediaType",
        "mediaPublicId",
        "thumbnailUrl",
        "thumbnailPublicId"
    ]);
    const body = req.body;
    if (!isPlainObject(body)) {
        return res.status(400).json({ success: false, message: "Request body must be a JSON object." });
    }
    const unknownFields = Object.keys(body).filter((field) => !allowedFields.has(field));
    if (unknownFields.length > 0) {
        return res.status(400).json({ success: false, message: `Unsupported community post field: ${unknownFields.join(", ")}.` });
    }
    if (typeof body.content !== "string" || !body.content.trim()) {
        return res.status(400).json({ success: false, message: "Write your post before publishing." });
    }
    if (typeof body.category !== "string" || !body.category.trim()) {
        return res.status(400).json({ success: false, message: "Choose a community post category." });
    }
    if (!COMMUNITY_CATEGORIES.has(body.category.trim())) {
        return res.status(400).json({ success: false, message: "Choose a supported community post category." });
    }
    const legacyImageUrl = typeof body.image === "string" ? body.image.trim() : "";
    if (body.image !== undefined && typeof body.image !== "string") {
        return res.status(400).json({ success: false, message: "Post image must be a secure HTTPS URL." });
    }
    if (legacyImageUrl) {
        try {
            const imageUrl = new URL(legacyImageUrl);
            if (imageUrl.protocol !== "https:" || imageUrl.username || imageUrl.password) {
                return res.status(400).json({ success: false, message: "Post image must be a secure HTTPS URL." });
            }
        } catch {
            return res.status(400).json({ success: false, message: "Post image must be a secure HTTPS URL." });
        }
    }
    const mediaUrl = body.mediaUrl === undefined
        ? ""
        : typeof body.mediaUrl === "string" ? body.mediaUrl.trim() : null;
    const thumbnailUrl = body.thumbnailUrl === undefined
        ? ""
        : typeof body.thumbnailUrl === "string" ? body.thumbnailUrl.trim() : null;
    const mediaError = body.mediaUrl !== undefined
        ? mediaUrl === null || thumbnailUrl === null
            ? "Media and thumbnail fields must be strings."
            : validateCommunityMediaFields({
            mediaUrl,
            mediaType: body.mediaType,
            mediaPublicId: body.mediaPublicId,
            thumbnailUrl,
            thumbnailPublicId: body.thumbnailPublicId
        })
        : body.mediaType !== undefined
            || body.mediaPublicId !== undefined
            || body.thumbnailUrl !== undefined
            || body.thumbnailPublicId !== undefined
            ? "Media and thumbnail URLs must be provided with the post media."
            : "";
    if (mediaError) {
        return res.status(400).json({ success: false, message: mediaError });
    }

    try {
        const post = await CommunityPost.create({
            id: randomUUID(),
            author: {
                userId: String(req.user._id),
                name: getCommunityAuthorName(req.user),
                role: req.user.role === "admin" ? "Admin" : "Team Member",
                avatar: req.user.image || "",
                isVerified: false
            },
            category: body.category.trim(),
            content: body.content.trim(),
            image: legacyImageUrl,
            ...(mediaUrl ? {
                mediaUrl,
                mediaType: body.mediaType,
                mediaPublicId: body.mediaPublicId || "",
                thumbnailUrl,
                thumbnailPublicId: body.thumbnailPublicId || ""
            } : {}),
            likesCount: 0,
            likedBy: [],
            comments: []
        });
        return res.status(201).json({
            success: true,
            message: "Community post published successfully.",
            post: serializePost(post, req.user)
        });
    } catch (error) {
        return sendError(res, error, "Unable to create community post");
    }
};

export const setCommunityPostLike = async (req, res) => {
    if (rejectCommunityBan(req, res)) return;
    if (typeof req.body?.liked !== "boolean") {
        return res.status(400).json({ success: false, message: "Choose whether to like or unlike this post." });
    }
    const userId = String(req.user._id);
    const shouldLike = req.body.liked;
    const filter = {
        id: req.params.postId,
        isUnavailable: { $ne: true },
        likedBy: shouldLike ? { $ne: userId } : userId
    };
    const update = shouldLike
        ? { $addToSet: { likedBy: userId }, $inc: { likesCount: 1 } }
        : { $pull: { likedBy: userId }, $inc: { likesCount: -1 } };

    try {
        let post = await CommunityPost.findOneAndUpdate(filter, update, {
            new: true,
            runValidators: true
        });
        if (!post) post = await findPost(req.params.postId);
        if (!post) return res.status(404).json({ success: false, message: "Community post not found." });
        if (post.isUnavailable) {
            return res.status(410).json({ success: false, message: "This post is unavailable due to privacy and policy." });
        }
        return res.status(200).json({
            success: true,
            post: serializePost(post, req.user)
        });
    } catch (error) {
        return sendError(res, error, "Unable to update community post like");
    }
};

export const addCommunityPostComment = async (req, res) => {
    if (rejectCommunityBan(req, res)) return;
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    if (!text) {
        return res.status(400).json({ success: false, message: "Write a comment before posting." });
    }
    if (text.length > 5000) {
        return res.status(400).json({ success: false, message: "Comments must be 5,000 characters or fewer." });
    }

    try {
        const post = await findPost(req.params.postId);
        if (!post) return res.status(404).json({ success: false, message: "Community post not found." });
        if (post.isUnavailable) {
            return res.status(410).json({ success: false, message: "This post is unavailable due to privacy and policy." });
        }
        if (post.comments.length >= MAX_COMMENTS_PER_POST) {
            return res.status(409).json({ success: false, message: "This post has reached its comment limit." });
        }

        const createdAt = new Date();
        post.comments.push({
            id: randomUUID(),
            userId: String(req.user._id),
            userName: getCommunityAuthorName(req.user),
            userAvatar: req.user.image || "",
            time: "Just now",
            date: createdAt,
            text
        });
        await post.save();
        return res.status(201).json({
            success: true,
            message: "Comment posted.",
            post: serializePost(post, req.user)
        });
    } catch (error) {
        return sendError(res, error, "Unable to add community post comment");
    }
};

export const createCommunityPost = async (req, res) => {
    const { payload, error } = readPostPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (!req.file) {
        return res.status(400).json({ success: false, message: "A post image is required. Upload an image file in the multipart form-data field named \"image\"." });
    }
    if (!matchesImageSignature(req.file)) {
        return res.status(400).json({ success: false, message: "Uploaded post image is not a valid image file." });
    }
    if (payload.id !== undefined && typeof payload.id !== "string") {
        return res.status(400).json({ success: false, message: "Post id must be a string." });
    }

    try {
        const uploadedImage = await uploadCommunityImage(req.file.buffer);
        const post = await CommunityPost.create({
            ...payload,
            image: uploadedImage.secure_url,
            id: payload.id?.trim() || randomUUID()
        });
        return res.status(201).json({ success: true, message: "Community post created successfully.", post });
    } catch (error) {
        return sendError(res, error, "Unable to create community post");
    }
};

export const updateCommunityPost = async (req, res) => {
    const { payload, error } = readPostPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (req.file && !matchesImageSignature(req.file)) {
        return res.status(400).json({ success: false, message: "Uploaded post image is not a valid image file." });
    }
    const hasMediaFields = ["mediaUrl", "mediaType", "mediaPublicId", "thumbnailUrl", "thumbnailPublicId"]
        .some((field) => payload[field] !== undefined);
    if (hasMediaFields) {
        if (payload.mediaUrl === undefined) {
            return res.status(400).json({ success: false, message: "Provide the media URL when updating post media." });
        }
        const mediaUrl = typeof payload.mediaUrl === "string" ? payload.mediaUrl.trim() : null;
        const thumbnailUrl = payload.thumbnailUrl === undefined
            ? ""
            : typeof payload.thumbnailUrl === "string" ? payload.thumbnailUrl.trim() : null;
        const mediaError = mediaUrl === null || thumbnailUrl === null
            ? "Media and thumbnail fields must be strings."
            : validateCommunityMediaFields({
                mediaUrl,
                mediaType: payload.mediaType,
                mediaPublicId: payload.mediaPublicId,
                thumbnailUrl,
                thumbnailPublicId: payload.thumbnailPublicId
            });
        if (mediaError) return res.status(400).json({ success: false, message: mediaError });
    }
    if (Object.keys(payload).length === 0 && !req.file) {
        return res.status(400).json({ success: false, message: "Provide at least one post field to update." });
    }
    if (payload.id !== undefined) {
        return res.status(400).json({ success: false, message: "Post IDs cannot be changed." });
    }

    try {
        const post = await findPost(req.params.postId);
        if (!post) return res.status(404).json({ success: false, message: "Community post not found." });
        const nextPayload = { ...payload };
        if (payload.author !== undefined) {
            nextPayload.author = { ...post.author.toObject(), ...payload.author };
        }
        if (payload.mediaUrl !== undefined) {
            const mediaUrl = payload.mediaUrl.trim();
            nextPayload.image = "";
            nextPayload.mediaUrl = mediaUrl;
            nextPayload.mediaType = mediaUrl ? payload.mediaType : "image";
            nextPayload.mediaPublicId = mediaUrl ? payload.mediaPublicId : "";
            nextPayload.thumbnailUrl = mediaUrl ? payload.thumbnailUrl || "" : "";
            nextPayload.thumbnailPublicId = mediaUrl ? payload.thumbnailPublicId || "" : "";
        }
        if (req.file) {
            const uploadedImage = await uploadCommunityImage(req.file.buffer);
            nextPayload.image = uploadedImage.secure_url;
            nextPayload.mediaUrl = "";
            nextPayload.mediaType = "image";
            nextPayload.mediaPublicId = "";
        }
        post.set(nextPayload);
        await post.save();
        return res.status(200).json({ success: true, message: "Community post updated successfully.", post: serializePost(post, req.user) });
    } catch (error) {
        return sendError(res, error, "Unable to update community post");
    }
};

export const deleteCommunityPost = async (req, res) => {
    try {
        const post = await findPost(req.params.postId);
        if (!post) return res.status(404).json({ success: false, message: "Community post not found." });
        await post.deleteOne();
        return res.status(200).json({ success: true, message: "Community post deleted successfully.", post });
    } catch (error) {
        return sendError(res, error, "Unable to delete community post");
    }
};

export const moderateCommunityPost = async (req, res) => {
    if (typeof req.body?.unavailable !== "boolean") {
        return res.status(400).json({ success: false, message: "Choose whether the post should be hidden or restored." });
    }

    try {
        const post = await findPost(req.params.postId);
        if (!post) return res.status(404).json({ success: false, message: "Community post not found." });

        post.isUnavailable = req.body.unavailable;
        post.moderatedAt = req.body.unavailable ? new Date() : null;
        post.moderatedBy = req.body.unavailable ? String(req.user._id) : "";
        await post.save();
        return res.status(200).json({
            success: true,
            message: req.body.unavailable ? "Post hidden from the community feed." : "Post restored to the community feed.",
            unavailable: post.isUnavailable
        });
    } catch (error) {
        return sendError(res, error, "Unable to moderate community post");
    }
};

export const moderateCommunityComment = async (req, res) => {
    if (typeof req.body?.unavailable !== "boolean") {
        return res.status(400).json({ success: false, message: "Choose whether the comment should be hidden or restored." });
    }

    try {
        const post = await findPost(req.params.postId);
        if (!post) return res.status(404).json({ success: false, message: "Community post not found." });
        const comment = post.comments.find(({ id }) => id === req.params.commentId);
        if (!comment) return res.status(404).json({ success: false, message: "Community comment not found." });

        comment.isUnavailable = req.body.unavailable;
        comment.moderatedAt = req.body.unavailable ? new Date() : null;
        comment.moderatedBy = req.body.unavailable ? String(req.user._id) : "";
        await post.save();
        return res.status(200).json({
            success: true,
            message: req.body.unavailable ? "Comment hidden from the community feed." : "Comment restored to the community feed.",
            unavailable: comment.isUnavailable
        });
    } catch (error) {
        return sendError(res, error, "Unable to moderate community comment");
    }
};

export const moderateCommunityMember = async (req, res) => {
    if (typeof req.body?.banned !== "boolean") {
        return res.status(400).json({ success: false, message: "Choose whether the member should be banned or unbanned." });
    }
    if (String(req.params.userId) === String(req.user._id)) {
        return res.status(400).json({ success: false, message: "Admins cannot ban their own account." });
    }

    try {
        const member = await User.findById(req.params.userId);
        if (!member) return res.status(404).json({ success: false, message: "Community member not found." });
        if (member.role === "admin") {
            return res.status(403).json({ success: false, message: "Admin accounts cannot be banned from the community." });
        }

        member.communityBannedAt = req.body.banned ? (member.communityBannedAt || new Date()) : null;
        member.communityBannedBy = req.body.banned ? String(req.user._id) : "";
        await member.save();
        return res.status(200).json({
            success: true,
            message: req.body.banned ? "Member banned from community posting and interactions." : "Member can participate in the community again.",
            banned: Boolean(member.communityBannedAt)
        });
    } catch (error) {
        return sendError(res, error, "Unable to update community member access");
    }
};