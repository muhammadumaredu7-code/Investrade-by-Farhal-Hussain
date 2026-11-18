import express from "express";
import {
    createSignal,
    deleteSignal,
    getSignalById,
    listSignals,
    updateSignal,
    updateSignalStatus
} from "../controller/signalController.js";
import { adminAuth, protect } from "../middleware/Auth.js";

const router = express.Router();

router.get("/", listSignals);
router.get("/:signalId", getSignalById);

router.use(protect);
router.use(adminAuth);
router.post("/", createSignal);
router.patch("/:signalId/status", updateSignalStatus);
router.patch("/:signalId", updateSignal);
router.put("/:signalId", updateSignal);
router.delete("/:signalId", deleteSignal);

export default router;