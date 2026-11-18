import mongoose from "mongoose";

const communityPageSchema = new mongoose.Schema({
    _id: { type: String, default: "site-community" },
    badge: { type: String, required: true, trim: true, minlength: 1, maxlength: 160 },
    heading: { type: String, required: true, trim: true, minlength: 1, maxlength: 240 },
    subheading: { type: String, required: true, trim: true, minlength: 1, maxlength: 1000 }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

const CommunityContent = mongoose.models.CommunityContent
    || mongoose.model("CommunityContent", communityPageSchema);

export default CommunityContent;