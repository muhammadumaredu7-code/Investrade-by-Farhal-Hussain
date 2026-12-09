import cloudinary from "../config/cloudinary.js";
import mongoose from "mongoose";
import Course from "../model/Course.js";

const courseFields = [
    "title", "category", "level", "duration", "badge", "pricePKR",
    "priceUSD", "shortDesc", "modules"
];

const getUploaderName = (user) => user?.name?.trim()
    || user?.username?.trim()
    || user?.email?.split("@")[0]
    || "Course Instructor";

const parseJsonField = (value, fieldName) => {
    if (typeof value !== "string") return value;
    try {
        return JSON.parse(value);
    } catch {
        throw new Error(`Invalid JSON in ${fieldName}`);
    }
};

const getPayload = (body = {}) => {
    const payload = {};
    for (const field of courseFields) {
        if (body[field] !== undefined) payload[field] = body[field];
    }

    if (body.instructor !== undefined) {
        payload.instructor = parseJsonField(body.instructor, "instructor");
    } else if (body.instructorName !== undefined || body.instructorRole !== undefined) {
        payload.instructor = {
            name: body.instructorName,
            role: body.instructorRole,
            avatar: body.instructorAvatar
        };
    }
    for (const field of ["modules"]) {
        if (payload[field] !== undefined) payload[field] = parseJsonField(payload[field], field);
    }
    return payload;
};

const uploadBuffer = (buffer, folder) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
        { folder, resource_type: "image" },
        (error, result) => error ? reject(error) : resolve(result)
    );
    stream.end(buffer);
});

const uploadImage = async (file, value, folder) => {
    if (file) return uploadBuffer(file.buffer, folder);
    if (typeof value !== "string" || value.trim() === "") return null;
    if (/^data:image\/[^;]+;base64,/i.test(value)) {
        return cloudinary.uploader.upload(value, { folder, resource_type: "image" });
    }
    if (/^https?:\/\//i.test(value)) {
        return cloudinary.uploader.upload(value, { folder, resource_type: "image" });
    }
    throw new Error("Image must be an uploaded image file or a valid image URL");
};

const getFiles = (req) => ({
    thumbnail: req.files?.thumbnail?.[0],
    instructorAvatar: req.files?.instructorAvatar?.[0]
});

const deleteCloudinaryAsset = async (publicId) => {
    if (!publicId) return;
    try {
        await cloudinary.uploader.destroy(publicId, { resource_type: "image" });
    } catch (error) {
        console.error(`Unable to delete Cloudinary asset ${publicId}:`, error.message);
    }
};

const cleanupUploadedAssets = async (assets) => {
    await Promise.all(assets.map((asset) => deleteCloudinaryAsset(asset?.public_id)));
};

const cleanupReplacedImages = async (oldIds, newIds) => {
    await Promise.all(oldIds
        .filter((publicId) => publicId && !newIds.includes(publicId))
        .map(deleteCloudinaryAsset));
};

const getImageUpdate = async (req, payload, course = null) => {
    const files = getFiles(req);
    const uploaded = [];
    const oldIds = [];
    const newIds = [];
    const thumbnailProvided = Boolean(files.thumbnail) || req.body.thumbnail !== undefined;
    const avatarProvided = Boolean(files.instructorAvatar)
        || req.body.instructorAvatar !== undefined
        || payload.instructor?.avatar !== undefined;

    try {
        if (thumbnailProvided) {
            const result = await uploadImage(files.thumbnail, req.body.thumbnail, "investrade/courses/thumbnails");
            if (result) {
                payload.thumbnail = result.secure_url;
                payload.thumbnailPublicId = result.public_id;
                uploaded.push(result);
                newIds.push(result.public_id);
            } else {
                payload.thumbnail = "";
                payload.thumbnailPublicId = "";
            }
            if (course?.thumbnailPublicId) oldIds.push(course.thumbnailPublicId);
        }

        if (avatarProvided) {
            const instructor = payload.instructor || (course ? course.instructor.toObject() : {});
            if (course) {
                instructor.userId = course.instructor.userId || "";
                instructor.name = course.instructor.name;
                instructor.avatar = course.instructor.avatar;
                instructor.avatarPublicId = course.instructor.avatarPublicId || "";
            } else if (req.user) {
                instructor.name = getUploaderName(req.user);
                instructor.avatar = req.user.image || "";
                instructor.avatarPublicId = "";
            } else {
                const avatarValue = req.body.instructorAvatar ?? instructor.avatar;
                const result = await uploadImage(files.instructorAvatar, avatarValue, "investrade/courses/instructors");
                if (result) {
                    instructor.avatar = result.secure_url;
                    instructor.avatarPublicId = result.public_id;
                    uploaded.push(result);
                    newIds.push(result.public_id);
                } else {
                    instructor.avatar = "";
                    instructor.avatarPublicId = "";
                }
                if (course?.instructor?.avatarPublicId) oldIds.push(course.instructor.avatarPublicId);
            }
            payload.instructor = instructor;
        }
        return { uploaded, oldIds, newIds };
    } catch (error) {
        await cleanupUploadedAssets(uploaded);
        throw error;
    }
};

