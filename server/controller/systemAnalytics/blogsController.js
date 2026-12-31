import { randomUUID } from "node:crypto";
import cloudinary from "../../config/cloudinary.js";
import Blog from "../../model/systemAnalytics/blogsModal.js";

const BLOG_MEDIA_FOLDER = "investrade/blogs";
const ALLOWED_BLOG_FIELDS = new Set([
    "id",
    "slug",
    "title",
    "category",
    "badge",
    "mediaType",
    "mediaUrl",
    "mediaPublicId",
    "thumbnailUrl",
    "thumbnailPublicId",
    "shortDesc",
    "content"
]);
const MAX_PAGE_SIZE = 100;
const MAX_COMMENTS_PER_BLOG = 1000;

const isPlainObject = (value) => value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const makeSlug = (value) => value
    .normalize("NFKD")
    .toLowerCase()
    .trim()
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const getBlogAuthor = (user) => ({
    userId: String(user._id),
    name: user.name?.trim() || user.username?.trim() || user.email?.trim() || "Investrade Admin",
    role: user.role === "admin" ? "Admin" : "Investrade Author",
    avatar: user.image || ""
});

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

const uploadBlogImage = (buffer) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
        folder: BLOG_MEDIA_FOLDER,
        resource_type: "image"
    }, (error, result) => {
        if (error) return reject(error);
        if (!result?.secure_url) return reject(new Error("Image upload did not return a secure URL."));
        return resolve(result);
    });
    stream.end(buffer);
});

const estimateReadTime = (content) => {
    const wordCount = content.trim().split(/\s+/).filter(Boolean).length;
    return `${Math.max(1, Math.ceil(wordCount / 200))} min read`;
};

const formatPublishDate = (date = new Date()) => new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC"
}).format(date);

const isAllowedVideoUrl = (value) => {
    try {
        const url = new URL(value);
        if (url.protocol !== "https:" || url.username || url.password) return false;
        if (
            (url.hostname === "www.youtube.com" || url.hostname === "youtube.com")
            && /^\/embed\/[A-Za-z0-9_-]+$/.test(url.pathname)
        ) return true;
        if (
            (url.hostname === "www.youtube-nocookie.com" || url.hostname === "youtube-nocookie.com")
            && /^\/embed\/[A-Za-z0-9_-]+$/.test(url.pathname)
        ) return true;
        if (url.hostname === "player.vimeo.com" && /^\/video\/\d+$/.test(url.pathname)) return true;
        return /\.(?:mp4|webm|mov|m4v|ogv|m3u8)$/i.test(url.pathname);
    } catch {
        return false;
    }
};

const isSecureUrl = (value) => {
    try {
        const url = new URL(value);
        return url.protocol === "https:" && !url.username && !url.password;
    } catch {
        return false;
    }
};

const isAllowedAudioUrl = (value) => {
    if (!isSecureUrl(value)) return false;
    try {
        return /\.(?:mp3|m4a|wav|aac|flac|ogg|oga)$/i.test(new URL(value).pathname);
    } catch {
        return false;
    }
};

const isAllowedBlogMediaUrl = (value, mediaType) => {
    if (mediaType === "image") {
        return /^data:image\/(?:jpeg|png|webp|gif);base64,[A-Za-z0-9+/]+=*$/i.test(value)
            || isSecureUrl(value);
    }
    if (mediaType === "video") return isAllowedVideoUrl(value);
    if (mediaType === "audio") return isAllowedAudioUrl(value);
    if (mediaType === "link") return isSecureUrl(value);
    return false;
};

const normalizeBlogVideoUrl = (value) => {
    try {
        const url = new URL(value);
        if (url.protocol !== "https:") return value;
        if (url.hostname === "youtu.be") {
            const videoId = url.pathname.slice(1);
            return /^[A-Za-z0-9_-]+$/.test(videoId) ? `https://www.youtube.com/embed/${videoId}` : value;
        }
        if (url.hostname === "www.youtube.com" || url.hostname === "youtube.com") {
            const videoId = url.searchParams.get("v")
                || url.pathname.match(/^\/(?:embed|shorts|live)\/([A-Za-z0-9_-]+)$/)?.[1];
            return videoId && /^[A-Za-z0-9_-]+$/.test(videoId)
                ? `https://www.youtube.com/embed/${videoId}`
                : value;
        }
        if (url.hostname === "vimeo.com" || url.hostname === "www.vimeo.com") {
            const videoId = url.pathname.match(/^\/(\d+)\/?$/)?.[1];
            return videoId ? `https://player.vimeo.com/video/${videoId}` : value;
        }
        return value;
    } catch {
        return value;
    }
};

