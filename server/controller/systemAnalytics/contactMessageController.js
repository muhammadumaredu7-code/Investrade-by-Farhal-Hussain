import mongoose from "mongoose";
import cloudinary from "../../config/cloudinary.js";
import ContactMessage from "../../model/systemAnalytics/contactMessageModal.js";
import User from "../../model/User.js";
import { notifyAdmins, notifyClient } from "../../services/notifications.js";

const MESSAGE_STATUSES = new Set(["new", "in_progress", "resolved"]);
const SUBMISSION_FIELDS = new Set(["name", "whatsappNumber", "subject", "message"]);
const MAX_REPLY_LENGTH = 5000;
const MAX_VOICE_DURATION_SECONDS = 120;
const SUPPORT_AUDIO_FOLDER = "investrade/support-voice";
const SUPPORT_AUDIO_MIME_TYPES = new Set([
    "audio/webm",
    "audio/mp4",
    "audio/ogg",
    "audio/mpeg",
    "audio/wav",
    "audio/x-wav"
]);

const serializeReplies = (replies = []) => replies.map((reply) => {
    const safeReply = { ...reply };
    delete safeReply.senderId;
    return safeReply;
});

const serializeSupportMessage = (message, profile) => {
    const { userId, ...safeMessage } = message;
    safeMessage.replies = serializeReplies(safeMessage.replies);
    if (!profile) return safeMessage;
    return {
        ...safeMessage,
        name: profile.name ?? safeMessage.name ?? "",
        email: profile.email ?? safeMessage.email ?? "",
        whatsappNumber: profile.contact ?? safeMessage.whatsappNumber ?? "",
        profileImage: profile.image ?? safeMessage.profileImage ?? "",
        country: profile.country ?? safeMessage.country ?? ""
    };
};

const hydrateSupportMessages = async (messages) => {
    const userIds = [...new Set(messages
        .map((message) => message.userId)
        .filter(Boolean)
        .map(String))];
    if (userIds.length === 0) return messages.map((message) => serializeSupportMessage(message));

    const profiles = await User.find({ _id: { $in: userIds } })
        .select("_id name email image contact country")
        .lean();
    const profileById = new Map(profiles.map((profile) => [String(profile._id), profile]));
    return messages.map((message) => serializeSupportMessage(
        message,
        profileById.get(String(message.userId))
    ));
};

const serializeClientMessage = (message) => {
    const { userId, profileImage, whatsappNumber, country, ...safeMessage } = message;
    safeMessage.replies = serializeReplies(safeMessage.replies);
    return safeMessage;
};

const sendError = (res, error, operation) => {
    if (error.name === "ValidationError" || error.name === "StrictModeError" || error.name === "CastError") {
        return res.status(400).json({ success: false, message: error.message });
    }

    console.error(`${operation}:`, error);
    return res.status(500).json({ success: false, message: "The support request could not be completed." });
};

const uploadSupportAudio = (buffer) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
        folder: SUPPORT_AUDIO_FOLDER,
        resource_type: "video"
    }, (error, result) => {
        if (error) return reject(error);
        if (!result?.secure_url || !result.public_id) {
            return reject(new Error("Voice upload did not return a secure media URL."));
        }
        return resolve(result);
    });
    stream.end(buffer);
});

const deleteSupportAudio = async (publicId) => {
    if (!publicId) return;
    try {
        await cloudinary.uploader.destroy(publicId, { resource_type: "video" });
    } catch (error) {
        console.error("Could not remove an unlinked support voice message.", {
            name: error.name,
            code: error.code
        });
    }
};

const findReplyTarget = async (req, res) => {
    if (!mongoose.isValidObjectId(req.params.messageId)) {
        res.status(400).json({ success: false, message: "Support message ID is invalid." });
        return null;
    }

    const supportMessage = await ContactMessage.findById(req.params.messageId);
    if (!supportMessage) {
        res.status(404).json({ success: false, message: "Support conversation was not found." });
        return null;
    }
    const isAdmin = req.user.role === "admin";
    if (!isAdmin && String(supportMessage.userId) !== String(req.user._id)) {
        res.status(404).json({ success: false, message: "Support conversation was not found." });
        return null;
    }
    return { supportMessage, isAdmin };
};

const serializeUpdatedReply = async (supportMessage, isAdmin) => {
    const updatedMessage = supportMessage.toObject();
    const [serializedMessage] = isAdmin
        ? await hydrateSupportMessages([updatedMessage])
        : [serializeClientMessage(updatedMessage)];
    return serializedMessage;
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
        void notifyAdmins({
            type: "support-message",
            title: "New support request",
            message: `${name} opened a support conversation: ${subject}.`,
            href: "/admin/support"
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
                .select("userId name email whatsappNumber profileImage country subject message status replies createdAt updatedAt")
                .sort({ createdAt: -1, _id: -1 })
                .skip((page - 1) * limit)
                .limit(limit)
                .lean(),
            ContactMessage.countDocuments(filter)
        ]);
        const hydratedMessages = await hydrateSupportMessages(messages);
        return res.status(200).json({
            success: true,
            messages: hydratedMessages,
            pagination: { page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) }
        });
    } catch (error) {
        return sendError(res, error, "Unable to load support messages");
    }
};