const isNotFoundError = (error) => error.name === "CastError";
const isBadRequestError = (error) => error.name === "ValidationError" || error.message.startsWith("Invalid JSON")
    || error.message.startsWith("Image must");

const serializeInteraction = (course, currentUser = null) => {
    const userId = String(currentUser?._id ?? currentUser ?? "");
    const user = currentUser && typeof currentUser === "object" ? currentUser : null;
    const currentUserName = user?.name?.trim() || user?.username?.trim() || "Student";
    return {
        likesCount: Number(course.likesCount) || 0,
        likedByMe: Boolean(userId && course.likedBy?.some((likedById) => String(likedById) === userId)),
        comments: (course.comments || []).map((comment) => {
            const isCurrentUserComment = user && String(comment.userId || "") === userId;
            return {
                id: comment.id || comment._id?.toString?.() || "",
                userName: isCurrentUserComment ? currentUserName : comment.userName || "Student",
                userAvatar: isCurrentUserComment ? user.image || "" : comment.userAvatar || "",
                date: comment.date || "",
                createdAt: comment.createdAt || null,
                comment: comment.comment || ""
            };
        })
    };
};

const respondWithInteractionError = (res, error, fallbackMessage) => {
    if (isNotFoundError(error)) {
        return res.status(404).json({ success: false, message: "Course not found." });
    }
    console.error(fallbackMessage, { name: error.name, code: error.code });
    return res.status(500).json({ success: false, message: fallbackMessage });
};

export const getCourseInteractions = async (req, res) => {
    try {
        const course = await Course.findById(req.params.courseId)
            .select("likesCount comments +likedBy");
        if (!course) {
            return res.status(404).json({ success: false, message: "Course not found." });
        }
        return res.status(200).json({
            success: true,
            interaction: serializeInteraction(course, req.user)
        });
    } catch (error) {
        return respondWithInteractionError(res, error, "Unable to load course feedback.");
    }
};

export const setCourseLike = async (req, res) => {
    if (typeof req.body?.liked !== "boolean") {
        return res.status(400).json({ success: false, message: "Choose whether to like or unlike this course." });
    }

    const userId = String(req.user._id);
    const shouldLike = req.body.liked;
    const filter = {
        _id: req.params.courseId,
        likedBy: shouldLike ? { $ne: userId } : userId
    };
    const update = shouldLike
        ? { $addToSet: { likedBy: userId }, $inc: { likesCount: 1 } }
        : { $pull: { likedBy: userId }, $inc: { likesCount: -1 } };

    try {
        let course = await Course.findOneAndUpdate(filter, update, { new: true })
            .select("likesCount comments +likedBy");
        if (!course) {
            course = await Course.findById(req.params.courseId)
                .select("likesCount comments +likedBy");
        }
        if (!course) {
            return res.status(404).json({ success: false, message: "Course not found." });
        }
        return res.status(200).json({
            success: true,
            interaction: serializeInteraction(course, req.user)
        });
    } catch (error) {
        return respondWithInteractionError(res, error, "Unable to update your course like.");
    }
};

