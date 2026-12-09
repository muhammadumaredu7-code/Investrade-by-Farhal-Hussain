import express from "express";
import multer from "multer";
import {
    addContactCollectionItem,
    createContactContent,
    deleteContactCollectionItem,
    deleteContactContent,
    getContactCollection,
    getContactContent,
    replaceContactContent,
    updateContactCollectionItem,
    updateContactContent
} from "../../controller/systemAnalytics/contactController.js";
import {
    addContactMessageReply,
    addContactVoiceReply,
    createContactMessage,
    listMyContactMessages,
    listContactMessages,
    updateContactMessageStatus
} from "../../controller/systemAnalytics/contactMessageController.js";
import { adminAuth, optionalProtect, protect } from "../../middleware/Auth.js";

const router = express.Router();
const SUPPORT_AUDIO_MAX_BYTES = 10 * 1024 * 1024;
const supportAudioTypes = new Set([
    "audio/webm",
    "audio/mp4",
    "audio/ogg",
    "audio/mpeg",
    "audio/wav",
    "audio/x-wav"
]);
const supportAudioUpload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: SUPPORT_AUDIO_MAX_BYTES, files: 1 },
    fileFilter: (_req, file, callback) => {
        const mimeType = file.mimetype.split(";")[0].trim().toLowerCase();
        if (!supportAudioTypes.has(mimeType)) {
            return callback(new Error("Voice notes must be WebM, MP4, OGG, MP3, or WAV audio."));
        }
        return callback(null, true);
    }
});
const receiveSupportAudio = (req, res, next) => supportAudioUpload.single("audio")(req, res, (error) => {
    if (error) {
        const status = error.code === "LIMIT_FILE_SIZE" ? 413 : 400;
        return res.status(status).json({ success: false, message: error.message });
    }
    return next();
});

router.get("/", getContactContent);
router.get("/collections/:collection", getContactCollection);
router.post("/messages", optionalProtect, createContactMessage);

router.use(protect);
router.get("/messages/mine", listMyContactMessages);
router.post("/messages/:messageId/voice-replies", receiveSupportAudio, addContactVoiceReply);
router.post("/messages/:messageId/replies", addContactMessageReply);

router.use(adminAuth);

router.get("/messages", listContactMessages);
router.patch("/messages/:messageId", updateContactMessageStatus);
router.post("/", createContactContent);
router.put("/", replaceContactContent);
router.patch("/", updateContactContent);
router.delete("/", deleteContactContent);

router.post("/collections/:collection", addContactCollectionItem);
router.patch("/collections/:collection/:itemId", updateContactCollectionItem);
router.put("/collections/:collection/:itemId", updateContactCollectionItem);
router.delete("/collections/:collection/:itemId", deleteContactCollectionItem);

export default router;