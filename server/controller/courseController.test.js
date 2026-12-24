import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import Course from "../model/Course.js";
import {
    addCourseComment,
    createCourse,
    getCourseInteractions,
    setCourseLike,
    updateCourse
} from "./courseController.js";

const originalMethods = new Map();

const replaceMethod = (target, method, implementation) => {
    if (!originalMethods.has(method)) {
        originalMethods.set(method, Object.getOwnPropertyDescriptor(target, method));
    }
    target[method] = implementation;
};

const restoreMethods = () => {
    for (const [method, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(Course, method, descriptor);
        else delete Course[method];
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

afterEach(restoreMethods);

test("course interactions return persisted counts and sanitized comments", async () => {
    replaceMethod(Course, "findById", () => ({
        select: async () => ({
            likesCount: 4,
            likedBy: ["member-1"],
            comments: [{
                id: "comment-1",
                userId: "member-1",
                userName: "A Student",
                userAvatar: "https://example.com/avatar.png",
                date: "2026-11-30T10:00:00.000Z",
                createdAt: new Date("2026-11-30T10:00:00.000Z"),
                comment: "Helpful course"
            }]
        })
    }));

    const response = createResponse();
    await getCourseInteractions({
        params: { courseId: "course-1" },
        user: {
            _id: "member-1",
            name: "Updated Student",
            username: "updated-student",
            image: "https://example.com/updated-avatar.png"
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.interaction.likesCount, 4);
    assert.equal(response.body.interaction.likedByMe, true);
    assert.equal(response.body.interaction.comments[0].comment, "Helpful course");
    assert.equal(response.body.interaction.comments[0].userName, "Updated Student");
    assert.equal(response.body.interaction.comments[0].userAvatar, "https://example.com/updated-avatar.png");
    assert.equal("userId" in response.body.interaction.comments[0], false);
});

test("course creation snapshots the authenticated uploader's profile as instructor", async () => {
    let createdCourse;
    replaceMethod(Course, "create", async (payload) => {
        createdCourse = payload;
        return payload;
    });

    const response = createResponse();
    await createCourse({
        user: {
            _id: "admin-1",
            name: "Course Uploader",
            username: "uploader",
            email: "uploader@example.com",
            image: "https://example.com/uploader.png"
        },
        body: {
            title: "Course",
            modules: JSON.stringify([{
                title: "Module one",
                description: "A practical introduction",
                videoUrl: "https://youtu.be/module-one",
                type: "youtube"
            }]),
            instructor: JSON.stringify({
                name: "Untrusted submitted name",
                role: "Senior Instructor",
                avatar: "https://example.com/other.png"
            })
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdCourse.instructor.name, "Course Uploader");
    assert.equal(createdCourse.instructor.userId, "admin-1");
    assert.equal(createdCourse.instructor.avatar, "https://example.com/uploader.png");
    assert.equal(createdCourse.instructor.avatarPublicId, "");
    assert.equal(createdCourse.instructor.role, "Senior Instructor");
    assert.equal(createdCourse.modules[0].description, "A practical introduction");
});

test("course edits retain the saved instructor profile", async () => {
    const course = {
        title: "Original course",
        instructor: {
            name: "Original Uploader",
            role: "Course Instructor",
            avatar: "https://example.com/original.png",
            avatarPublicId: "",
            toObject() {
                return { ...this };
            }
        },
        async save() {
            return this;
        }
    };
    replaceMethod(Course, "findById", () => ({
        select: async () => course
    }));

    const response = createResponse();
    await updateCourse({
        params: { courseId: "course-1" },
        body: {
            title: "Updated course",
            instructor: JSON.stringify({
                name: "Different Uploader",
                role: "Lead Instructor",
                avatar: "https://example.com/different.png"
            })
        },
        user: { _id: "admin-2", name: "Different Uploader", image: "https://example.com/different.png" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(course.title, "Updated course");
    assert.equal(course.instructor.name, "Original Uploader");
    assert.equal(course.instructor.avatar, "https://example.com/original.png");
    assert.equal(course.instructor.role, "Lead Instructor");
});

test("course likes are saved once per signed-in user", async () => {
    let updateCall;
    replaceMethod(Course, "findOneAndUpdate", (filter, update, options) => {
        updateCall = { filter, update, options };
        return {
            select: async () => ({ likesCount: 1, likedBy: ["member-1"], comments: [] })
        };
    });

    const response = createResponse();
    await setCourseLike({
        params: { courseId: "course-1" },
        body: { liked: true },
        user: { _id: "member-1" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(updateCall.filter, { _id: "course-1", likedBy: { $ne: "member-1" } });
    assert.deepEqual(updateCall.update, {
        $addToSet: { likedBy: "member-1" },
        $inc: { likesCount: 1 }
    });
    assert.equal(response.body.interaction.likedByMe, true);
    assert.equal(response.body.interaction.likesCount, 1);
});

test("course unlikes remove only the signed-in user's like", async () => {
    let updateCall;
    replaceMethod(Course, "findOneAndUpdate", (filter, update) => {
        updateCall = { filter, update };
        return {
            select: async () => ({ likesCount: 0, likedBy: [], comments: [] })
        };
    });

    const response = createResponse();
    await setCourseLike({
        params: { courseId: "course-1" },
        body: { liked: false },
        user: { _id: "member-1" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(updateCall.filter, { _id: "course-1", likedBy: "member-1" });
    assert.deepEqual(updateCall.update, {
        $pull: { likedBy: "member-1" },
        $inc: { likesCount: -1 }
    });
    assert.equal(response.body.interaction.likedByMe, false);
    assert.equal(response.body.interaction.likesCount, 0);
});

test("course comments use the authenticated profile and persist trimmed text", async () => {
    let updateCall;
    const postedComment = {
        id: "comment-1",
        userId: "member-1",
        userName: "A Student",
        userAvatar: "https://example.com/avatar.png",
        date: "2026-11-30T10:00:00.000Z",
        createdAt: new Date("2026-11-30T10:00:00.000Z"),
        comment: "A useful explanation"
    };
    replaceMethod(Course, "findByIdAndUpdate", (courseId, update, options) => {
        updateCall = { courseId, update, options };
        return {
            select: async () => ({ likesCount: 0, likedBy: [], comments: [postedComment] })
        };
    });

    const response = createResponse();
    await addCourseComment({
        params: { courseId: "course-1" },
        body: { comment: "  A useful explanation  " },
        user: {
            _id: "member-1",
            name: "A Student",
            username: "student",
            image: "https://example.com/avatar.png"
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(updateCall.courseId, "course-1");
    assert.equal(updateCall.update.$push.comments.$each[0].userId, "member-1");
    assert.equal(updateCall.update.$push.comments.$each[0].userName, "A Student");
    assert.equal(updateCall.update.$push.comments.$each[0].comment, "A useful explanation");
    assert.equal(response.body.interaction.comments[0].comment, "A useful explanation");
});

test("course comments reject blank text", async () => {
    const response = createResponse();
    await addCourseComment({
        params: { courseId: "course-1" },
        body: { comment: "   " },
        user: { _id: "member-1" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /Write a comment/);
});