export const addCourseComment = async (req, res) => {
    const commentText = typeof req.body?.comment === "string" ? req.body.comment.trim() : "";
    if (!commentText) {
        return res.status(400).json({ success: false, message: "Write a comment before posting." });
    }
    if (commentText.length > 2000) {
        return res.status(400).json({ success: false, message: "Comments must be 2,000 characters or fewer." });
    }

    const createdAt = new Date();
    const userName = req.user.name?.trim() || req.user.username?.trim() || "Student";
    const newComment = {
        id: new mongoose.Types.ObjectId().toString(),
        userId: String(req.user._id),
        userName,
        userAvatar: req.user.image || "",
        date: createdAt.toISOString(),
        createdAt,
        comment: commentText
    };

    try {
        const course = await Course.findByIdAndUpdate(
            req.params.courseId,
            { $push: { comments: { $each: [newComment], $position: 0 } } },
            { new: true, runValidators: true }
        ).select("likesCount comments +likedBy");
        if (!course) {
            return res.status(404).json({ success: false, message: "Course not found." });
        }
        return res.status(201).json({
            success: true,
            interaction: serializeInteraction(course, req.user),
            message: "Comment posted."
        });
    } catch (error) {
        return respondWithInteractionError(res, error, "Unable to post your course comment.");
    }
};

export const listCourses = async (req, res) => {
    try {
        const filter = {};
        if (req.query.category) filter.category = req.query.category;
        if (req.query.search) {
            const search = String(req.query.search).trim();
            if (search) {
                const escapedSearch = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
                filter.$or = [
                    { title: new RegExp(escapedSearch, "i") },
                    { category: new RegExp(escapedSearch, "i") },
                    { shortDesc: new RegExp(escapedSearch, "i") }
                ];
            }
        }

        const courses = await Course.find(filter)
            .select("+thumbnailPublicId +instructor.avatarPublicId")
            .sort({ createdAt: -1 });
        return res.status(200).json({ success: true, count: courses.length, courses });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getCourseById = async (req, res) => {
    try {
        const course = await Course.findById(req.params.courseId)
            .select("+thumbnailPublicId +instructor.avatarPublicId");
        if (!course) {
            return res.status(404).json({ success: false, message: "Course not found" });
        }
        return res.status(200).json({ success: true, course });
    } catch (error) {
        if (isNotFoundError(error)) {
            return res.status(404).json({ success: false, message: "Course not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const createCourse = async (req, res) => {
    let uploaded = [];
    try {
        const payload = getPayload(req.body);
        const instructorRole = typeof payload.instructor?.role === "string"
            ? payload.instructor.role.trim()
            : "";
        payload.instructor = {
            ...payload.instructor,
            userId: String(req.user._id),
            name: getUploaderName(req.user),
            role: instructorRole || "Course Instructor",
            avatar: req.user.image || ""
        };
        const images = await getImageUpdate(req, payload);
        uploaded = images.uploaded;
        const course = await Course.create(payload);
        return res.status(201).json({ success: true, course });
    } catch (error) {
        await cleanupUploadedAssets(uploaded);
        return res.status(isBadRequestError(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const updateCourse = async (req, res) => {
    let uploaded = [];
    try {
        const course = await Course.findById(req.params.courseId)
            .select("+thumbnailPublicId +instructor.avatarPublicId +instructor.userId");
        if (!course) {
            return res.status(404).json({ success: false, message: "Course not found" });
        }

        const payload = getPayload(req.body);
        if (payload.instructor && course.instructor?.userId && !payload.instructor.userId) {
            payload.instructor.userId = course.instructor.userId;
        }
        const images = await getImageUpdate(req, payload, course);
        uploaded = images.uploaded;
        Object.assign(course, payload);
        await course.save();
        await cleanupReplacedImages(images.oldIds, images.newIds);
        return res.status(200).json({ success: true, course });
    } catch (error) {
        await cleanupUploadedAssets(uploaded);
        if (isNotFoundError(error)) {
            return res.status(404).json({ success: false, message: "Course not found" });
        }
        return res.status(isBadRequestError(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const deleteCourse = async (req, res) => {
    try {
        const course = await Course.findById(req.params.courseId)
            .select("+thumbnailPublicId +instructor.avatarPublicId");
        if (!course) {
            return res.status(404).json({ success: false, message: "Course not found" });
        }

        const publicIds = [
            course.thumbnailPublicId,
            course.instructor?.avatarPublicId
        ].filter(Boolean);
        await course.deleteOne();
        await cleanupUploadedAssets(publicIds.map((public_id) => ({ public_id })));
        return res.status(200).json({
            success: true,
            message: "Course deleted successfully"
        });
    } catch (error) {
        if (isNotFoundError(error)) {
            return res.status(404).json({ success: false, message: "Course not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};