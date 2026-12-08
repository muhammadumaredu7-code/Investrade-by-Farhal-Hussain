import mongoose from "mongoose";

const contactMessageSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 120 },
    email: {
        type: String,
        required: true,
        trim: true,
        lowercase: true,
        maxlength: 254,
        match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/
    },
    subject: { type: String, required: true, trim: true, maxlength: 160 },
    message: { type: String, required: true, trim: true, maxlength: 5000 },
    status: {
        type: String,
        enum: ["new", "in_progress", "resolved"],
        default: "new"
    },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

const ContactMessage = mongoose.models.ContactMessage
    || mongoose.model("ContactMessage", contactMessageSchema);

export default ContactMessage;
