import mongoose from "mongoose";

const MAX_LIST_ITEMS = 50;

const requiredText = (maxlength) => ({
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength
});

const isAllowedContactUrl = function (value) {
    if (!value) return true;

    try {
        const url = new URL(value);
        if (url.protocol !== "https:") return false;

        if (this.icon === "Mail") {
            return url.hostname === "mail.google.com"
                && url.pathname === "/mail/"
                && url.searchParams.get("view") === "cm"
                && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(url.searchParams.get("to") || "");
        }

        if (this.icon === "Phone") {
            if (url.hostname === "wa.me") {
                return /^[1-9]\d{7,14}$/.test(url.pathname.slice(1));
            }
            return url.hostname === "api.whatsapp.com"
                && url.pathname === "/send"
                && /^[1-9]\d{7,14}$/.test(url.searchParams.get("phone") || "");
        }
        return false;
    } catch {
        return false;
    }
};

const supportStatSchema = new mongoose.Schema({
    id: { type: String, trim: true, default: () => new mongoose.Types.ObjectId().toString(), maxlength: 100 },
    label: requiredText(160),
    value: requiredText(160)
}, { timestamps: true, strict: "throw" });

const contactInfoSchema = new mongoose.Schema({
    id: { type: String, trim: true, default: () => new mongoose.Types.ObjectId().toString(), maxlength: 100 },
    title: requiredText(160),
    desc: { type: String, trim: true, default: "", maxlength: 1000 },
    value: requiredText(500),
    icon: { type: String, trim: true, default: "", maxlength: 100 },
    contactUrl: {
        type: String,
        trim: true,
        default: "",
        maxlength: 2048,
        validate: {
            validator: isAllowedContactUrl,
            message: "Email cards must use a Gmail compose URL and phone cards must use a WhatsApp URL."
        }
    }
}, { timestamps: true, strict: "throw" });

const faqSchema = new mongoose.Schema({
    id: { type: String, trim: true, default: () => new mongoose.Types.ObjectId().toString(), maxlength: 100 },
    q: requiredText(500),
    a: requiredText(5000)
}, { timestamps: true, strict: "throw" });

const boundedList = (schema) => ({
    type: [schema],
    default: [],
    validate: {
        validator: (items) => items.length <= MAX_LIST_ITEMS,
        message: `Contact lists support at most ${MAX_LIST_ITEMS} items.`
    }
});

const contactPageSchema = new mongoose.Schema({
    badge: { type: String, trim: true, default: "", maxlength: 160 },
    heading: { type: String, trim: true, default: "", maxlength: 300 },
    subheading: { type: String, trim: true, default: "", maxlength: 2000 },
    supportStats: boundedList(supportStatSchema),
    contactInfo: boundedList(contactInfoSchema),
    faqs: boundedList(faqSchema)
}, { _id: false, strict: "throw" });

const contactContentSchema = new mongoose.Schema({
    _id: { type: String, default: "site-contact" },
    contactPage: { type: contactPageSchema, required: true }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

const ContactContent = mongoose.models.ContactContent
    || mongoose.model("ContactContent", contactContentSchema);

export default ContactContent;