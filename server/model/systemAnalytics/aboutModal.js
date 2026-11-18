import mongoose from "mongoose";

const MAX_LIST_ITEMS = 50;
const MAX_FEATURES = 30;
const MAX_LOGO_DATA_LENGTH = 3 * 1024 * 1024;
const requiredText = (maxlength) => ({
    type: String,
    required: true,
    trim: true,
    minlength: 1,
    maxlength
});

const aboutSectionSchema = new mongoose.Schema({
    badge: { type: String, trim: true, default: "", maxlength: 160 },
    heading: { type: String, trim: true, default: "", maxlength: 240 },
    subheading: { type: String, trim: true, default: "", maxlength: 500 },
    paragraph1: { type: String, trim: true, default: "", maxlength: 5000 },
    paragraph2: { type: String, trim: true, default: "", maxlength: 5000 },
    features: {
        type: [{ type: String, trim: true, maxlength: 240 }],
        default: [],
        validate: {
            validator: (features) => features.length <= MAX_FEATURES,
            message: `Homepage About supports at most ${MAX_FEATURES} features.`
        }
    }
}, { _id: false, strict: "throw" });

const aboutHeroSchema = new mongoose.Schema({
    badge: { type: String, trim: true, default: "", maxlength: 160 },
    logoUrl: { type: String, trim: true, default: "", maxlength: MAX_LOGO_DATA_LENGTH },
    title: { type: String, trim: true, default: "", maxlength: 300 },
    description: { type: String, trim: true, default: "", maxlength: 5000 }
}, { _id: false, strict: "throw" });

const statSchema = new mongoose.Schema({
    id: { type: String, trim: true, default: () => new mongoose.Types.ObjectId().toString(), maxlength: 100 },
    value: requiredText(120),
    label: requiredText(200),
    sub: { type: String, trim: true, default: "", maxlength: 300 }
}, { timestamps: true, strict: "throw" });

const storySchema = new mongoose.Schema({
    id: { type: String, trim: true, default: () => new mongoose.Types.ObjectId().toString(), maxlength: 100 },
    title: requiredText(200),
    content: requiredText(5000)
}, { timestamps: true, strict: "throw" });

const valueSchema = new mongoose.Schema({
    id: { type: String, trim: true, default: () => new mongoose.Types.ObjectId().toString(), maxlength: 100 },
    title: requiredText(200),
    description: requiredText(2000),
    icon: { type: String, trim: true, default: "", maxlength: 100 }
}, { timestamps: true, strict: "throw" });

const timelineSchema = new mongoose.Schema({
    id: { type: String, trim: true, default: () => new mongoose.Types.ObjectId().toString(), maxlength: 100 },
    year: requiredText(40),
    title: requiredText(200),
    desc: requiredText(2000)
}, { timestamps: true, strict: "throw" });

const boundedList = (schema) => ({
    type: [schema],
    default: [],
    validate: {
        validator: (items) => items.length <= MAX_LIST_ITEMS,
        message: `About page lists support at most ${MAX_LIST_ITEMS} items.`
    }
});

const aboutPageSchema = new mongoose.Schema({
    hero: { type: aboutHeroSchema, default: () => ({}) },
    stats: boundedList(statSchema),
    detailedStory: boundedList(storySchema),
    values: boundedList(valueSchema),
    timeline: boundedList(timelineSchema)
}, { _id: false, strict: "throw" });

const aboutContentSchema = new mongoose.Schema({
    _id: { type: String, default: "site-about" },
    aboutSection: { type: aboutSectionSchema, required: true },
    aboutPage: { type: aboutPageSchema, required: true }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

const AboutContent = mongoose.models.AboutContent
    || mongoose.model("AboutContent", aboutContentSchema);

export default AboutContent;