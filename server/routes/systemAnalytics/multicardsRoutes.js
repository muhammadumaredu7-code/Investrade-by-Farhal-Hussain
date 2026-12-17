import express from "express";
import {
    addMulticardsCollectionItem,
    createMulticardsContent,
    deleteMulticardsCollectionItem,
    deleteMulticardsContent,
    getMulticardsCollection,
    getMulticardsContent,
    replaceMulticardsContent,
    updateMulticardsCollectionItem,
    updateMulticardsContent
} from "../../controller/systemAnalytics/multicardsController.js";
import { adminAuth, protect } from "../../middleware/Auth.js";

const router = express.Router();

router.get("/", getMulticardsContent);
router.get("/collections/:collection", getMulticardsCollection);

router.use(protect);
router.use(adminAuth);
router.post("/", createMulticardsContent);
router.put("/", replaceMulticardsContent);
router.patch("/", updateMulticardsContent);
router.delete("/", deleteMulticardsContent);
router.post("/collections/:collection", addMulticardsCollectionItem);
router.patch("/collections/:collection/:itemId", updateMulticardsCollectionItem);
router.put("/collections/:collection/:itemId", updateMulticardsCollectionItem);
router.delete("/collections/:collection/:itemId", deleteMulticardsCollectionItem);

export default router;
