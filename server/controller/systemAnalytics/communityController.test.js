import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import cloudinary from "../../config/cloudinary.js";
import User from "../../model/User.js";
import CommunityContent from "../../model/systemAnalytics/communityModal.js";
import CommunityPost from "../../model/systemAnalytics/communityPostModal.js";
import {
    addCommunityPostComment,
    createCommunityMediaUploadSignature,
    createPublicCommunityPost,
    getCommunityContent,
    listCommunityPosts,
    moderateCommunityComment,
    moderateCommunityMember,
    moderateCommunityPost,
    setCommunityPostLike,
    updateCommunityPost
} from "./communityController.js";

const originalMethods = new Map();
const originalContentMethods = new Map();
const originalUserMethods = new Map();
const originalCloudinaryConfig = cloudinary.config();
const originalSignMethod = Object.getOwnPropertyDescriptor(cloudinary.utils, "api_sign_request");

const replaceMethod = (method, implementation) => {
    if (!originalMethods.has(method)) {
        originalMethods.set(method, Object.getOwnPropertyDescriptor(CommunityPost, method));
    }
    CommunityPost[method] = implementation;
};

const replaceUserMethod = (method, implementation) => {
    if (!originalUserMethods.has(method)) {
        originalUserMethods.set(method, Object.getOwnPropertyDescriptor(User, method));
    }
    User[method] = implementation;
};

const replaceContentMethod = (method, implementation) => {
    if (!originalContentMethods.has(method)) {
        originalContentMethods.set(method, Object.getOwnPropertyDescriptor(CommunityContent, method));
    }
    CommunityContent[method] = implementation;
};

