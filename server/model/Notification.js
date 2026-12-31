import mongoose from "mongoose";

const notificationSchema = new mongoose.Schema({
    recipientRole: { type: String, enum: ["admin", "client"], required: true },
    recipientEmail: { type: String, required: true, trim: true, lowercase: true, maxlength: 254 },
    type: { type: String, required: true, trim: true, maxlength: 80 },
    title: { type: String, required: true, trim: true, maxlength: 120 },
    message: { type: String, required: true, trim: true, maxlength: 500 },
    href: { type: String, required: true, trim: true, maxlength: 300 },
    readAt: { type: Date, default: null }
}, {
    timestamps: true,
    toJSON: {
        transform: (_document, result) => {
            result.id = result._id.toString();
            delete result._id;
            delete result.__v;
            return result;
        }
    }
});

notificationSchema.index({ recipientRole: 1, recipientEmail: 1, createdAt: -1 });
notificationSchema.index({ recipientRole: 1, recipientEmail: 1, readAt: 1 });

const Notification = mongoose.models.Notification
    || mongoose.model("Notification", notificationSchema);

export default Notification;
