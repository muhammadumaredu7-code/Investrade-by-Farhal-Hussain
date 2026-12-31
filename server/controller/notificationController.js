import Notification from "../model/Notification.js";
import { VipAdminNotification } from "../model/Product.js";

const getRecipient = (req) => ({
    recipientRole: req.user.role === "admin" ? "admin" : "client",
    recipientEmail: String(req.user.email || "").trim().toLowerCase()
});

const handleError = (res, error, message) => {
    console.error(message, error);
    return res.status(500).json({ success: false, message });
};

export const listNotifications = async (req, res) => {
    try {
        const recipient = getRecipient(req);
        const filter = recipient;
        const [storedNotifications, unreadCount, legacyVipNotifications, legacyUnreadCount] = await Promise.all([
            Notification.find(filter).sort({ createdAt: -1, _id: -1 }).limit(50),
            Notification.countDocuments({ ...filter, readAt: null }),
            recipient.recipientRole === "admin"
                ? VipAdminNotification.find().sort({ createdAt: -1, _id: -1 }).limit(50)
                : [],
            recipient.recipientRole === "admin"
                ? VipAdminNotification.countDocuments({ readAt: null })
                : 0
        ]);
        const notifications = [
            ...storedNotifications.map((notification) => notification.toJSON()),
            ...legacyVipNotifications.map((notification) => ({
                ...notification.toJSON(),
                href: "/admin/vip-approvals?tab=subscriptions"
            }))
        ].sort((left, right) => new Date(right.createdAt) - new Date(left.createdAt)).slice(0, 50);
        return res.status(200).json({
            success: true,
            notifications,
            unreadCount: unreadCount + legacyUnreadCount
        });
    } catch (error) {
        return handleError(res, error, "Notifications could not be loaded.");
    }
};

export const markNotificationRead = async (req, res) => {
    try {
        const notification = await Notification.findOneAndUpdate(
            { _id: req.params.notificationId, ...getRecipient(req) },
            { $set: { readAt: new Date() } },
            { new: true, runValidators: true }
        );
        if (notification) return res.status(200).json({ success: true, notification: notification.toJSON() });
        if (req.user.role === "admin") {
            const legacyNotification = await VipAdminNotification.findByIdAndUpdate(
                req.params.notificationId,
                { $set: { readAt: new Date() } },
                { new: true, runValidators: true }
            );
            if (legacyNotification) {
                return res.status(200).json({
                    success: true,
                    notification: {
                        ...legacyNotification.toJSON(),
                        href: "/admin/vip-approvals?tab=subscriptions"
                    }
                });
            }
        }
        return res.status(404).json({ success: false, message: "Notification not found." });
    } catch (error) {
        return handleError(res, error, "Notification could not be marked as read.");
    }
};

export const markAllNotificationsRead = async (req, res) => {
    try {
        await Notification.updateMany(
            { ...getRecipient(req), readAt: null },
            { $set: { readAt: new Date() } }
        );
        if (req.user.role === "admin") {
            await VipAdminNotification.updateMany({ readAt: null }, { $set: { readAt: new Date() } });
        }
        return res.status(200).json({ success: true, message: "All notifications marked as read." });
    } catch (error) {
        return handleError(res, error, "Notifications could not be marked as read.");
    }
};
