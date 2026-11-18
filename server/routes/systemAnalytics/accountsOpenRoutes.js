import express from "express";
import {
    addAccountsOpenCollectionItem,
    createAccountsOpenContent,
    deleteAccountsOpenCollectionItem,
    deleteAccountsOpenContent,
    getAccountsOpenCollection,
    getAccountsOpenContent,
    replaceAccountsOpenContent,
    updateAccountsOpenCollectionItem,
    updateAccountsOpenContent
} from "../../controller/systemAnalytics/accountsOpenController.js";
import { adminAuth, protect } from "../../middleware/Auth.js";

const router = express.Router();

router.get("/", getAccountsOpenContent);
router.get("/collections/:collection", getAccountsOpenCollection);
router.get("/collections/:section/:collection", getAccountsOpenCollection);

router.use(protect);
router.use(adminAuth);

router.post("/", createAccountsOpenContent);
router.put("/", replaceAccountsOpenContent);
router.patch("/", updateAccountsOpenContent);
router.delete("/", deleteAccountsOpenContent);

router.post("/collections/:collection", addAccountsOpenCollectionItem);
router.post("/collections/:section/:collection", addAccountsOpenCollectionItem);
router.patch("/collections/:collection/:itemId", updateAccountsOpenCollectionItem);
router.put("/collections/:collection/:itemId", updateAccountsOpenCollectionItem);
router.patch("/collections/:section/:collection/:itemId", updateAccountsOpenCollectionItem);
router.put("/collections/:section/:collection/:itemId", updateAccountsOpenCollectionItem);
router.delete("/collections/:collection/:itemId", deleteAccountsOpenCollectionItem);
router.delete("/collections/:section/:collection/:itemId", deleteAccountsOpenCollectionItem);

export default router;