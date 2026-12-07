import mongoose from "mongoose";

const communityPageSchema = new mongoose.Schema({
    _id: { type: String, default: "site-community" },
    badge: { type: String, required: true, trim: true, minlength: 1, maxlength: 160, default: "Traders Social Hub" },
    heading: { type: String, required: true, trim: true, minlength: 1, maxlength: 240, default: "Investrade Trader Community" },
    subheading: {
        type: String,
        required: true,
        trim: true,
        minlength: 1,
        maxlength: 1000,
        default: "Connect with 50,000+ verified traders worldwide. Share trade setups, discuss market trends, and get feedback from certified analysts."
    }
}, {
    timestamps: true,
    versionKey: false,
    strict: "throw"
});

const CommunityContent = mongoose.models.CommunityContent
    || mongoose.model("CommunityContent", communityPageSchema);

export default CommunityContent;