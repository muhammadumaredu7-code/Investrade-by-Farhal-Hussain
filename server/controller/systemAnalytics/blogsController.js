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
    "publishDate",
    "readTime",
    "author",
    "mediaType",
    "mediaUrl",
    "shortDesc",
    "content",
    "likesCount",
    "comments"
]);
const ALLOWED_AUTHOR_FIELDS = new Set(["name", "role", "avatar"]);
const ALLOWED_COMMENT_FIELDS = new Set(["id", "userName", "userAvatar", "date", "comment"]);
const MAX_PAGE_SIZE = 100;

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

const formatPublishDate = () => new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    timeZone: "UTC"
}).format(new Date());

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

    for (const field of ["author", "comments"]) {
        if (payload[field] !== undefined && typeof payload[field] === "string") {
            const parsed = parseMultipartJson(payload[field], field);
            if (parsed.error) return parsed;
            payload[field] = parsed.value;
        }
    }

    const unknownFields = Object.keys(payload).filter((key) => !ALLOWED_BLOG_FIELDS.has(key));
    if (unknownFields.length > 0) {
        return { error: `Unsupported blog field: ${unknownFields.join(", ")}.` };
    }
    if (payload.author !== undefined) {
        if (!isPlainObject(payload.author)) return { error: "author must be a JSON object." };
        const unknownAuthorFields = Object.keys(payload.author).filter((key) => !ALLOWED_AUTHOR_FIELDS.has(key));
        if (unknownAuthorFields.length > 0) {
            return { error: `Unsupported author field: ${unknownAuthorFields.join(", ")}.` };
        }
    }
    if (payload.comments !== undefined) {
        if (!Array.isArray(payload.comments)) return { error: "comments must be an array." };
        for (const [index, comment] of payload.comments.entries()) {
            if (!isPlainObject(comment)) return { error: `comments[${index}] must be a JSON object.` };
            const unknownCommentFields = Object.keys(comment).filter((key) => !ALLOWED_COMMENT_FIELDS.has(key));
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

const findBlog = (blogId) => Blog.findOne({
    $or: [{ id: blogId }, { slug: blogId }]
});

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
                .sort({ createdAt: -1, _id: -1 })
                .skip(skip)
                .limit(pagination.limit)
                .lean(),
            Blog.countDocuments(filter)
        ]);
        return res.status(200).json({
            success: true,
            blogs,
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
        const blog = await findBlog(req.params.blogId).lean();
        if (!blog) return res.status(404).json({ success: false, message: "Blog post not found." });
        return res.status(200).json({ success: true, blog });
    } catch (error) {
        return sendError(res, error, "Unable to load blog post");
    }
};

export const createBlog = async (req, res) => {
    const { payload, error } = getBlogPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (req.file && payload.mediaType !== undefined && payload.mediaType !== "image") {
        return res.status(400).json({ success: false, message: "Uploaded blog media requires mediaType to be image." });
    }
    if (req.file && !matchesImageSignature(req.file)) {
        return res.status(400).json({ success: false, message: "Uploaded blog media is not a valid image file." });
    }
    if (typeof payload.title !== "string" || !payload.title.trim()) {
        return res.status(400).json({ success: false, message: "A blog title must be a non-empty string." });
    }
    if (payload.slug !== undefined && typeof payload.slug !== "string") {
        return res.status(400).json({ success: false, message: "slug must be a string." });
    }
    if (payload.id !== undefined && typeof payload.id !== "string") {
        return res.status(400).json({ success: false, message: "id must be a string." });
    }

    const slug = payload.slug === undefined ? makeSlug(payload.title) : makeSlug(payload.slug);
    if (!slug) {
        return res.status(400).json({ success: false, message: "The title or provided slug must contain letters or numbers." });
    }
    const blogPayload = {
        ...payload,
        ...(req.file ? { mediaType: "image" } : {}),
        id: payload.id?.trim() || randomUUID(),
        slug,
        publishDate: typeof payload.publishDate === "string" && payload.publishDate.trim()
            ? payload.publishDate.trim()
            : payload.publishDate === undefined ? formatPublishDate() : payload.publishDate,
        readTime: typeof payload.readTime === "string" && payload.readTime.trim()
            ? payload.readTime.trim()
            : payload.readTime === undefined && typeof payload.content === "string"
                ? estimateReadTime(payload.content)
                : payload.readTime
    };

    try {
        if (req.file) {
            const uploadedImage = await uploadBlogImage(req.file.buffer);
            blogPayload.mediaUrl = uploadedImage.secure_url;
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
    if (payload.id !== undefined) {
        return res.status(400).json({ success: false, message: "Blog IDs cannot be changed." });
    }
    if (payload.slug !== undefined && typeof payload.slug !== "string") {
        return res.status(400).json({ success: false, message: "slug must be a string." });
    }

    try {
        const blog = await findBlog(req.params.blogId);
        if (!blog) return res.status(404).json({ success: false, message: "Blog post not found." });

        const nextPayload = { ...payload };
        if (payload.title !== undefined && payload.slug === undefined) {
            nextPayload.slug = makeSlug(payload.title);
        } else if (payload.slug !== undefined) {
            nextPayload.slug = makeSlug(payload.slug);
        }
        if (payload.author !== undefined) {
            nextPayload.author = { ...blog.author.toObject(), ...payload.author };
        }
        if (req.file) {
            const uploadedImage = await uploadBlogImage(req.file.buffer);
            nextPayload.mediaType = "image";
            nextPayload.mediaUrl = uploadedImage.secure_url;
        }
        if (
            payload.content !== undefined
            && payload.readTime === undefined
            && blog.readTime === estimateReadTime(blog.content)
        ) {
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
