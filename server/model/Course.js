import mongoose from "mongoose";

const instructorSchema = new mongoose.Schema({
    userId: { type: String, trim: true, default: "", select: false },
    name: { type: String, required: true, trim: true },
    role: { type: String, trim: true, default: "" },
    avatar: { type: String, trim: true, default: "" },
    avatarPublicId: { type: String, select: false, default: "" }
}, { _id: false });

const moduleSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    description: { type: String, trim: true, default: "", maxlength: 2000 },
    videoUrl: { type: String, required: true, trim: true },
    type: { type: String, enum: ["youtube", "drive"], default: "youtube" }
}, { _id: false });

const commentSchema = new mongoose.Schema({
    id: { type: String, default: () => new mongoose.Types.ObjectId().toString() },
    userId: { type: String, trim: true, default: "", select: false },
    userName: { type: String, trim: true, default: "" },
    userAvatar: { type: String, trim: true, default: "" },
    date: { type: String, trim: true, default: "" },
    createdAt: { type: Date, default: null },
    comment: { type: String, trim: true, default: "" }
}, { _id: false });

const courseSchema = new mongoose.Schema({
    title: { type: String, required: true, trim: true },
    category: { type: String, required: true, trim: true },
    level: { type: String, trim: true, default: "" },
    duration: { type: String, trim: true, default: "" },
    badge: { type: String, trim: true, default: "" },
    pricePKR: { type: String, required: true, trim: true },
    priceUSD: { type: String, required: true, trim: true },
    instructor: { type: instructorSchema, required: true },
    thumbnail: { type: String, trim: true, default: "" },
    thumbnailPublicId: { type: String, select: false, default: "" },
    shortDesc: { type: String, required: true, trim: true },
    likesCount: { type: Number, min: 0, default: 0 },
    likedBy: { type: [String], default: [], select: false },
    comments: { type: [commentSchema], default: [] },
    modules: {
        type: [moduleSchema],
        required: true,
        validate: {
            validator: (modules) => Array.isArray(modules) && modules.length > 0,
            message: "At least one course module is required"
        }
    }
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_document, result) => {
            result.id = result._id.toString();
            delete result._id;
            delete result.__v;
            delete result.thumbnailPublicId;
            if (result.instructor) {
                delete result.instructor.avatarPublicId;
                delete result.instructor.userId;
            }
            return result;
        }
    }
});

courseSchema.index({ "instructor.userId": 1 });
courseSchema.index({ "comments.userId": 1 });

const Course = mongoose.models.Course || mongoose.model("Course", courseSchema);

export default Course;