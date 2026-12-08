import mongoose from "mongoose";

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
    userId: { type: String, ref: "User", default: "" }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

const ContactMessage = mongoose.models.ContactMessage
    || mongoose.model("ContactMessage", contactMessageSchema);

export default ContactMessage;