export const listMyContactMessages = async (req, res) => {
    try {
        const messages = await ContactMessage.find({ userId: String(req.user._id) })
            .select("name email subject message status replies createdAt updatedAt")
            .sort({ updatedAt: -1, _id: -1 })
            .limit(100)
            .lean();
        return res.status(200).json({
            success: true,
            messages: messages.map(serializeClientMessage)
        });
    } catch (error) {
        return sendError(res, error, "Unable to load your support messages");
    }
};

export const addContactMessageReply = async (req, res) => {
    if (!req.body || typeof req.body !== "object" || Array.isArray(req.body)
        || Object.keys(req.body).length !== 1 || typeof req.body.message !== "string") {
        return res.status(400).json({ success: false, message: "Provide only a message to send as your reply." });
    }
    const message = req.body.message.trim();
    if (!message || message.length > MAX_REPLY_LENGTH) {
        return res.status(400).json({
            success: false,
            message: `Replies must contain 1 to ${MAX_REPLY_LENGTH} characters.`
        });
    }

    try {
        const target = await findReplyTarget(req, res);
        if (!target) return;
        const { supportMessage, isAdmin } = target;

        supportMessage.replies.push({
            senderRole: isAdmin ? "admin" : "client",
            senderId: String(req.user._id),
            senderName: req.user.name || req.user.email || (isAdmin ? "Investrade Support" : "Client"),
            senderImage: req.user.image || "",
            message
        });
        supportMessage.status = "in_progress";
        await supportMessage.save();
        const notificationMessage = `${supportMessage.subject}: ${message.slice(0, 280)}`;
        if (isAdmin) {
            void notifyClient({
                email: supportMessage.email,
                type: "support-reply",
                title: "Support replied to your message",
                message: notificationMessage,
                href: "/dashboard/support"
            });
        } else {
            void notifyAdmins({
                type: "support-reply",
                title: "Client replied to support",
                message: `${supportMessage.name}: ${notificationMessage}`,
                href: "/admin/support"
            });
        }

        return res.status(201).json({
            success: true,
            message: "Your reply has been added to the conversation.",
            supportMessage: await serializeUpdatedReply(supportMessage, isAdmin)
        });
    } catch (error) {
        return sendError(res, error, "Unable to add support reply");
    }
};

export const addContactVoiceReply = async (req, res) => {
    const mimeType = req.file?.mimetype?.split(";")[0].trim().toLowerCase();
    const claimedDuration = Number(req.body?.durationSeconds);
    if (!req.file || !SUPPORT_AUDIO_MIME_TYPES.has(mimeType)) {
        return res.status(400).json({ success: false, message: "Choose a supported voice recording to send." });
    }
    if (!Number.isFinite(claimedDuration) || claimedDuration < 1 || claimedDuration > MAX_VOICE_DURATION_SECONDS) {
        return res.status(400).json({
            success: false,
            message: `Voice notes must be between 1 and ${MAX_VOICE_DURATION_SECONDS} seconds.`
        });
    }

    let uploadedAudio;
    let replySaved = false;
    try {
        const target = await findReplyTarget(req, res);
        if (!target) return;
        const { supportMessage, isAdmin } = target;
        uploadedAudio = await uploadSupportAudio(req.file.buffer);

        const cloudDuration = Number(uploadedAudio.duration);
        const durationSeconds = Math.round(Number.isFinite(cloudDuration) && cloudDuration > 0
            ? cloudDuration
            : claimedDuration);
        if (durationSeconds > MAX_VOICE_DURATION_SECONDS
            || (Number.isFinite(cloudDuration) && cloudDuration > MAX_VOICE_DURATION_SECONDS + 1)) {
            await deleteSupportAudio(uploadedAudio.public_id);
            return res.status(400).json({
                success: false,
                message: `Voice notes cannot exceed ${MAX_VOICE_DURATION_SECONDS} seconds.`
            });
        }

        supportMessage.replies.push({
            senderRole: isAdmin ? "admin" : "client",
            senderId: String(req.user._id),
            senderName: req.user.name || req.user.email || (isAdmin ? "Investrade Support" : "Client"),
            senderImage: req.user.image || "",
            message: "",
            audioUrl: uploadedAudio.secure_url,
            audioDurationSeconds: durationSeconds,
            audioMimeType: mimeType
        });
        supportMessage.status = "in_progress";
        await supportMessage.save();
        replySaved = true;
        if (isAdmin) {
            void notifyClient({
                email: supportMessage.email,
                type: "support-reply",
                title: "Support sent a voice reply",
                message: `${supportMessage.subject}: A new voice reply is available in your support conversation.`,
                href: "/dashboard/support"
            });
        } else {
            void notifyAdmins({
                type: "support-reply",
                title: "Client sent a voice reply",
                message: `${supportMessage.name} added a voice message to "${supportMessage.subject}".`,
                href: "/admin/support"
            });
        }

        return res.status(201).json({
            success: true,
            message: "Your voice message has been added to the conversation.",
            supportMessage: await serializeUpdatedReply(supportMessage, isAdmin)
        });
    } catch (error) {
        if (!replySaved) await deleteSupportAudio(uploadedAudio?.public_id);
        return sendError(res, error, "Unable to add support voice message");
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
        if (contactMessage.email) {
            void notifyClient({
                email: contactMessage.email,
                type: "support-status",
                title: "Support request updated",
                message: `Your "${contactMessage.subject}" conversation is now ${body.status.replace("_", " ")}.`,
                href: "/dashboard/support"
            });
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