const sendError = (res, error, operation) => {
    if (error.name === "ValidationError" || error.name === "StrictModeError" || error.name === "CastError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "A blog post with that ID or slug already exists." });
    }
    if (error.name === "VersionError") {
        return res.status(409).json({ success: false, message: "This blog was changed by another request. Reload it and retry." });
    }

    console.error(`${operation}:`, error);
    return res.status(500).json({ success: false, message: "The blog request could not be completed." });
};

const getBlogPayload = (req) => {
    let payload = req.body?.blog ?? req.body;
    if (typeof payload === "string") {
        const parsed = parseMultipartJson(payload, "blog");
        if (parsed.error) return parsed;
        payload = parsed.value;
    }
    if (!isPlainObject(payload)) return { error: "Request body must be a JSON object." };
    payload = { ...payload };

    const unknownFields = Object.keys(payload).filter((key) => !ALLOWED_BLOG_FIELDS.has(key));
    if (unknownFields.length > 0) {
        return { error: `Unsupported blog field: ${unknownFields.join(", ")}.` };
    }
    for (const field of ["mediaType", "mediaUrl", "mediaPublicId", "thumbnailUrl", "thumbnailPublicId"]) {
        if (payload[field] !== undefined && typeof payload[field] !== "string") {
            return { error: `${field} must be a string.` };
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

const findBlog = (blogId) => Blog.findOne({
    $or: [{ id: blogId }, { slug: blogId }]
});

const serializeBlog = (blog, userId = "") => {
    const result = typeof blog.toObject === "function" ? blog.toObject() : { ...blog };
    if (result.author) delete result.author.userId;
    if (result.createdAt) result.publishDate = formatPublishDate(new Date(result.createdAt));
    const likedBy = Array.isArray(result.likedBy) ? result.likedBy.map(String) : [];
    result.likesCount = Math.max(Number(result.likesCount) || 0, likedBy.length);
    result.isLiked = Boolean(userId && likedBy.includes(String(userId)));
    delete result.likedBy;
    result.comments = (result.comments || []).map((comment) => {
        const serializedComment = typeof comment.toObject === "function" ? comment.toObject() : { ...comment };
        delete serializedComment.userId;
        return serializedComment;
    });
    return result;
};

const getBlogUserName = (user) => (
    user.name?.trim()
    || user.username?.trim()
    || user.email?.trim()
    || "Investrade Member"
);

export const listBlogs = async (req, res) => {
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
    if (req.query.mediaType !== undefined) {
        if (!["image", "video"].includes(req.query.mediaType)) {
            return res.status(400).json({ success: false, message: "mediaType must be image or video." });
        }
        filter.mediaType = req.query.mediaType;
    }
    if (req.query.q !== undefined) {
        if (typeof req.query.q !== "string" || !req.query.q.trim() || req.query.q.trim().length > 100) {
            return res.status(400).json({ success: false, message: "q must be a non-empty search string of 100 characters or fewer." });
        }
        const search = new RegExp(escapeRegex(req.query.q.trim()), "i");
        filter.$or = [
            { title: search },
            { category: search },
            { shortDesc: search },
            { content: search },
            { "author.name": search }
        ];
    }

    try {
        const skip = (pagination.page - 1) * pagination.limit;
        const [blogs, total] = await Promise.all([
            Blog.find(filter)
                .select("+likedBy")
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(pagination.limit)
                .lean(),
            Blog.countDocuments(filter)
        ]);
        return res.status(200).json({
            success: true,
            blogs: blogs.map((blog) => serializeBlog(blog, req.user?._id)),
            pagination: {
                page: pagination.page,
                limit: pagination.limit,
                total,
                pages: Math.ceil(total / pagination.limit)
            }
        });
    } catch (error) {
        return sendError(res, error, "Unable to list blog posts");
    }
};

export const getBlogById = async (req, res) => {
    try {
        const blog = await findBlog(req.params.blogId).select("+likedBy").lean();
        if (!blog) return res.status(404).json({ success: false, message: "Blog post not found." });
        return res.status(200).json({ success: true, blog: serializeBlog(blog, req.user?._id) });
    } catch (error) {
        return sendError(res, error, "Unable to load blog post");
    }
};

export const setBlogLike = async (req, res) => {
    if (typeof req.body?.liked !== "boolean") {
        return res.status(400).json({ success: false, message: "Choose whether to like or unlike this blog." });
    }

    try {
        const blog = await findBlog(req.params.blogId).select("+likedBy");
        if (!blog) return res.status(404).json({ success: false, message: "Blog post not found." });

        const userId = String(req.user._id);
        const likedBy = Array.isArray(blog.likedBy) ? blog.likedBy.map(String) : [];
        const isLiked = likedBy.includes(userId);
        if (req.body.liked && !isLiked) {
            blog.likedBy.push(userId);
            blog.likesCount = (Number(blog.likesCount) || 0) + 1;
            await blog.save();
        } else if (!req.body.liked && isLiked) {
            blog.likedBy = blog.likedBy.filter((likedUserId) => String(likedUserId) !== userId);
            blog.likesCount = Math.max(0, (Number(blog.likesCount) || 0) - 1);
            await blog.save();
        }

        return res.status(200).json({ success: true, blog: serializeBlog(blog, userId) });
    } catch (error) {
        return sendError(res, error, "Unable to update blog like");
    }
};

export const addBlogComment = async (req, res) => {
    const comment = typeof req.body?.comment === "string" ? req.body.comment.trim() : "";
    if (!comment) {
        return res.status(400).json({ success: false, message: "Write a comment before posting." });
    }
    if (comment.length > 5000) {
        return res.status(400).json({ success: false, message: "Comments must be 5,000 characters or fewer." });
    }

    try {
        const blog = await findBlog(req.params.blogId).select("+likedBy");
        if (!blog) return res.status(404).json({ success: false, message: "Blog post not found." });
        if (blog.comments.length >= MAX_COMMENTS_PER_BLOG) {
            return res.status(409).json({ success: false, message: "This blog has reached its comment limit." });
        }

        blog.comments.push({
            id: randomUUID(),
            userId: String(req.user._id),
            userName: getBlogUserName(req.user),
            userAvatar: req.user.image || "",
            date: formatPublishDate(),
            comment
        });
        await blog.save();
        return res.status(201).json({
            success: true,
            message: "Comment posted.",
            blog: serializeBlog(blog, req.user._id)
        });
    } catch (error) {
        return sendError(res, error, "Unable to add blog comment");
    }
};

export const createBlogMediaUploadSignature = async (_req, res) => {
    const config = cloudinary.config();
    if (!config.cloud_name || !config.api_key || !config.api_secret) {
        return res.status(503).json({ success: false, message: "Blog media uploads are not configured on the server." });
    }

    try {
        const timestamp = Math.floor(Date.now() / 1000);
        const folder = BLOG_MEDIA_FOLDER;
        const publicId = randomUUID();
        const signature = cloudinary.utils.api_sign_request(
            { folder, public_id: publicId, timestamp },
            config.api_secret
        );
        if (!signature) throw new Error("Cloudinary did not sign the blog media upload.");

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
        return sendError(res, error, "Unable to prepare blog media upload");
    }
};

export const createBlog = async (req, res) => {
    const { payload, error } = getBlogPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (payload.mediaType === "video") payload.mediaUrl = normalizeBlogVideoUrl(payload.mediaUrl);
    if (req.file && payload.mediaType !== undefined && payload.mediaType !== "image") {
        return res.status(400).json({ success: false, message: "Uploaded blog media requires mediaType to be image." });
    }
    if (req.file && !matchesImageSignature(req.file)) {
        return res.status(400).json({ success: false, message: "Uploaded blog media is not a valid image file." });
    }
    if (!req.file && !["image", "video", "audio", "link"].includes(payload.mediaType)) {
        return res.status(400).json({ success: false, message: "Choose a supported blog media type." });
    }
    if (!req.file && !isAllowedBlogMediaUrl(payload.mediaUrl, payload.mediaType)) {
        return res.status(400).json({ success: false, message: "Use a secure URL that matches the selected image, video, audio, or external-link media type." });
    }
    if (typeof payload.title !== "string" || !payload.title.trim()) {
        return res.status(400).json({ success: false, message: "A blog title must be a non-empty string." });
    }
    if (typeof payload.content !== "string" || !payload.content.trim()) {
        return res.status(400).json({ success: false, message: "Blog article content must be a non-empty string." });
    }
    if (payload.thumbnailUrl && payload.mediaType !== "video") {
        return res.status(400).json({ success: false, message: "A thumbnail can only be added to a video blog." });
    }
    if (payload.thumbnailPublicId && !payload.thumbnailUrl) {
        return res.status(400).json({ success: false, message: "A thumbnail upload must include its image URL." });
    }
    if (payload.slug !== undefined && typeof payload.slug !== "string") {
        return res.status(400).json({ success: false, message: "slug must be a string." });
    }
    if (payload.id !== undefined && typeof payload.id !== "string") {
        return res.status(400).json({ success: false, message: "id must be a string." });
    }

    const slug = makeSlug(payload.slug?.trim() || payload.title);
    if (!slug) {
        return res.status(400).json({ success: false, message: "The title or provided slug must contain letters or numbers." });
    }
    const createdAt = new Date();
    const blogPayload = {
        ...payload,
        ...(req.file ? { mediaType: "image" } : {}),
        id: payload.id?.trim() || randomUUID(),
        slug,
        author: getBlogAuthor(req.user),
        createdAt,
        publishDate: formatPublishDate(createdAt),
        readTime: estimateReadTime(payload.content),
        thumbnailUrl: payload.thumbnailUrl?.trim() || "",
        thumbnailPublicId: payload.thumbnailPublicId?.trim() || "",
        likesCount: 0,
        comments: [],
        likedBy: []
    };

    try {
        if (req.file) {
            const uploadedImage = await uploadBlogImage(req.file.buffer);
            blogPayload.mediaUrl = uploadedImage.secure_url;
            blogPayload.mediaPublicId = uploadedImage.public_id;
        }
        const blog = await Blog.create(blogPayload);
        return res.status(201).json({ success: true, message: "Blog post created successfully.", blog });
    } catch (error) {
        return sendError(res, error, "Unable to create blog post");
    }
};

export const updateBlog = async (req, res) => {
    const { payload, error } = getBlogPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (req.file && payload.mediaType !== undefined && payload.mediaType !== "image") {
        return res.status(400).json({ success: false, message: "Uploaded blog media requires mediaType to be image." });
    }
    if (req.file && !matchesImageSignature(req.file)) {
        return res.status(400).json({ success: false, message: "Uploaded blog media is not a valid image file." });
    }
    if (Object.keys(payload).length === 0 && !req.file) {
        return res.status(400).json({ success: false, message: "Provide at least one blog field to update." });
    }
    if (payload.title !== undefined && (typeof payload.title !== "string" || !payload.title.trim())) {
        return res.status(400).json({ success: false, message: "Blog title cannot be empty." });
    }
    if (payload.content !== undefined && (typeof payload.content !== "string" || !payload.content.trim())) {
        return res.status(400).json({ success: false, message: "Blog article content cannot be empty." });
    }
    if (payload.id !== undefined) {
        return res.status(400).json({ success: false, message: "Blog IDs cannot be changed." });
    }
    if (payload.slug !== undefined && typeof payload.slug !== "string") {
        return res.status(400).json({ success: false, message: "slug must be a string." });
    }
    if (payload.mediaType !== undefined && !["image", "video", "audio", "link"].includes(payload.mediaType)) {
        return res.status(400).json({ success: false, message: "Choose a supported blog media type." });
    }

    try {
        const blog = await findBlog(req.params.blogId);
        if (!blog) return res.status(404).json({ success: false, message: "Blog post not found." });

        const nextPayload = { ...payload };
        if (nextPayload.mediaType === "video" && nextPayload.mediaUrl !== undefined) {
            nextPayload.mediaUrl = normalizeBlogVideoUrl(nextPayload.mediaUrl);
        }
        const nextMediaType = nextPayload.mediaType || blog.mediaType;
        const nextMediaUrl = nextPayload.mediaUrl ?? blog.mediaUrl;
        if (!req.file && !isAllowedBlogMediaUrl(nextMediaUrl, nextMediaType)) {
            return res.status(400).json({ success: false, message: "Use a secure URL that matches the selected image, video, audio, or external-link media type." });
        }
        const nextThumbnailUrl = nextPayload.thumbnailUrl ?? blog.thumbnailUrl ?? "";
        const nextThumbnailPublicId = nextPayload.thumbnailPublicId ?? blog.thumbnailPublicId ?? "";
        if (nextThumbnailUrl && nextMediaType !== "video") {
            return res.status(400).json({ success: false, message: "A thumbnail can only be added to a video blog." });
        }
        if (nextThumbnailPublicId && !nextThumbnailUrl) {
            return res.status(400).json({ success: false, message: "A thumbnail upload must include its image URL." });
        }
        if (payload.title !== undefined || payload.slug !== undefined) {
            nextPayload.slug = makeSlug(payload.slug?.trim() || payload.title || blog.title);
        }
        if (req.file) {
            const uploadedImage = await uploadBlogImage(req.file.buffer);
            nextPayload.mediaType = "image";
            nextPayload.mediaUrl = uploadedImage.secure_url;
            nextPayload.mediaPublicId = uploadedImage.public_id;
        }
        if (payload.content !== undefined) {
            nextPayload.readTime = estimateReadTime(payload.content);
        }

        blog.set(nextPayload);
        await blog.save();
        return res.status(200).json({ success: true, message: "Blog post updated successfully.", blog });
    } catch (error) {
        return sendError(res, error, "Unable to update blog post");
    }
};

export const deleteBlog = async (req, res) => {
    try {
        const blog = await findBlog(req.params.blogId);
        if (!blog) return res.status(404).json({ success: false, message: "Blog post not found." });
        await blog.deleteOne();
        return res.status(200).json({
            success: true,
            message: "Blog post deleted successfully.",
            blog
        });
    } catch (error) {
        return sendError(res, error, "Unable to delete blog post");
    }
};
