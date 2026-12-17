import mongoose from "mongoose";

const requiredText = (maxlength) => ({
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength
});

const optionalText = (maxlength, defaultValue = "") => ({
    type: String,
    trim: true,
    default: defaultValue,
    maxlength
});

const heroSchema = new mongoose.Schema({
    badge: requiredText(160),
    headingStatic: requiredText(200),
    headingHighlight: requiredText(200),
    subtitle: requiredText(2000)
}, { _id: false, strict: "throw" });

const serviceSchema = new mongoose.Schema({
    id: requiredText(100),
    href: requiredText(500),
    title: requiredText(200),
    badge: requiredText(200),
    subtitle: requiredText(200),
    description: requiredText(5000),
    highlights: {
        type: [String],
        default: [],
        validate: {
            validator: (items) => items.length <= 12,
            message: "A service supports at most 12 highlights."
        }
    },
    cta: requiredText(200)
}, { timestamps: true, strict: "throw" });

const stepSchema = new mongoose.Schema({
    id: requiredText(100),
    step: requiredText(20),
    title: requiredText(200),
    desc: requiredText(5000),
    badge: requiredText(200)
}, { timestamps: true, strict: "throw" });

const benefitSchema = new mongoose.Schema({
    id: requiredText(100),
    title: requiredText(200),
    desc: requiredText(2000)
}, { timestamps: true, strict: "throw" });

const freeSignalsSchema = new mongoose.Schema({
    badge: requiredText(200),
    title: requiredText(200),
    titleHighlight: requiredText(200),
    description: requiredText(5000),
    accountButtonLabel: requiredText(200),
    contactButtonLabel: requiredText(200),
    steps: {
        type: [stepSchema],
        default: [],
        validate: {
            validator: (items) => items.length <= 12,
            message: "The free-signal section supports at most 12 steps."
        }
    }
}, { _id: false, strict: "throw" });

const partnerSchema = new mongoose.Schema({
    badge: requiredText(200),
    title: requiredText(200),
    titleHighlight: requiredText(300),
    description: requiredText(5000),
    buttonLabel: requiredText(200),
    whatsappNumber: {
        type: String,
        trim: true,
        required: true,
        maxlength: 25,
        validate: {
            validator: (value) => /^\+[1-9]\d{7,14}$/.test(value),
            message: "WhatsApp number must include a country code, for example +923001234567."
        }
    },
    whatsappMessage: requiredText(5000),
    benefits: {
        type: [benefitSchema],
        default: [],
        validate: {
            validator: (items) => items.length <= 12,
            message: "The partnership section supports at most 12 benefits."
        }
    }
}, { _id: false, strict: "throw" });

const multicardsPageSchema = new mongoose.Schema({
    hero: { type: heroSchema, required: true },
    services: {
        type: [serviceSchema],
        default: [],
        validate: {
            validator: (items) => items.length <= 20,
            message: "Multicards supports at most 20 services."
        }
    },
    freeSignals: { type: freeSignalsSchema, required: true },
    partnerSection: { type: partnerSchema, required: true }
}, { _id: false, strict: "throw" });

const multicardsContentSchema = new mongoose.Schema({
    _id: { type: String, default: "site-multicards" },
    multicardsPage: { type: multicardsPageSchema, required: true }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

const MulticardsContent = mongoose.models.MulticardsContent
    || mongoose.model("MulticardsContent", multicardsContentSchema);

export default MulticardsContent;
