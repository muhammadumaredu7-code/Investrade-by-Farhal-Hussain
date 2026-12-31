import mongoose from "mongoose";
import Notification from "../model/Notification.js";
import User from "../model/User.js";
import { sendAppNotificationEmail } from "./emailVerification.js";

let databaseUnavailableWarningLogged = false;

const isDatabaseAvailable = (type) => {
    if (mongoose.connection.readyState === 1) {
        databaseUnavailableWarningLogged = false;
        return true;
    }
    if (!databaseUnavailableWarningLogged) {
        console.error("Business notifications were skipped because MongoDB is not connected.", { type });
        databaseUnavailableWarningLogged = true;
    }
    return false;
};

const storeNotification = async ({ recipientRole, recipientEmail, type, title, message, href }) => {
    if (!recipientEmail) return;
    try {
        await Notification.create({
            recipientRole,
            recipientEmail,
            type,
            title,
            message,
            href
        });
    } catch (error) {
        console.error("Could not save an in-app notification.", {
            recipientRole,
            type,
            name: error.name,
            message: error.message
        });
    }
};

const sendEmailSafely = async ({ email, title, message, href }) => {
    try {
        await sendAppNotificationEmail({ email, title, message, href });
    } catch (error) {
        console.error("Business notification email delivery failed.", {
            email,
            name: error.name,
            message: error.message
        });
    }
};

export const notifyAdmins = async ({
    type,
    title,
    message,
    href = "/admin/dashboard",
    email = true
}) => {
    if (!isDatabaseAvailable(type)) return;
    try {
        const admins = await User.find({ role: "admin", status: "active", email: { $nin: [""] } })
            .select("email")
            .lean();
        const recipients = [...new Set(admins.map((admin) => admin.email?.trim().toLowerCase()).filter(Boolean))];
        await Promise.all(recipients.map(async (recipientEmail) => {
            await storeNotification({
                recipientRole: "admin",
                recipientEmail,
                type,
                title,
                message,
                href
            });
            if (email) await sendEmailSafely({ email: recipientEmail, title, message, href });
        }));
    } catch (error) {
        console.error("Could not deliver a business notification to administrators.", {
            type,
            name: error.name,
            message: error.message
        });
    }
};

export const notifyClient = async ({
    email,
    type,
    title,
    message,
    href = "/dashboard",
    sendEmail = true
}) => {
    const recipientEmail = typeof email === "string" ? email.trim().toLowerCase() : "";
    if (!recipientEmail) return;
    if (isDatabaseAvailable(type)) {
        await storeNotification({
            recipientRole: "client",
            recipientEmail,
            type,
            title,
            message,
            href
        });
    }
    if (sendEmail) await sendEmailSafely({ email: recipientEmail, title, message, href });
};
