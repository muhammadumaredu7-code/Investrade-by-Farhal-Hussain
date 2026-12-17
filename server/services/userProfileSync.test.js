import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import Blog from "../model/systemAnalytics/blogsModal.js";
import CommunityPost from "../model/systemAnalytics/communityPostModal.js";
import ContactMessage from "../model/systemAnalytics/contactMessageModal.js";
import Course from "../model/Course.js";
import CourseEnrollment from "../model/CourseEnrollment.js";
import { ProductPurchase, VipSubscription } from "../model/Product.js";
import Review from "../model/Review.js";
import { syncUserProfileReferences } from "./userProfileSync.js";

const models = [
    Blog,
    CommunityPost,
    ContactMessage,
    Course,
    CourseEnrollment,
    ProductPurchase,
    Review,
    VipSubscription
];
const originalMethods = new Map();

const replaceUpdateMany = (model, implementation) => {
    if (!originalMethods.has(model)) {
        originalMethods.set(model, Object.getOwnPropertyDescriptor(model, "updateMany"));
    }
    model.updateMany = implementation;
};

afterEach(() => {
    for (const [model, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(model, "updateMany", descriptor);
        else delete model.updateMany;
    }
    originalMethods.clear();
});

test("profile changes persist across user-linked display snapshots", async () => {
    const calls = [];
    for (const model of models) {
        replaceUpdateMany(model, async (filter, update, options) => {
            calls.push({ model: model.modelName, filter, update, options });
            return { acknowledged: true };
        });
    }

    await syncUserProfileReferences({
        _id: "member-1",
        name: "Updated Member",
        email: "member@example.com",
        image: "https://images.example.com/new-avatar.png",
        contact: "+923001234567",
        country: "Pakistan"
    }, {
        _id: "member-1",
        name: "Old Member",
        image: "https://images.example.com/old-avatar.png"
    });

    assert.equal(calls.length, 12);
    assert.ok(calls.some(({ model, filter, update }) => (
        model === "ContactMessage"
        && filter.userId === "member-1"
        && update.$set.profileImage === "https://images.example.com/new-avatar.png"
        && update.$set.whatsappNumber === "+923001234567"
    )));
    assert.ok(calls.some(({ model, filter, update, options }) => (
        model === "ContactMessage"
        && filter["replies.senderId"] === "member-1"
        && update.$set["replies.$[reply].senderName"] === "Updated Member"
        && options.arrayFilters[0]["reply.senderId"] === "member-1"
    )));
    assert.ok(calls.some(({ model, update }) => (
        model === "CourseEnrollment"
        && update.$set.customerName === "Updated Member"
        && update.$set.customerImage === "https://images.example.com/new-avatar.png"
    )));
    assert.ok(calls.some(({ model, filter, update }) => (
        model === "Review"
        && filter.userId === "member-1"
        && update.$set.name === "Updated Member"
        && update.$set.image === "https://images.example.com/new-avatar.png"
        && update.$set.location === "Pakistan"
        && update.$set.role === "Investrade Client"
    )));
    assert.ok(calls.some(({ model, filter }) => (
        model === "Course"
        && filter.$or?.some((entry) => entry["instructor.avatar"] === "https://images.example.com/old-avatar.png")
    )));
});

test("profile sync reports database write failures instead of hiding them", async () => {
    for (const model of models) {
        replaceUpdateMany(model, async () => {
            if (model === CommunityPost) throw new Error("database write failed");
            return { acknowledged: true };
        });
    }

    await assert.rejects(
        syncUserProfileReferences({ _id: "member-1", name: "Member", image: "" }),
        AggregateError
    );
});
