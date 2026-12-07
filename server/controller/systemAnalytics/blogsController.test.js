import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import Blog from "../../model/systemAnalytics/blogsModal.js";
import {
    addBlogComment,
    createBlog,
    listBlogs,
    setBlogLike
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
    likesCount: 3,
    likedBy: ["member-2"],
    comments: [],
    async save() { return this; },
    toObject() {
        return {
            id: this.id,
            slug: this.slug,
            title: this.title,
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
    assert.equal(blog.comments[0].userName, "market-member");
    assert.equal(blog.comments[0].comment, "Helpful analysis.");
    assert.equal(response.body.blog.comments[0].comment, "Helpful analysis.");
    assert.equal("userId" in response.body.blog.comments[0], false);
});

test("admin blog creation derives slug, date, and read time for blank optional editor fields", async () => {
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
                publishDate: "",
                readTime: "",
                author: { name: "Analyst", role: "", avatar: "" },
                mediaType: "image",
                mediaUrl: "https://example.com/cover.jpg",
                shortDesc: "A practical investing guide.",
                content: "Set clear goals and diversify investments."
            })
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdPayload.slug, "long-term-portfolio-planning");
    assert.ok(createdPayload.publishDate);
    assert.equal(createdPayload.readTime, "1 min read");
    assert.deepEqual(createdPayload.likedBy, []);
});

