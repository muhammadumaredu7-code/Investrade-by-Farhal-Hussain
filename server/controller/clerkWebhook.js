
import { Webhook } from "svix";
import User from "../model/User.js";

const clerkWebhooks = async (req, res) => {
    let event;
    try {
        const signingSecret =
            process.env.CLERK_WEBHOOK_SIGNING_SECRET ||
            process.env.CLERK_WEBHOOK_SECRET;

        if (!signingSecret) {
            throw new Error("Missing Clerk webhook signing secret");
        }

        const whook = new Webhook(signingSecret);

        // Getting Headers
        const headers = {
            "svix-id": req.headers["svix-id"],
            "svix-timestamp": req.headers["svix-timestamp"],
            "svix-signature": req.headers["svix-signature"],
        };

        if (!Buffer.isBuffer(req.body)) {
            throw new Error("Webhook payload must be received as raw bytes");
        }

        await whook.verify(req.body.toString("utf8"), headers);

        event = JSON.parse(req.body.toString("utf8"));
    } catch (error) {
        return res.status(400).json({ success: false, message: error.message });
    }

    const { data, type } = event;
    if (!data || typeof data.id !== "string" || !data.id.trim()) {
        return res.status(400).json({ success: false, message: "Webhook event is missing a valid Clerk user ID." });
    }

    if (type === "user.deleted") {
        try {
            await User.findByIdAndDelete(data.id);
            return res.status(200).json({ success: true, message: "Clerk user deleted." });
        } catch (error) {
            console.error("Unable to delete Clerk user from MongoDB:", error);
            return res.status(500).json({ success: false, message: "Clerk user could not be deleted." });
        }
    }

    if (type !== "user.created" && type !== "user.updated") {
        return res.status(200).json({ success: true, message: "Webhook event ignored." });
    }

    try {
        const primaryEmail = data.email_addresses?.find(
            (email) => email.id === data.primary_email_address_id
        )?.email_address || data.email_addresses?.[0]?.email_address || "";

        const userData = {
            email: primaryEmail,
            name: [data.first_name, data.last_name].filter(Boolean).join(" ").trim(),
            ...(typeof data.image_url === "string" ? { image: data.image_url } : {})
        };

        await User.findByIdAndUpdate(data.id, { $set: userData }, {
            upsert: true,
            new: true,
            runValidators: true,
            setDefaultsOnInsert: true
        });
        return res.status(200).json({ success: true, message: "Clerk user synchronized with MongoDB." });
    } catch (error) {
        console.error(`Unable to sync Clerk ${type} event to MongoDB:`, error);
        return res.status(500).json({ success: false, message: "Clerk user could not be synchronized with MongoDB." });
    }
};

export default clerkWebhooks;