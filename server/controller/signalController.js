import Signal from "../model/Signal.js";

const editableFields = [
    "marketId", "pair", "type", "entry", "tp1", "tp2", "tp3",
    "sl", "rrRatio", "status", "analyst", "notes",
    "entryHit", "tp1Hit", "tp2Hit", "tp3Hit", "closed", "publishedAt", "time"
];

const getPayload = (body = {}) => {
    const payload = {};
    for (const field of editableFields) {
        if (body[field] !== undefined) payload[field] = body[field];
    }
    return payload;
};

export const listSignals = async (req, res) => {
    try {
        const filter = {};
        if (req.query.marketId) filter.marketId = req.query.marketId;
        if (req.query.status) filter.status = req.query.status.toUpperCase();
        if (req.query.type) filter.type = new RegExp(req.query.type, "i");

        const signals = await Signal.find(filter).sort({ publishedAt: -1, createdAt: -1 });
        return res.status(200).json({ success: true, count: signals.length, signals });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getSignalById = async (req, res) => {
    try {
        const signal = await Signal.findById(req.params.signalId);
        if (!signal) {
            return res.status(404).json({ success: false, message: "Signal not found" });
        }
        return res.status(200).json({ success: true, signal });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Signal not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const createSignal = async (req, res) => {
    try {
        const payload = getPayload(req.body);
        payload.status = "PENDING";
        payload.entryHit = false;
        payload.tp1Hit = false;
        payload.tp2Hit = false;
        payload.tp3Hit = false;
        payload.closed = false;
        payload.publishedAt = payload.publishedAt || new Date();

        const signal = await Signal.create(payload);
        return res.status(201).json({ success: true, signal });
    } catch (error) {
        return res.status(error.name === "ValidationError" ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const updateSignal = async (req, res) => {
    try {
        const signal = await Signal.findById(req.params.signalId);
        if (!signal) {
            return res.status(404).json({ success: false, message: "Signal not found" });
        }

        Object.assign(signal, getPayload(req.body));
        await signal.save();
        return res.status(200).json({ success: true, signal });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Signal not found" });
        }
        return res.status(error.name === "ValidationError" ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const updateSignalStatus = async (req, res) => {
    try {
        const allowedStatuses = ["PENDING", "ACTIVE", "TP HIT", "SL HIT", "ALL TP HIT", "CLOSED"];
        const status = String(req.body.status || "").toUpperCase();
        if (!allowedStatuses.includes(status)) {
            return res.status(400).json({ success: false, message: "Invalid signal status" });
        }

        const signal = await Signal.findById(req.params.signalId);
        if (!signal) {
            return res.status(404).json({ success: false, message: "Signal not found" });
        }

        signal.status = status;
        if (["ACTIVE", "TP HIT", "ALL TP HIT"].includes(status)) {
            signal.entryHit = true;
        }
        if (status === "SL HIT" || status === "CLOSED" || status === "ALL TP HIT") {
            signal.closed = true;
        } else {
            signal.closed = false;
        }
        if (status === "PENDING") {
            signal.entryHit = false;
            signal.tp1Hit = false;
            signal.tp2Hit = false;
            signal.tp3Hit = false;
        }
        await signal.save();
        return res.status(200).json({ success: true, signal });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Signal not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const deleteSignal = async (req, res) => {
    try {
        const signal = await Signal.findById(req.params.signalId);
        if (!signal) {
            return res.status(404).json({ success: false, message: "Signal not found" });
        }
        await signal.deleteOne();
        return res.status(200).json({
            success: true,
            message: "Signal deleted successfully"
        });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Signal not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};