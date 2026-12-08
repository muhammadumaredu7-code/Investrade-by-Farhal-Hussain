import mongoose from "mongoose";
import ContactMessage from "../../model/systemAnalytics/contactMessageModal.js";

const MESSAGE_STATUSES = new Set(["new", "in_progress", "resolved"]);
const SUBMISSION_FIELDS = new Set(["name", "whatsappNumber", "subject", "message"]);

const sendError = (res, error, operation) => {
    if (error.name === "ValidationError" || error.name === "StrictModeError" || error.name === "CastError") {
        return res.status(400).json({ success: false, message: error.message });
    }

    console.error(`${operation}:`, error);
    return res.status(500).json({ success: false, message: "The support request could not be completed." });
};

export const createContactMessage = async (req, res) => {
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
        return res.status(400).json({ success: false, message: "Request body must be a JSON object." });
    }

    const unknownFields = Object.keys(body).filter((field) => !SUBMISSION_FIELDS.has(field));
    if (unknownFields.length > 0) {
        return res.status(400).json({ success: false, message: `Unsupported message field: ${unknownFields.join(", ")}.` });
    }

    const name = req.user?.name?.trim() || (typeof body.name === "string" ? body.name.trim() : "");
    const submittedPhone = typeof body.whatsappNumber === "string"
        ? body.whatsappNumber.trim().replace(/[\s()-]/g, "")
        : "";
    const whatsappNumber = req.user?.contact || submittedPhone;
    const email = req.user?.email?.trim().toLowerCase() || "";
    const country = req.user?.country?.trim() || "";
    const profileImage = req.user?.image?.trim() || "";
    const subject = typeof body.subject === "string" ? body.subject.trim() : "";
    const message = typeof body.message === "string" ? body.message.trim() : "";
    if (!name || name.length > 120 || !/^\+[1-9]\d{7,14}$/.test(whatsappNumber)
        || email.length > 254 || (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        || country.length > 80 || profileImage.length > 2048
        || !subject || subject.length > 160 || !message || message.length > 5000) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid name, WhatsApp number with country code, subject, and message."
        });
    }

    try {
        const contactMessage = await ContactMessage.create({
            name,
            email,
            whatsappNumber,
            profileImage,
            country,
            subject,
            message,
            ...(req.user ? { userId: req.user._id } : {})
        });
        return res.status(201).json({
            success: true,
            message: "Your message has been sent to the support team.",
            ticket: { id: contactMessage.id, status: contactMessage.status }
        });
    } catch (error) {
        return sendError(res, error, "Unable to create support message");
    }
};

export const listContactMessages = async (req, res) => {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 25);
    const status = req.query.status || "all";
    if (!Number.isSafeInteger(page) || page < 1 || !Number.isSafeInteger(limit) || limit < 1 || limit > 100) {
        return res.status(400).json({ success: false, message: "Page and limit must be positive integers; limit cannot exceed 100." });
    }
    if (status !== "all" && !MESSAGE_STATUSES.has(status)) {
        return res.status(400).json({ success: false, message: "Choose a supported support-message status." });
    }

    try {
        const filter = status === "all" ? {} : { status };
        const [messages, total] = await Promise.all([
            ContactMessage.find(filter)
                .select("name email whatsappNumber profileImage country subject message status createdAt updatedAt")
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            ContactMessage.countDocuments(filter)
        ]);
        return res.status(200).json({
            success: true,
            messages,
            pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) }
        });
    } catch (error) {
        return sendError(res, error, "Unable to load support messages");
    }
};

export const updateContactMessageStatus = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.messageId)) {
        return res.status(400).json({ success: false, message: "Support message ID is invalid." });
    }
    const body = req.body;
    if (!body || typeof body !== "object" || Array.isArray(body)
        || Object.keys(body).length !== 1 || !MESSAGE_STATUSES.has(body.status)) {
        return res.status(400).json({ success: false, message: "Choose a supported status: new, in_progress, or resolved." });
    }

    try {
        const contactMessage = await ContactMessage.findByIdAndUpdate(
            req.params.messageId,
            { $set: { status: body.status } },
            { new: true, runValidators: true }
        ).lean();
        if (!contactMessage) {
            return res.status(404).json({ success: false, message: "Support message was not found." });
        }
        return res.status(200).json({
            success: true,
            message: "Support message status updated.",
            supportMessage: contactMessage
        });
    } catch (error) {
        return sendError(res, error, "Unable to update support message status");
    }
};
