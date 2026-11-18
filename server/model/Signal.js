import mongoose from "mongoose";

const signalSchema = new mongoose.Schema({
    marketId: {
        type: String,
        required: true,
        enum: ["forex", "psx", "pmex"]
    },
    pair: { type: String, required: true, trim: true },
    type: { type: String, required: true, trim: true },
    entry: { type: String, required: true, trim: true },
    tp1: { type: String, trim: true, default: "" },
    tp2: { type: String, trim: true, default: "" },
    tp3: { type: String, trim: true, default: "" },
    sl: { type: String, required: true, trim: true },
    rrRatio: { type: String, trim: true, default: "1:2.5" },
    status: {
        type: String,
        required: true,
        enum: ["PENDING", "ACTIVE", "TP HIT", "SL HIT", "ALL TP HIT", "CLOSED"]
    },
    analyst: { type: String, trim: true, default: "System Administrator" },
    notes: { type: String, trim: true, default: "" },
    entryHit: { type: Boolean, default: false },
    tp1Hit: { type: Boolean, default: false },
    tp2Hit: { type: Boolean, default: false },
    tp3Hit: { type: Boolean, default: false },
    closed: { type: Boolean, default: false },
    publishedAt: { type: Date, default: Date.now },
    time: { type: String, trim: true, default: "" }
}, {
    timestamps: true,
    toJSON: {
        virtuals: true,
        transform: (_document, result) => {
            result.id = result._id.toString();
            delete result._id;
            delete result.__v;
            return result;
        }
    }
});

const Signal = mongoose.models.Signal || mongoose.model("Signal", signalSchema);

export default Signal;