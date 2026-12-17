import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import Review from "../model/Review.js";
import User from "../model/User.js";
import {
    createAdminReview,
    createReview,
    deleteOwnReview,
    deleteReview,
    listPublicReviews,
    updateOwnReview,
    updateReview
} from "./reviewController.js";

const originalMethods = new Map();
let originalUserFind;

const replaceMethod = (method, implementation) => {
    if (!originalMethods.has(method)) {
        originalMethods.set(method, Object.getOwnPropertyDescriptor(Review, method));
    }
    Review[method] = implementation;
};

const restoreMethods = () => {
    for (const [method, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(Review, method, descriptor);
        else delete Review[method];
    }
    originalMethods.clear();
    if (originalUserFind) Object.defineProperty(User, "find", originalUserFind);
    else delete User.find;
    originalUserFind = undefined;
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

const mockReview = (overrides = {}) => ({
    id: "review-1",
    userId: "",
    name: "Client Name",
    role: "Trader",
    location: "Lahore",
    image: "",
    rating: 5,
    review: "Helpful market guidance and responsive support.",
    status: "approved",
    createdAt: new Date("2025-01-01T00:00:00.000Z"),
    set(fields) { Object.assign(this, fields); },
    async save() { return this; },
    ...overrides
});

const replaceUserFind = (implementation) => {
    if (!originalUserFind) originalUserFind = Object.getOwnPropertyDescriptor(User, "find");
    User.find = implementation;
};

afterEach(restoreMethods);

test("public review listing includes all reviews and calculates its average", async () => {
    replaceMethod("find", (filter) => {
        assert.deepEqual(filter, {});
        return {
            select() {
                return this;
            },
            sort() {
                return this;
            },
            lean: async () => [
                mockReview({ rating: 5 }),
                mockReview({ id: "review-2", rating: 3 })
            ]
        };
    });

    const response = createResponse();
    await listPublicReviews({}, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.total, 2);
    assert.equal(response.body.averageRating, 4);
    assert.equal(response.body.reviews[0].role, "Investrade Client");
});

test("public review listing fetches each review author's current account role", async () => {
    replaceMethod("find", () => ({
        select() {
            return this;
        },
        sort() {
            return this;
        },
        lean: async () => [mockReview({ userId: "client-1" })]
    }));
    replaceUserFind((filter) => {
        assert.deepEqual(filter, { _id: { $in: ["client-1"] } });
        return {
            select() {
                return this;
            },
            lean: async () => [{
                _id: "client-1",
                name: "Latest Profile Name",
                username: "latest",
                email: "latest@example.com",
                image: "https://example.com/latest.png",
                country: "Canada",
                role: "vip_client"
            }]
        };
    });

    const response = createResponse();
    await listPublicReviews({}, response);

    assert.equal(response.body.reviews[0].role, "Investrade VIP Client");
    assert.equal(response.body.reviews[0].name, "Latest Profile Name");
    assert.equal(response.body.reviews[0].image, "https://example.com/latest.png");
    assert.equal(response.body.reviews[0].location, "Canada");
    assert.equal("userId" in response.body.reviews[0], false);
});

test("client review submission binds account identity and publishes with the account role", async () => {
    let payload;
    replaceMethod("create", async (review) => {
        payload = review;
        return review;
    });

    const response = createResponse();
    await createReview({
        user: {
            _id: "client-1",
            name: "  Account Name ",
            username: "trader",
            country: "Pakistan",
            image: "https://example.com/avatar.png",
            role: "vip_client"
        },
        body: { rating: "4", review: "Clear analysis and helpful support." }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(payload.userId, "client-1");
    assert.equal(payload.name, "Account Name");
    assert.equal(payload.location, "Pakistan");
    assert.equal(payload.rating, 4);
    assert.equal(payload.role, "Investrade VIP Client");
    assert.equal(payload.status, "approved");
});

test("client cannot submit a rating outside one to five stars", async () => {
    let createCalled = false;
    replaceMethod("create", async () => {
        createCalled = true;
    });

    const response = createResponse();
    await createReview({
        user: { _id: "client-1", name: "Account Name" },
        body: { rating: 6, review: "This review rating should not be accepted." }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(createCalled, false);
});

test("client cannot submit a review under a different identity", async () => {
    let createCalled = false;
    replaceMethod("create", async () => {
        createCalled = true;
    });

    const response = createResponse();
    await createReview({
        user: { _id: "client-1", name: "Account Name" },
        body: {
            name: "Someone Else",
            rating: 5,
            review: "A review attempting to change its author."
        }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(createCalled, false);
});

test("only the review owner can edit and their role comes from the current profile", async () => {
    const review = mockReview({ userId: "client-1" });
    replaceMethod("findOne", () => ({ select: async () => review }));

    const response = createResponse();
    await updateOwnReview({
        params: { reviewId: review.id },
        user: { _id: "client-1", role: "client" },
        body: { rating: 4, review: "Updated review with helpful support." }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(review.rating, 4);
    assert.equal(review.status, "approved");
    assert.equal(review.role, "Investrade Client");

    const deniedResponse = createResponse();
    await updateOwnReview({
        params: { reviewId: review.id },
        user: { _id: "client-2" },
        body: { rating: 2 }
    }, deniedResponse);
    assert.equal(deniedResponse.statusCode, 403);
});

test("owner can update legacy reviews addressed by their Mongo object ID", async () => {
    const objectId = "6b23f3248d3910caf1a3f9f3";
    const review = mockReview({ id: undefined, _id: objectId, userId: "client-1" });
    replaceMethod("findOne", (filter) => {
        assert.deepEqual(filter, { $or: [{ id: objectId }, { _id: objectId }] });
        return { select: async () => review };
    });

    const response = createResponse();
    await updateOwnReview({
        params: { reviewId: objectId },
        user: { _id: "client-1", role: "client" },
        body: { rating: 4 }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.review.id, objectId);
});

test("client deletion is owner-only and admin deletion removes any review", async () => {
    const review = mockReview({ userId: "client-1" });
    let deleted = 0;
    review.deleteOne = async () => { deleted += 1; };
    replaceMethod("findOne", () => ({ select: async () => review }));

    const deniedResponse = createResponse();
    await deleteOwnReview({
        params: { reviewId: review.id },
        user: { _id: "client-2" }
    }, deniedResponse);
    assert.equal(deniedResponse.statusCode, 403);
    assert.equal(deleted, 0);

    const ownerResponse = createResponse();
    await deleteOwnReview({
        params: { reviewId: review.id },
        user: { _id: "client-1" }
    }, ownerResponse);
    assert.equal(ownerResponse.statusCode, 200);
    assert.equal(deleted, 1);

    replaceMethod("findOne", async () => review);
    const adminResponse = createResponse();
    await deleteReview({ params: { reviewId: review.id } }, adminResponse);
    assert.equal(adminResponse.statusCode, 200);
    assert.equal(deleted, 2);
});

test("admin can update and create reviews while roles remain system-managed", async () => {
    const review = mockReview({ status: "pending" });
    replaceMethod("findOne", () => ({ select: async () => review }));
    let created;
    replaceMethod("create", async (payload) => {
        created = payload;
        return payload;
    });

    const updateResponse = createResponse();
    await updateReview({
        params: { reviewId: review.id },
        body: { review: "An updated client review that is publicly visible." }
    }, updateResponse);

    const createResponseValue = createResponse();
    await createAdminReview({
        body: {
            name: "Admin Added",
            rating: 5,
            review: "A review added and verified by the admin."
        }
    }, createResponseValue);

    assert.equal(updateResponse.statusCode, 200);
    assert.equal(review.status, "approved");
    assert.equal(createResponseValue.statusCode, 201);
    assert.equal(created.status, "approved");
    assert.equal(created.userId, "");
});

test("review schema rejects non-integer and out-of-range ratings", async () => {
    const invalidRating = new Review({
        id: "invalid-rating",
        name: "Client",
        rating: 5.5,
        review: "A sufficiently long review to validate."
    });
    await assert.rejects(invalidRating.validate(), (error) => {
        assert.ok(error.errors.rating);
        return true;
    });
});