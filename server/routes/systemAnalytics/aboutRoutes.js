import express from "express";
import {
    addAboutCollectionItem,
    createAboutContent,
    deleteAboutCollectionItem,
    deleteAboutContent,
    getAboutCollection,
    getAboutContent,
    replaceAboutContent,
    updateAboutCollectionItem,
    updateAboutContent
} from "../../controller/systemAnalytics/aboutController.js";
import { adminAuth, protect } from "../../middleware/Auth.js";

const router = express.Router();

router.get("/", getAboutContent);
router.get("/collections/:section/:collection", getAboutCollection);

router.use(protect);
router.use(adminAuth);

router.post("/", createAboutContent);
router.put("/", replaceAboutContent);
router.patch("/", updateAboutContent);
router.delete("/", deleteAboutContent);

router.post("/collections/:section/:collection", addAboutCollectionItem);
router.patch("/collections/:section/:collection/:itemId", updateAboutCollectionItem);
router.put("/collections/:section/:collection/:itemId", updateAboutCollectionItem);
router.delete("/collections/:section/:collection/:itemId", deleteAboutCollectionItem);

export default router;