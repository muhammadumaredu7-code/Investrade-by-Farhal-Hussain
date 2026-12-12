import mongoose from "mongoose";

const courseEnrollmentSchema = new mongoose.Schema({
    userId: { type: String, required: true, index: true, ref: "User" },
    customerName: { type: String, required: true, trim: true, maxlength: 100 },
    customerEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    customerImage: { type: String, trim: true, default: "", maxlength: 2048 },
    courseId: { type: mongoose.Schema.Types.ObjectId, required: true, ref: "Course" },
    courseTitle: { type: String, required: true, trim: true, maxlength: 160 },
    courseCategory: { type: String, trim: true, default: "", maxlength: 80 },
    courseLevel: { type: String, trim: true, default: "", maxlength: 80 },
    courseThumbnail: { type: String, trim: true, default: "", maxlength: 2048 },
    instructorName: { type: String, trim: true, default: "", maxlength: 100 },
    pricePKR: { type: String, required: true, trim: true, maxlength: 40 },
    priceUSD: { type: String, trim: true, default: "", maxlength: 40 },
    paymentMethod: { type: String, required: true, enum: ["demo", "admin_grant", "normal", "crypto"] },
    paymentStatus: { type: String, required: true, enum: ["Demo", "Waived", "Paid"] },
    isDemo: { type: Boolean, default: true },
    status: {
        type: String,
        enum: ["PENDING", "ACTIVE", "COMPLETED", "REJECTED"],
        default: "ACTIVE",
        index: true
    },
    progressPercentage: { type: Number, min: 0, max: 100, default: 0 },
    completedModules: { type: Number, min: 0, default: 0 },
    totalModules: { type: Number, min: 0, default: 0 },
    lastWatchedModule: { type: String, trim: true, default: "", maxlength: 160 },
    receiptPdf: { type: Buffer, default: null, select: false },
    receiptAvailable: { type: Boolean, default: false },
    receiptFileName: { type: String, trim: true, default: "", maxlength: 160 },
    receiptGeneratedAt: { type: Date, default: null },
    receiptSentAt: { type: Date, default: null },
    adminEmailsSentAt: { type: Date, default: null },
    adminEmailsSentCount: { type: Number, min: 0, default: 0 }
}, {
    timestamps: true,
    toJSON: {
        transform: (_document, result) => {
            result.id = result._id.toString();
            result.courseId = result.courseId?.toString();
            delete result.receiptPdf;
            delete result._id;
            delete result.__v;
            return result;
        }
    }
});

courseEnrollmentSchema.index({ userId: 1, createdAt: -1 });
courseEnrollmentSchema.index({ status: 1, createdAt: -1 });
courseEnrollmentSchema.index({ courseId: 1, createdAt: -1 });

const CourseEnrollment = mongoose.models.CourseEnrollment
    || mongoose.model("CourseEnrollment", courseEnrollmentSchema);

export default CourseEnrollment;