const restoreMethods = () => {
    for (const [method, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(CommunityPost, method, descriptor);
        else delete CommunityPost[method];
    }
    originalMethods.clear();
    for (const [method, descriptor] of originalContentMethods) {
        if (descriptor) Object.defineProperty(CommunityContent, method, descriptor);
        else delete CommunityContent[method];
    }
    originalContentMethods.clear();
    for (const [method, descriptor] of originalUserMethods) {
        if (descriptor) Object.defineProperty(User, method, descriptor);
        else delete User[method];
    }
    originalUserMethods.clear();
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

test("community post model accepts all supported media types and an optional video thumbnail", async () => {
    const post = new CommunityPost({
        id: "post-media",
        author: { name: "Team Member" },
        category: "General Market",
        content: "A video with a custom preview",
        mediaUrl: "https://media.example.com/market-update",
        mediaType: "video",
        thumbnailUrl: "https://media.example.com/market-update-poster.jpg"
    });

    await post.validate();
    assert.equal(post.thumbnailUrl, "https://media.example.com/market-update-poster.jpg");

    const invalidThumbnail = new CommunityPost({
        ...post.toObject(),
        mediaType: "image"
    });
    await assert.rejects(invalidThumbnail.validate(), (error) => Boolean(error.errors.thumbnailUrl));

    const audioPost = new CommunityPost({
        id: "post-audio",
        author: { name: "Team Member" },
        category: "General Market",
        content: "An audio market update",
        mediaUrl: "https://media.example.com/market-update.mp3",
        mediaType: "audio"
    });
    await audioPost.validate();
    assert.equal(audioPost.mediaType, "audio");
});

test("community page endpoint returns default copy before an admin saves page settings", async () => {
    replaceContentMethod("findById", () => ({ lean: async () => null }));
    replaceMethod("find", () => ({
        sort() { return this; },
        lean: async () => []
    }));

    const response = createResponse();
    await getCommunityContent({}, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(response.body.isDefault, true);
    assert.equal(response.body.communityPage.badge, "Traders Social Hub");
    assert.equal(response.body.communityPage.heading, "Investrade Trader Community");
    assert.deepEqual(response.body.communityPage.initialPosts, []);
});

test("community feed refreshes the signed-in profile and hides liker identifiers", async () => {
    replaceMethod("find", () => ({
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => [{
            id: "post-1",
            author: { userId: "member-2", name: "Old Name", role: "Community Member", avatar: "" },
            mediaUrl: "https://media.example.com/market-update.mp4",
            mediaType: "video",
            thumbnailUrl: "https://media.example.com/market-update-poster.jpg",
            likesCount: 2,
            likedBy: ["member-1", "member-2"],
            comments: [{ id: "comment-1", userId: "member-2", text: "Good setup" }]
        }]
    }));
    replaceMethod("countDocuments", async () => 1);

    const response = createResponse();
    await listCommunityPosts({
        query: { page: "1", limit: "20" },
        user: {
            _id: "member-2",
            role: "client",
            name: "Updated Member",
            username: "updated-handle",
            image: "https://example.com/updated-avatar.png"
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.initialPosts[0].isLiked, true);
    assert.equal(response.body.initialPosts[0].likesCount, 2);
    assert.equal(response.body.initialPosts[0].mediaType, "video");
    assert.equal(response.body.initialPosts[0].thumbnailUrl, "https://media.example.com/market-update-poster.jpg");
    assert.equal("likedBy" in response.body.initialPosts[0], false);
    assert.equal(response.body.initialPosts[0].author.name, "Updated Member");
    assert.equal(response.body.initialPosts[0].author.avatar, "https://example.com/updated-avatar.png");
    assert.equal("userId" in response.body.initialPosts[0].author, false);
    assert.equal("userId" in response.body.initialPosts[0].comments[0], false);
    assert.equal(response.body.initialPosts[0].comments[0].userName, "Updated Member");
    assert.equal(response.body.initialPosts[0].comments[0].userAvatar, "https://example.com/updated-avatar.png");
});

test("admin community feed exposes moderation targets and current ban status", async () => {
    replaceMethod("find", () => ({
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => [{
            id: "post-1",
            author: { userId: "member-1", name: "Member" },
            comments: [{ id: "comment-1", userId: "member-2", userName: "Commenter", text: "Comment" }]
        }]
    }));
    replaceMethod("countDocuments", async () => 1);
    replaceUserMethod("find", () => ({
        select() { return this; },
        lean: async () => [{ _id: "member-2", role: "client", communityBannedAt: new Date() }]
    }));

    const response = createResponse();
    await listCommunityPosts({
        query: { page: "1", limit: "20" },
        user: { _id: "admin-1", role: "admin" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.initialPosts[0].author.userId, "member-1");
    assert.equal(response.body.initialPosts[0].author.isCommunityBanned, false);
    assert.equal(response.body.initialPosts[0].comments[0].userId, "member-2");
    assert.equal(response.body.initialPosts[0].comments[0].isCommunityBanned, true);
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
            image: "https://example.com/avatar.png",
            role: "team_member"
        },
        body: {
            category: "Technical Analysis",
            content: "  Watching the key support level.  ",
            image: ""
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdPost.author.userId, "member-1");
    assert.equal(createdPost.author.name, "Verified Account");
    assert.equal(createdPost.author.role, "Team Member");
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
        user: { _id: "member-1", name: "Account Name", role: "team_member" },
        body: {
            category: "General Market",
            content: "A market update",
            author: { name: "A different person" }
        }
    }, identityResponse);
    assert.equal(identityResponse.statusCode, 400);

    const imageResponse = createResponse();
    await createPublicCommunityPost({
        user: { _id: "member-1", name: "Account Name", role: "team_member" },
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
        user: { _id: "member-1", name: "Account Name", role: "team_member" },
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

test("community clients cannot publish posts or request media uploads", async () => {
    let createCalled = false;
    replaceMethod("create", async () => {
        createCalled = true;
    });
    const client = { _id: "client-1", role: "client" };

    const postResponse = createResponse();
    await createPublicCommunityPost({
        user: client,
        body: {
            category: "General Market",
            content: "A client post"
        }
    }, postResponse);
    assert.equal(postResponse.statusCode, 403);

    const uploadResponse = createResponse();
    await createCommunityMediaUploadSignature({ user: client, body: { mediaType: "video" } }, uploadResponse);
    assert.equal(uploadResponse.statusCode, 403);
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
    await createCommunityMediaUploadSignature({
        user: { _id: "member-1", role: "team_member" },
        body: { mediaType: "video" }
    }, response);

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
        user: { _id: "member-1", name: "Account Name", role: "team_member" },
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

test("community posts accept public HTTPS audio, provider links, and video thumbnails", async () => {
    const createdPosts = [];
    replaceMethod("create", async (payload) => {
        createdPosts.push(payload);
        return payload;
    });
    const examples = [
        { mediaType: "audio", mediaUrl: "https://media.example.com/update.mp3" },
        { mediaType: "embed", mediaUrl: "https://youtu.be/AbC_123" },
        { mediaType: "link", mediaUrl: "https://media.example.com/market-resource" },
        {
            mediaType: "video",
            mediaUrl: "https://media.example.com/market-update",
            thumbnailUrl: "https://media.example.com/market-update-poster.jpg"
        }
    ];

    for (const [index, media] of examples.entries()) {
        const response = createResponse();
        await createPublicCommunityPost({
            user: { _id: "member-1", name: "Team Member", role: "team_member" },
            body: {
                category: "General Market",
                content: `Media example ${index + 1}`,
                ...media
            }
        }, response);
        assert.equal(response.statusCode, 201);
    }

    assert.deepEqual(createdPosts.map((post) => post.mediaType), ["audio", "embed", "link", "video"]);
    assert.equal(createdPosts[3].thumbnailUrl, "https://media.example.com/market-update-poster.jpg");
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

test("admin community post updates persist and clear external video thumbnails", async () => {
    const post = {
        id: "post-1",
        author: { toObject: () => ({ name: "Team Member" }) },
        category: "General Market",
        content: "Original text",
        image: "",
        mediaUrl: "",
        mediaType: "image",
        mediaPublicId: "",
        thumbnailUrl: "",
        thumbnailPublicId: "",
        comments: [],
        likedBy: [],
        likesCount: 0,
        set(payload) { Object.assign(this, payload); },
        async save() { return this; },
        toObject() {
            return { ...this, author: this.author };
        }
    };
    replaceMethod("findOne", async () => post);

    const mediaUrl = "https://media.example.com/market-update";
    const thumbnailUrl = "https://media.example.com/market-update-poster.jpg";
    const updateResponse = createResponse();
    await updateCommunityPost({
        params: { postId: "post-1" },
        body: {
            mediaUrl,
            mediaType: "video",
            mediaPublicId: "",
            thumbnailUrl,
            thumbnailPublicId: ""
        }
    }, updateResponse);

    assert.equal(updateResponse.statusCode, 200);
    assert.equal(post.mediaUrl, mediaUrl);
    assert.equal(post.thumbnailUrl, thumbnailUrl);
    assert.equal(post.thumbnailPublicId, "");

    const removeResponse = createResponse();
    await updateCommunityPost({
        params: { postId: "post-1" },
        body: { mediaUrl: "" }
    }, removeResponse);
    assert.equal(removeResponse.statusCode, 200);
    assert.equal(post.thumbnailUrl, "");
});

test("admin can hide and restore a community post and individual comments", async () => {
    const comment = { id: "comment-1", isUnavailable: false, text: "A private comment" };
    const post = {
        id: "post-1",
        isUnavailable: false,
        moderatedAt: null,
        moderatedBy: "",
        comments: [comment],
        async save() { return this; }
    };
    replaceMethod("findOne", async () => post);

    const hidePostResponse = createResponse();
    await moderateCommunityPost({
        params: { postId: "post-1" },
        user: { _id: "admin-1" },
        body: { unavailable: true }
    }, hidePostResponse);
    assert.equal(hidePostResponse.statusCode, 200);
    assert.equal(post.isUnavailable, true);
    assert.equal(post.moderatedBy, "admin-1");

    const restorePostResponse = createResponse();
    await moderateCommunityPost({
        params: { postId: "post-1" },
        user: { _id: "admin-1" },
        body: { unavailable: false }
    }, restorePostResponse);
    assert.equal(restorePostResponse.statusCode, 200);
    assert.equal(post.isUnavailable, false);
    assert.equal(post.moderatedBy, "");

    const hideCommentResponse = createResponse();
    await moderateCommunityComment({
        params: { postId: "post-1", commentId: "comment-1" },
        user: { _id: "admin-1" },
        body: { unavailable: true }
    }, hideCommentResponse);
    assert.equal(hideCommentResponse.statusCode, 200);
    assert.equal(comment.isUnavailable, true);
    assert.equal(comment.moderatedBy, "admin-1");
});

test("admin community feed replaces hidden post and comment content with privacy notices", async () => {
    replaceMethod("find", () => ({
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => [{
            id: "post-1",
            isUnavailable: true,
            author: { userId: "member-1", name: "Private Member", avatar: "https://example.com/avatar.png" },
            content: "Private post text",
            mediaUrl: "https://example.com/private.png",
            comments: [{ id: "comment-1", userId: "member-2", userName: "Private Commenter", text: "Private comment", isUnavailable: true }]
        }, {
            id: "post-2",
            author: { userId: "member-3", name: "Another member" },
            content: "Visible post",
            comments: [{
                id: "comment-2",
                userId: "member-4",
                userName: "Private Commenter",
                text: "Private comment",
                isUnavailable: true,
                moderatedBy: "admin-1"
            }]
        }]
    }));
    replaceMethod("countDocuments", async () => 2);

    const response = createResponse();
    await listCommunityPosts({ query: { page: "1", limit: "20" } }, response);

    const [post] = response.body.initialPosts;
    assert.equal(post.content, "This post is unavailable due to privacy and policy.");
    assert.equal(post.author.name, "Community Member");
    assert.equal(post.mediaUrl, "");
    assert.deepEqual(post.comments, []);

    const [visiblePost] = response.body.initialPosts.slice(1);
    assert.equal(visiblePost.comments[0].text, "This comment is unavailable due to privacy and policy.");
    assert.equal(visiblePost.comments[0].userName, "Community Member");
    assert.equal("userId" in visiblePost.comments[0], false);
    assert.equal("moderatedBy" in visiblePost.comments[0], false);
});

test("community bans block posting, commenting, reacting, and media uploads", async () => {
    const bannedUser = { _id: "member-1", communityBannedAt: new Date() };
    const actions = [
        (response) => createPublicCommunityPost({ user: bannedUser, body: {} }, response),
        (response) => addCommunityPostComment({ user: bannedUser, body: {} }, response),
        (response) => setCommunityPostLike({ user: bannedUser, body: {} }, response),
        (response) => createCommunityMediaUploadSignature({ user: bannedUser, body: {} }, response)
    ];

    for (const action of actions) {
        const response = createResponse();
        await action(response);
        assert.equal(response.statusCode, 403);
        assert.match(response.body.message, /banned from posting/i);
    }
});

test("admin can ban and restore community access but cannot ban admins", async () => {
    const member = {
        _id: "member-1",
        role: "client",
        communityBannedAt: null,
        communityBannedBy: "",
        async save() { return this; }
    };
    replaceUserMethod("findById", async () => member);

    const banResponse = createResponse();
    await moderateCommunityMember({
        params: { userId: "member-1" },
        user: { _id: "admin-1" },
        body: { banned: true }
    }, banResponse);
    assert.equal(banResponse.statusCode, 200);
    assert.equal(banResponse.body.banned, true);
    assert.equal(member.communityBannedBy, "admin-1");

    const restoreResponse = createResponse();
    await moderateCommunityMember({
        params: { userId: "member-1" },
        user: { _id: "admin-1" },
        body: { banned: false }
    }, restoreResponse);
    assert.equal(restoreResponse.statusCode, 200);
    assert.equal(restoreResponse.body.banned, false);
    assert.equal(member.communityBannedAt, null);

    member.role = "admin";
    const adminResponse = createResponse();
    await moderateCommunityMember({
        params: { userId: "admin-2" },
        user: { _id: "admin-1" },
        body: { banned: true }
    }, adminResponse);
    assert.equal(adminResponse.statusCode, 403);
    assert.equal(member.communityBannedAt, null);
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
    assert.deepEqual(updateFilter, {
        id: "post-1",
        isUnavailable: { $ne: true },
        likedBy: { $ne: "member-3" }
    });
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
    assert.deepEqual(updateFilter, {
        id: "post-1",
        isUnavailable: { $ne: true },
        likedBy: "member-2"
    });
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
    assert.equal(post.comments[0].userName, "Account Name");
    assert.equal(post.comments[0].text, "Useful analysis.");
    assert.equal(response.body.post.comments[0].text, "Useful analysis.");
    assert.equal("userId" in response.body.post.comments[0], false);
});
