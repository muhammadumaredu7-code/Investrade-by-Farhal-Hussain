import mongoose from "mongoose";

const MAX_LEGAL_FILE_SIZE = 20 * 1024 * 1024;
const MAX_FOOTER_LOGO_LENGTH = 550_000;
const allowedHref = (value) => /^(?:#|\/(?!\/)|https?:\/\/|mailto:|tel:)/i.test(value);

const linkSchema = new mongoose.Schema({
    label: { type: String, required: true, trim: true, maxlength: 120 },
    href: { type: String, required: true, trim: true, maxlength: 2048, validate: allowedHref }
}, { timestamps: true });

const socialLinkSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 80 },
    href: { type: String, required: true, trim: true, maxlength: 2048, validate: allowedHref },
    handle: { type: String, trim: true, default: "", maxlength: 160 }
}, { timestamps: true });

const communityGroupSchema = new mongoose.Schema({
    name: { type: String, required: true, trim: true, maxlength: 120 },
    href: { type: String, required: true, trim: true, maxlength: 2048, validate: allowedHref }
}, { timestamps: true });

const legalLinkSchema = new mongoose.Schema({
    label: { type: String, required: true, trim: true, maxlength: 120 },
    fileId: { type: String, required: true, trim: true, maxlength: 255 },
    fileName: { type: String, required: true, trim: true, maxlength: 255 },
    fileType: {
        type: String,
        required: true,
        trim: true,
        enum: ["application/pdf", "image/jpeg", "image/png", "image/webp", "image/gif"]
    },
    fileSize: { type: Number, required: true, min: 1, max: MAX_LEGAL_FILE_SIZE },
    fileUrl: { type: String, required: true, trim: true, maxlength: 2048, match: /^https:\/\//i },
    resourceType: { type: String, required: true, enum: ["image", "raw"] }
}, { timestamps: true });

const footerSchema = new mongoose.Schema({
    _id: { type: String, default: "site-footer" },
    brandName: { type: String, trim: true, default: "Investrade", maxlength: 120 },
    logoUrl: {
        type: String,
        trim: true,
        default: "",
        maxlength: MAX_FOOTER_LOGO_LENGTH,
        match: /^(?:$|https?:\/\/|data:image\/(?:jpeg|png|webp|gif);base64,)/i
    },
    logoAlt: { type: String, trim: true, default: "Investrade Logo", maxlength: 120 },
    aboutTitle: { type: String, trim: true, default: "About Us", maxlength: 120 },
    aboutLinkText: { type: String, trim: true, default: "Read More", maxlength: 120 },
    aboutLinkHref: { type: String, trim: true, default: "/about", maxlength: 2048, validate: allowedHref },
    usefulLinksTitle: { type: String, trim: true, default: "Useful Links", maxlength: 120 },
    socialLinksTitle: { type: String, trim: true, default: "Connect with us", maxlength: 120 },
    communityGroupsTitle: { type: String, trim: true, default: "Join Our Groups", maxlength: 120 },
    disclaimerTitle: { type: String, trim: true, default: "Disclaimer", maxlength: 120 },
    copyrightSuffix: { type: String, trim: true, default: ". All Rights Reserved.", maxlength: 200 },
    aboutText: { type: String, trim: true, default: "", maxlength: 5000 },
    usefulLinks: { type: [linkSchema], default: [] },
    socialLinks: { type: [socialLinkSchema], default: [] },
    communityGroups: { type: [communityGroupSchema], default: [] },
    legalLinks: { type: [legalLinkSchema], default: [] },
    disclaimer: { type: String, trim: true, default: "", maxlength: 10000 }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

const FooterContent = mongoose.models.FooterContent
    || mongoose.model("FooterContent", footerSchema);

export default FooterContent;