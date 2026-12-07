import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import cloudinary from "../../config/cloudinary.js";
import CommunityPost from "../../model/systemAnalytics/communityPostModal.js";
import {
    addCommunityPostComment,
    createCommunityMediaUploadSignature,
    createPublicCommunityPost,
    listCommunityPosts,
    setCommunityPostLike,
    updateCommunityPost
} from "./communityController.js";

const originalMethods = new Map();
const originalCloudinaryConfig = cloudinary.config();
const originalSignMethod = Object.getOwnPropertyDescriptor(cloudinary.utils, "api_sign_request");

const replaceMethod = (method, implementation) => {
    if (!originalMethods.has(method)) {
        originalMethods.set(method, Object.getOwnPropertyDescriptor(CommunityPost, method));
    }
    CommunityPost[method] = implementation;
};

const restoreMethods = () => {
    for (const [method, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(CommunityPost, method, descriptor);
        else delete CommunityPost[method];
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

afterEach(() => {
    restoreMethods();
    cloudinary.config(originalCloudinaryConfig);
    if (originalSignMethod) Object.defineProperty(cloudinary.utils, "api_sign_request", originalSignMethod);
});

test("community post model supports text-only posts with persisted member likes", async () => {
    const post = new CommunityPost({
        id: "post-1",
        author: { name: "Member" },
        category: "General Market",
        content: "A text-only market update"
    });

    await post.validate();

    assert.equal(post.image, "");
    assert.deepEqual(post.likedBy, []);
});

test("community feed personalizes like state and hides liker identifiers", async () => {
    replaceMethod("find", () => ({
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => [{
            id: "post-1",
            likesCount: 2,
            likedBy: ["member-1", "member-2"],
            comments: [{ id: "comment-1", userId: "member-2", text: "Good setup" }]
        }]
    }));
    replaceMethod("countDocuments", async () => 1);

    const response = createResponse();
    await listCommunityPosts({
        query: { page: "1", limit: "20" },
        user: { _id: "member-2" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.initialPosts[0].isLiked, true);
    assert.equal(response.body.initialPosts[0].likesCount, 2);
    assert.equal("likedBy" in response.body.initialPosts[0], false);
    assert.equal("userId" in response.body.initialPosts[0].comments[0], false);
});

test("authenticated community posts use the account profile and allow no image", async () => {
    let createdPost;
    replaceMethod("create", async (payload) => {
        createdPost = payload;
        return payload;
    });

    const response = createResponse();
    await createPublicCommunityPost({
        user: {
            _id: "member-1",
            name: "Verified Account",
            username: "market-member",
            image: "https://example.com/avatar.png"
        },
        body: {
            category: "Technical Analysis",
            content: "  Watching the key support level.  ",
            image: ""
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdPost.author.name, "market-member");
    assert.equal(createdPost.author.avatar, "https://example.com/avatar.png");
    assert.equal(createdPost.content, "Watching the key support level.");
    assert.equal(createdPost.image, "");
    assert.equal(response.body.post.likesCount, 0);
    assert.equal("likedBy" in response.body.post, false);
});

test("community post creation rejects client-supplied identity and non-HTTPS images", async () => {
    let createCalled = false;
    replaceMethod("create", async () => {
        createCalled = true;
    });

    const identityResponse = createResponse();
    await createPublicCommunityPost({
        user: { _id: "member-1", name: "Account Name" },
        body: {
            category: "General Market",
            content: "A market update",
            author: { name: "A different person" }
        }
    }, identityResponse);
    assert.equal(identityResponse.statusCode, 400);

    const imageResponse = createResponse();
    await createPublicCommunityPost({
        user: { _id: "member-1", name: "Account Name" },
        body: {
            category: "General Market",
            content: "A market update",
            image: "http://example.com/chart.png"
        }
    }, imageResponse);
    assert.equal(imageResponse.statusCode, 400);
    assert.equal(createCalled, false);

    const mediaResponse = createResponse();
    await createPublicCommunityPost({
        user: { _id: "member-1", name: "Account Name" },
        body: {
            category: "General Market",
            content: "A market update",
            mediaType: "video",
            mediaUrl: "https://example.com/market.mp4",
            mediaPublicId: "investrade/community/123e4567-e89b-42d3-a456-426614174000"
        }
    }, mediaResponse);
    assert.equal(mediaResponse.statusCode, 400);
    assert.equal(createCalled, false);
});

test("community media upload signatures are scoped to the community folder", async () => {
    cloudinary.config({
        cloud_name: "demo-cloud",
        api_key: "public-api-key",
        api_secret: "test-secret"
    });
    let signedParams;
    cloudinary.utils.api_sign_request = (params, secret) => {
        signedParams = { params, secret };
        return "signed-upload";
    };

    const response = createResponse();
    await createCommunityMediaUploadSignature({ body: { mediaType: "video" } }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.upload.cloudName, "demo-cloud");
    assert.equal(response.body.upload.apiKey, "public-api-key");
    assert.equal(response.body.upload.signature, "signed-upload");
    assert.equal(signedParams.secret, "test-secret");
    assert.equal(signedParams.params.folder, "investrade/community");
    assert.equal(signedParams.params.public_id, response.body.upload.publicId);
    assert.equal(typeof signedParams.params.timestamp, "number");
});

test("community posts persist signed Cloudinary media URLs and types", async () => {
    cloudinary.config({ cloud_name: "demo-cloud" });
    let createdPost;
    replaceMethod("create", async (payload) => {
        createdPost = payload;
        return payload;
    });

    const publicId = "investrade/community/123e4567-e89b-42d3-a456-426614174000";
    const response = createResponse();
    await createPublicCommunityPost({
        user: { _id: "member-1", name: "Account Name" },
        body: {
            category: "General Market",
            content: "A market update with video",
            mediaType: "video",
            mediaUrl: `https://res.cloudinary.com/demo-cloud/video/upload/v1710000000/${publicId}.mp4`,
            mediaPublicId: publicId
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdPost.mediaType, "video");
    assert.equal(createdPost.mediaUrl, response.body.post.mediaUrl);
    assert.equal(createdPost.mediaPublicId, publicId);
    assert.equal(response.body.post.mediaType, "video");
});

test("admin community post edits save and remove validated Cloudinary media", async () => {
    cloudinary.config({ cloud_name: "demo-cloud" });
    const publicId = "investrade/community/123e4567-e89b-42d3-a456-426614174000";
    const post = {
        id: "post-1",
        author: { toObject: () => ({ name: "Member" }) },
        category: "General Market",
        content: "Original text",
        image: "",
        mediaUrl: "",
        mediaType: "image",
        mediaPublicId: "",
        comments: [],
        likedBy: [],
        likesCount: 0,
        set(payload) { Object.assign(this, payload); },
        async save() { return this; },
        toObject() {
            return {
                id: this.id,
                author: this.author,
                category: this.category,
                content: this.content,
                image: this.image,
                mediaUrl: this.mediaUrl,
                mediaType: this.mediaType,
                mediaPublicId: this.mediaPublicId,
                comments: this.comments,
                likedBy: this.likedBy,
                likesCount: this.likesCount
            };
        }
    };
    replaceMethod("findOne", async () => post);

    const mediaUrl = `https://res.cloudinary.com/demo-cloud/video/upload/v1710000000/${publicId}.mp4`;
    const editResponse = createResponse();
    await updateCommunityPost({
        params: { postId: "post-1" },
        body: { content: "Updated post", mediaUrl, mediaType: "video", mediaPublicId: publicId }
    }, editResponse);
    assert.equal(editResponse.statusCode, 200);
    assert.equal(post.content, "Updated post");
    assert.equal(post.mediaUrl, mediaUrl);
    assert.equal(post.mediaType, "video");

    const removeResponse = createResponse();
    await updateCommunityPost({
        params: { postId: "post-1" },
        body: { mediaUrl: "" }
    }, removeResponse);
    assert.equal(removeResponse.statusCode, 200);
    assert.equal(post.mediaUrl, "");
    assert.equal(post.mediaPublicId, "");
});

test("community likes are idempotent and specific to the authenticated user", async () => {
    let updateFilter;
    let updatePayload;
    replaceMethod("findOneAndUpdate", async (filter, update) => {
        updateFilter = filter;
        updatePayload = update;
        return {
            id: "post-1",
            likesCount: 3,
            likedBy: ["member-1", "member-2", "member-3"],
            comments: []
        };
    });

    const response = createResponse();
    await setCommunityPostLike({
        params: { postId: "post-1" },
        user: { _id: "member-3" },
        body: { liked: true }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(updateFilter, { id: "post-1", likedBy: { $ne: "member-3" } });
    assert.deepEqual(updatePayload, {
        $addToSet: { likedBy: "member-3" },
        $inc: { likesCount: 1 }
    });
    assert.equal(response.body.post.isLiked, true);
    assert.equal(response.body.post.likesCount, 3);
    assert.equal("likedBy" in response.body.post, false);
});

test("community unlike removes only the current member's like", async () => {
    let updateFilter;
    let updatePayload;
    replaceMethod("findOneAndUpdate", async (filter, update) => {
        updateFilter = filter;
        updatePayload = update;
        return {
            id: "post-1",
            likesCount: 1,
            likedBy: ["member-1"],
            comments: []
        };
    });

    const response = createResponse();
    await setCommunityPostLike({
        params: { postId: "post-1" },
        user: { _id: "member-2" },
        body: { liked: false }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(updateFilter, { id: "post-1", likedBy: "member-2" });
    assert.deepEqual(updatePayload, {
        $pull: { likedBy: "member-2" },
        $inc: { likesCount: -1 }
    });
    assert.equal(response.body.post.isLiked, false);
    assert.equal(response.body.post.likesCount, 1);
});

test("community comments are trimmed and attributed to the signed-in account", async () => {
    const post = {
        id: "post-1",
        likesCount: 0,
        likedBy: [],
        comments: [],
        async save() { return this; }
    };
    replaceMethod("findOne", async () => post);

    const response = createResponse();
    await addCommunityPostComment({
        params: { postId: "post-1" },
        user: {
            _id: "member-1",
            name: "Account Name",
            username: "market-member",
            image: "https://example.com/avatar.png"
        },
        body: { text: "  Useful analysis.  " }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(post.comments[0].userId, "member-1");
    assert.equal(post.comments[0].userName, "market-member");
    assert.equal(post.comments[0].text, "Useful analysis.");
    assert.equal(response.body.post.comments[0].text, "Useful analysis.");
    assert.equal("userId" in response.body.post.comments[0], false);
});
