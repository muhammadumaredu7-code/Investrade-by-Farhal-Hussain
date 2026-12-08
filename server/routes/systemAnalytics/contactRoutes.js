import express from "express";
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
    createContactMessage,
    listContactMessages,
    updateContactMessageStatus
} from "../../controller/systemAnalytics/contactMessageController.js";
import { adminAuth, optionalProtect, protect } from "../../middleware/Auth.js";

const router = express.Router();

router.get("/", getContactContent);
router.get("/collections/:collection", getContactCollection);
router.post("/messages", optionalProtect, createContactMessage);

router.use(protect);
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