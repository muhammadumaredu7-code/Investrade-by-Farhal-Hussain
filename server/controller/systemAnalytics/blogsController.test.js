import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import cloudinary from "../../config/cloudinary.js";
import Blog from "../../model/systemAnalytics/blogsModal.js";
import {
    addBlogComment,
    createBlogMediaUploadSignature,
    createBlog,
    listBlogs,
    setBlogLike,
    updateBlog
} from "./blogsController.js";

const originalMethods = new Map();

const replaceMethod = (method, implementation) => {
    if (!originalMethods.has(method)) {
        originalMethods.set(method, Object.getOwnPropertyDescriptor(Blog, method));
    }
    Blog[method] = implementation;
};

const restoreMethods = () => {
    for (const [method, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(Blog, method, descriptor);
        else delete Blog[method];
    }
    originalMethods.clear();
};

const createResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    }
});

const mockBlog = (overrides = {}) => ({
    id: "blog-1",
    slug: "market-outlook",
    title: "Market outlook",
    category: "Investing",
    mediaType: "image",
    mediaUrl: "https://example.com/cover.jpg",
    mediaPublicId: "",
    publishDate: "Jan 01, 2025",
    readTime: "1 min read",
    author: { name: "Original Author", role: "Admin", avatar: "" },
    content: "Original article.",
    createdAt: new Date("2025-01-01T00:00:00.000Z"),
    likesCount: 3,
    likedBy: ["member-2"],
    comments: [],
    async save() { return this; },
    set(value) { Object.assign(this, value); },
    toObject() {
        return {
            id: this.id,
            slug: this.slug,
            title: this.title,
            createdAt: this.createdAt,
            publishDate: this.publishDate,
            readTime: this.readTime,
            author: this.author,
            likesCount: this.likesCount,
            likedBy: this.likedBy,
            comments: this.comments.map((comment) => ({ ...comment }))
        };
    },
    ...overrides
});

afterEach(restoreMethods);

test("blog listing returns public fields and member-specific like state", async () => {
    replaceMethod("find", () => ({
        select() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => [mockBlog().toObject()]
    }));
    replaceMethod("countDocuments", async () => 1);

    const response = createResponse();
    await listBlogs({
        query: { page: "1", limit: "20" },
        user: { _id: "member-2" }
    }, response);

    const [blog] = response.body.blogs;
    assert.equal(response.statusCode, 200);
    assert.equal(blog.isLiked, true);
    assert.equal(blog.likesCount, 3);
    assert.equal(blog.publishDate, "Jan 01, 2025");
    assert.equal("likedBy" in blog, false);
});

test("blog likes are persisted idempotently per signed-in member", async () => {
    const blog = mockBlog();
    replaceMethod("findOne", () => ({
        select: async () => blog
    }));

    const likeResponse = createResponse();
    await setBlogLike({
        params: { blogId: "market-outlook" },
        user: { _id: "member-1" },
        body: { liked: true }
    }, likeResponse);
    assert.equal(likeResponse.statusCode, 200);
    assert.equal(blog.likesCount, 4);
    assert.deepEqual(blog.likedBy, ["member-2", "member-1"]);
    assert.equal(likeResponse.body.blog.isLiked, true);

    const duplicateLikeResponse = createResponse();
    await setBlogLike({
        params: { blogId: "market-outlook" },
        user: { _id: "member-1" },
        body: { liked: true }
    }, duplicateLikeResponse);
    assert.equal(blog.likesCount, 4);
    assert.equal(blog.likedBy.length, 2);
});

