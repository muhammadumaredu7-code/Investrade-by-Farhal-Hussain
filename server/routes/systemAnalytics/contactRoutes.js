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
import { adminAuth, protect } from "../../middleware/Auth.js";

const router = express.Router();

router.get("/", getContactContent);
router.get("/collections/:collection", getContactCollection);

router.use(protect);
router.use(adminAuth);

router.post("/", createContactContent);
router.put("/", replaceContactContent);
router.patch("/", updateContactContent);
router.delete("/", deleteContactContent);

router.post("/collections/:collection", addContactCollectionItem);
router.patch("/collections/:collection/:itemId", updateContactCollectionItem);
router.put("/collections/:collection/:itemId", updateContactCollectionItem);
router.delete("/collections/:collection/:itemId", deleteContactCollectionItem);

export default router;