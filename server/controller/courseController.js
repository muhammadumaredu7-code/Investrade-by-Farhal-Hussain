import cloudinary from "../config/cloudinary.js";
import Course from "../model/Course.js";

const courseFields = [
    "title", "category", "level", "duration", "badge", "pricePKR",
    "priceUSD", "shortDesc", "likesCount", "comments", "modules"
];
const imageFields = ["thumbnail", "instructorAvatar"];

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
    for (const field of ["comments", "modules"]) {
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
            payload.instructor = instructor;
            if (course?.instructor?.avatarPublicId) oldIds.push(course.instructor.avatarPublicId);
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
            .select("+thumbnailPublicId +instructor.avatarPublicId");
        if (!course) {
            return res.status(404).json({ success: false, message: "Course not found" });
        }

        const payload = getPayload(req.body);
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