test("blog comments are saved with the authenticated account and sanitized in response", async () => {
    const blog = mockBlog();
    replaceMethod("findOne", () => ({
        select: async () => blog
    }));

    const response = createResponse();
    await addBlogComment({
        params: { blogId: "market-outlook" },
        user: {
            _id: "member-1",
            username: "market-member",
            name: "Account Name",
            image: "https://example.com/avatar.png"
        },
        body: { comment: "  Helpful analysis.  " }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(blog.comments[0].userId, "member-1");
    assert.equal(blog.comments[0].userName, "Account Name");
    assert.equal(blog.comments[0].comment, "Helpful analysis.");
    assert.equal(response.body.blog.comments[0].comment, "Helpful analysis.");
    assert.equal("userId" in response.body.blog.comments[0], false);
});

test("admin blog creation derives timestamp, reading time, and author from the signed-in admin", async () => {
    let createdPayload;
    replaceMethod("create", async (payload) => {
        createdPayload = payload;
        return payload;
    });

    const response = createResponse();
    await createBlog({
        body: {
            blog: JSON.stringify({
                title: "  Long-Term Portfolio Planning  ",
                slug: "",
                category: "Investing",
                badge: "",
                mediaType: "image",
                mediaUrl: "https://example.com/cover.jpg",
                shortDesc: "A practical investing guide.",
                content: "Set clear goals and diversify investments."
            })
        },
        user: {
            _id: "admin-1",
            name: "Portfolio Analyst",
            username: "portfolio-analyst",
            role: "admin",
            image: "https://example.com/admin.png"
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdPayload.slug, "long-term-portfolio-planning");
    assert.match(createdPayload.publishDate, /^[A-Z][a-z]{2} \d{2}, \d{4}$/);
    assert.ok(createdPayload.createdAt instanceof Date);
    assert.equal(createdPayload.readTime, "1 min read");
    assert.deepEqual(createdPayload.author, {
        userId: "admin-1",
        name: "Portfolio Analyst",
        role: "Admin",
        avatar: "https://example.com/admin.png"
    });
    assert.deepEqual(createdPayload.likedBy, []);
});

test("blog update recalculates read time and preserves its automatic author and publish date", async () => {
    const blog = mockBlog();
    const publishDate = blog.publishDate;
    const author = blog.author;
    replaceMethod("findOne", () => blog);

    const response = createResponse();
    await updateBlog({
        params: { blogId: blog.id },
        body: { content: Array(401).fill("market").join(" ") }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(blog.readTime, "3 min read");
    assert.equal(blog.publishDate, publishDate);
    assert.equal(blog.author, author);
});

test("blog update can switch media to a supported audio URL", async () => {
    const blog = mockBlog();
    replaceMethod("findOne", () => blog);
    const response = createResponse();

    await updateBlog({
        params: { blogId: blog.id },
        body: {
            mediaType: "audio",
            mediaUrl: "https://cdn.example.com/market-brief.mp3"
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(blog.mediaType, "audio");
    assert.equal(blog.mediaUrl, "https://cdn.example.com/market-brief.mp3");
});

test("blog creation normalizes standard video links for embedding", async () => {
    let createdPayload;
    replaceMethod("create", async (payload) => {
        createdPayload = payload;
        return payload;
    });

    const response = createResponse();
    await createBlog({
        body: {
            title: "Video analysis",
            category: "Investing",
            mediaType: "video",
            mediaUrl: "https://youtu.be/AbC_123",
            shortDesc: "A video market update.",
            content: "A concise market update."
        },
        user: { _id: "admin-1", name: "Video Author", role: "admin" }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdPayload.mediaUrl, "https://www.youtube.com/embed/AbC_123");
});

test("blog creation accepts secure M3U8 video URLs", async () => {
    replaceMethod("create", async (payload) => payload);
    const response = createResponse();

    await createBlog({
        body: {
            title: "Streaming analysis",
            category: "Investing",
            mediaType: "video",
            mediaUrl: "https://cdn.example.com/market-update.m3u8?token=secure",
            shortDesc: "A streaming market update.",
            content: "Streaming video content."
        },
        user: { _id: "admin-1", name: "Admin", username: "admin", role: "admin", image: "" }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(response.body.blog.mediaUrl, "https://cdn.example.com/market-update.m3u8?token=secure");
});

test("blog creation accepts audio and external-link media URLs", async () => {
    replaceMethod("create", async (payload) => payload);
    for (const [mediaType, mediaUrl] of [
        ["audio", "https://cdn.example.com/market-brief.mp3?token=secure"],
        ["link", "https://research.example.com/market-brief"]
    ]) {
        const response = createResponse();
        await createBlog({
            body: {
                title: "Media update",
                category: "Investing",
                mediaType,
                mediaUrl,
                shortDesc: "A media update.",
                content: "A concise media update."
            },
            user: { _id: "admin-1", name: "Admin", role: "admin" }
        }, response);

        assert.equal(response.statusCode, 201);
        assert.equal(response.body.blog.mediaType, mediaType);
        assert.equal(response.body.blog.mediaUrl, mediaUrl);
    }
});

test("blog creation rejects audio URLs that do not identify a supported audio file", async () => {
    const response = createResponse();
    await createBlog({
        body: {
            title: "Invalid audio",
            category: "Investing",
            mediaType: "audio",
            mediaUrl: "https://cdn.example.com/market-brief",
            shortDesc: "An invalid media URL.",
            content: "A concise media update."
        },
        user: { _id: "admin-1", name: "Admin", role: "admin" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /URL that matches/);
});

test("blog author, publish date, and reading time cannot be supplied by an editor", async () => {
    const response = createResponse();
    await createBlog({
        body: {
            title: "Untrusted post",
            category: "Investing",
            mediaType: "image",
            mediaUrl: "https://example.com/cover.jpg",
            shortDesc: "A summary.",
            content: "A short article.",
            author: { name: "Forged Author", role: "Admin", avatar: "" }
        },
        user: { _id: "admin-1", name: "Real Author", role: "admin" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /Unsupported blog field: author/);
});

test("blog media upload signatures are restricted to the blog folder", async () => {
    const originalConfig = cloudinary.config;
    const originalSign = cloudinary.utils.api_sign_request;
    cloudinary.config = () => ({
        cloud_name: "test-cloud",
        api_key: "test-key",
        api_secret: "test-secret"
    });
    cloudinary.utils.api_sign_request = (parameters, secret) => {
        assert.equal(secret, "test-secret");
        assert.equal(parameters.folder, "investrade/blogs");
        assert.ok(parameters.public_id);
        assert.ok(parameters.timestamp);
        return "signed-upload";
    };

    try {
        const response = createResponse();
        await createBlogMediaUploadSignature({}, response);
        assert.equal(response.statusCode, 200);
        assert.equal(response.body.upload.folder, "investrade/blogs");
        assert.match(response.body.upload.publicId, /^[a-f0-9-]{36}$/i);
        assert.equal(response.body.upload.signature, "signed-upload");
    } finally {
        cloudinary.config = originalConfig;
        cloudinary.utils.api_sign_request = originalSign;
    }
});

test("blog schema accepts signed Cloudinary video uploads only when the URL matches the stored media ID", async () => {
    const mediaId = "123e4567-e89b-12d3-a456-426614174000";
    const thumbnailId = "223e4567-e89b-12d3-a456-426614174000";
    const validVideo = new Blog({
        id: "blog-video",
        slug: "blog-video",
        title: "Uploaded video",
        category: "Investing",
        publishDate: "Jan 01, 2025",
        readTime: "1 min read",
        author: { name: "Admin", role: "Admin" },
        mediaType: "video",
        mediaPublicId: `investrade/blogs/${mediaId}`,
        mediaUrl: `https://res.cloudinary.com/test-cloud/video/upload/v123/investrade/blogs/${mediaId}.mp4`,
        thumbnailPublicId: `investrade/blogs/${thumbnailId}`,
        thumbnailUrl: `https://res.cloudinary.com/test-cloud/image/upload/v123/investrade/blogs/${thumbnailId}.jpg`,
        shortDesc: "Video summary.",
        content: "Video article."
    });
    await assert.doesNotReject(validVideo.validate());

    const externalMediaThumbnail = new Blog({
        ...validVideo.toObject(),
        thumbnailPublicId: "",
        thumbnailUrl: "https://cdn.example.com/previews/market-update.mp4"
    });
    await assert.doesNotReject(externalMediaThumbnail.validate());

    const mismatchedVideo = new Blog({
        ...validVideo.toObject(),
        mediaUrl: "https://res.cloudinary.com/test-cloud/video/upload/v123/investrade/blogs/another-id.mp4"
    });
    await assert.rejects(mismatchedVideo.validate(), (error) => Boolean(error.errors.mediaUrl));

    const mismatchedThumbnail = new Blog({
        ...validVideo.toObject(),
        thumbnailUrl: "https://res.cloudinary.com/test-cloud/image/upload/v123/investrade/blogs/wrong-thumbnail.jpg"
    });
    await assert.rejects(mismatchedThumbnail.validate(), (error) => Boolean(error.errors.thumbnailUrl));
});

test("blog schema accepts secure common streaming video URLs", async () => {
    const video = new Blog({
        id: "streaming-video",
        slug: "streaming-video",
        title: "Streaming video",
        category: "Investing",
        publishDate: "Jan 01, 2025",
        readTime: "1 min read",
        author: { name: "Admin", role: "Admin" },
        mediaType: "video",
        mediaUrl: "https://cdn.example.com/market-update.m3u8?token=secure",
        shortDesc: "Streaming video summary.",
        content: "Streaming video article."
    });

    await assert.doesNotReject(video.validate());
});

test("blog schema accepts audio and external-link media while rejecting insecure URLs", async () => {
    const createMediaBlog = (mediaType, mediaUrl, id) => new Blog({
        id,
        slug: id,
        title: "Media post",
        category: "Investing",
        publishDate: "Jan 01, 2025",
        readTime: "1 min read",
        author: { name: "Admin", role: "Admin" },
        mediaType,
        mediaUrl,
        shortDesc: "Media summary.",
        content: "Media article."
    });

    await assert.doesNotReject(
        createMediaBlog("audio", "https://cdn.example.com/market-brief.ogg", "audio-blog").validate()
    );
    await assert.doesNotReject(
        createMediaBlog("link", "https://research.example.com/market-brief", "link-blog").validate()
    );
    await assert.rejects(
        createMediaBlog("audio", "http://cdn.example.com/market-brief.mp3", "insecure-audio-blog").validate(),
        (error) => Boolean(error.errors.mediaUrl)
    );
});

