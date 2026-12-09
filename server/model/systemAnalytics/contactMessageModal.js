import mongoose from "mongoose";

const contactReplySchema = new mongoose.Schema({
    senderRole: { type: String, enum: ["admin", "client"], required: true },
    senderId: { type: String, required: true, maxlength: 100 },
    senderName: { type: String, required: true, trim: true, maxlength: 120 },
    senderImage: { type: String, trim: true, default: "", maxlength: 2048 },
    message: { type: String, trim: true, default: "", maxlength: 5000 },
    audioUrl: { type: String, trim: true, default: "", maxlength: 2048 },
    audioDurationSeconds: { type: Number, min: 0, max: 120, default: 0 },
    audioMimeType: { type: String, trim: true, default: "", maxlength: 80 },
    createdAt: { type: Date, default: Date.now }
}, { strict: "throw" });

contactReplySchema.pre("validate", function validateReplyContent() {
    if (!this.message?.trim() && !this.audioUrl) {
        this.invalidate("message", "A reply must include text or a voice message.");
    }
});

const contactMessageSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
        type: String,
        trim: true,
        lowercase: true,
        default: "",
        maxlength: 254,
        validate: {
            validator: (value) => !value || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value),
            message: "Enter a valid email address."
        }
    },
    whatsappNumber: {
        type: String,
        required: true,
        trim: true,
        maxlength: 16,
        match: /^\+[1-9]\d{7,14}$/
    },
    profileImage: { type: String, trim: true, default: "", maxlength: 2048 },
    country: { type: String, trim: true, default: "", maxlength: 80 },
    subject: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    status: {
        type: String,
        enum: ["new", "in_progress", "resolved"],
        default: "new"
    },
    userId: { type: String, ref: "User", default: "" },
    replies: { type: [contactReplySchema], default: [] }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

contactMessageSchema.index({ userId: 1 });
contactMessageSchema.index({ "replies.senderId": 1 });

const ContactMessage = mongoose.models.ContactMessage
    || mongoose.model("ContactMessage", contactMessageSchema);

export default ContactMessage;
