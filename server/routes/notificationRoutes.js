import express from "express";
import {
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead
} from "../controller/notificationController.js";
import { protect } from "../middleware/Auth.js";

const router = express.Router();

router.use(protect);
router.get("/", listNotifications);
router.patch("/read-all", markAllNotificationsRead);
router.patch("/:notificationId/read", markNotificationRead);

export default router;
