import { createRequire } from "node:module";
import cloudinary from "../config/cloudinary.js";
import Product, { ProductPurchase, VipAdminNotification, VipGroup, VipSubscription } from "../model/Product.js";
import User from "../model/User.js";
import {
    buildProductPurchaseReceiptPdf,
    sendProductPurchaseAdminNotificationEmail,
    sendProductPurchaseReceiptEmail,
    sendVipAdminNotificationEmail,
    sendVipReceiptEmail
} from "../services/emailVerification.js";
import { notifyAdmins, notifyClient } from "../services/notifications.js";

const require = createRequire(import.meta.url);
const defaultVipGroups = require("../../client/src/assets/dummyData.json").vipGroupsPage.markets;

const uploadBuffer = (buffer) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
        { folder: "investrade/products", resource_type: "image" },
        (error, result) => error ? reject(error) : resolve(result)
    );
    stream.end(buffer);
});

const uploadProductVideo = (buffer) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
        { folder: "investrade/products/how-it-works", resource_type: "video" },
        (error, result) => error ? reject(error) : resolve(result)
    );
    stream.end(buffer);
});

const uploadDataUri = (dataUri) => cloudinary.uploader.upload(dataUri, {
    folder: "investrade/products",
    resource_type: "image"
});

const parseJsonField = (value) => {
    if (!value) return undefined;
    if (typeof value !== "string") return value;
    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
};

const getPayload = (body = {}) => {
    const payload = { ...body };
    for (const key of ["pricingPlans", "features", "specs"]) {
        if (payload[key] !== undefined) payload[key] = parseJsonField(payload[key]);
    }
    return payload;
};

const uploadProductImage = async (req, payload) => {
    const imageFile = req.files?.image?.[0] || req.file;
    if (imageFile) {
        return uploadBuffer(imageFile.buffer);
    }

    const image = [payload.image, payload.imageData].find(
        (value) => typeof value === "string" && /^data:image\/[^;]+;base64,/i.test(value)
    );
    if (image) {
        return uploadDataUri(image);
    }
    return null;
};

const getPublicMediaUrlError = (value, description = "media") => {
    if (!value) return "";
    try {
        const url = new URL(value);
        return value.length <= 2048
            && url.protocol === "https:"
            && Boolean(url.hostname)
            && !url.username
            && !url.password
            ? ""
            : `Enter a valid public HTTPS ${description} URL. Temporary blob links cannot be shared.`;
    } catch {
        return `Enter a valid public HTTPS ${description} URL. Temporary blob links cannot be shared.`;
    }
};

const setFirstPlanPrices = (payload) => {
    if (Array.isArray(payload.pricingPlans) && payload.pricingPlans.length > 0) {
        payload.pricePKR = `${payload.pricingPlans[0].pricePKR} (${payload.pricingPlans[0].duration})`;
        payload.priceUSD = `${payload.pricingPlans[0].priceUSD} (${payload.pricingPlans[0].duration})`;
    }
};

const getVipGroupPayload = (body = {}) => {
    const payload = {};
    for (const field of ["marketId", "name", "badge", "description"]) {
        if (body[field] !== undefined) {
            payload[field] = typeof body[field] === "string" ? body[field].trim() : body[field];
        }
    }
    if (body.marketId !== undefined && typeof payload.marketId === "string") {
        payload.marketId = payload.marketId.toLowerCase();
    }
    if (body.features !== undefined) {
        payload.features = Array.isArray(body.features)
            ? body.features.map((feature) => typeof feature === "string" ? feature.trim() : feature).filter(Boolean)
            : body.features;
    }
    if (body.pricing !== undefined) {
        payload.pricing = Array.isArray(body.pricing)
            ? body.pricing.map((plan) => (plan && typeof plan === "object" ? {
                duration: typeof plan.duration === "string" ? plan.duration.trim() : plan.duration,
                pricePKR: typeof plan.pricePKR === "string" ? plan.pricePKR.trim() : plan.pricePKR,
                priceUSD: typeof plan.priceUSD === "string" ? plan.priceUSD.trim() : plan.priceUSD,
                basePricePKR: typeof plan.basePricePKR === "string" ? plan.basePricePKR.trim() : plan.basePricePKR,
                basePriceUSD: typeof plan.basePriceUSD === "string" ? plan.basePriceUSD.trim() : plan.basePriceUSD,
                discount: typeof plan.discount === "string" ? plan.discount.trim() : plan.discount,
                isPopular: Boolean(plan.isPopular)
            } : plan))
            : body.pricing;
    }
    return payload;
};

const handleVipGroupError = (res, error, fallbackMessage) => {
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "A VIP group with this ID already exists." });
    }
    if (error.name === "ValidationError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    console.error(fallbackMessage, { name: error.name, code: error.code });
    return res.status(500).json({ success: false, message: fallbackMessage });
};

const handleProductPurchaseError = (res, error, fallbackMessage) => {
    if (error.name === "ValidationError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.name === "CastError") {
        return res.status(400).json({ success: false, message: "Invalid product purchase or product ID." });
    }
    if (error.status) {
        return res.status(error.status).json({ success: false, message: error.message });
    }
    console.error(fallbackMessage, { name: error.name, code: error.code });
    return res.status(500).json({ success: false, message: fallbackMessage });
};

const serializeProductPurchase = (purchase) => {
    const result = purchase.toJSON();
    return {
        ...result,
        userName: result.customerName,
        email: result.customerEmail,
        pricePaid: `${result.pricePKR} / ${result.plan}`,
        paymentMethodLabel: result.paymentMethod === "qr" ? "QR / bank transfer" : "Card",
        purchasedOn: result.createdAt
    };
};

const sendProductPurchaseEmails = async (purchase) => {
    const warnings = [];
    let adminEmails = [];
    let adminLookupFailed = false;
    if (!purchase.adminEmailsSentAt) {
        try {
            const admins = await User.find({
                role: "admin",
                status: "active",
                email: { $nin: [""] }
            }).select("email");
            adminEmails = [...new Set(admins.map((admin) => admin.email).filter(Boolean))];
        } catch (error) {
            adminLookupFailed = true;
            console.error("Product purchase was saved, but admin email addresses could not be loaded.", {
                purchaseId: purchase.id,
                message: error.message
            });
            warnings.push("Admin email addresses could not be loaded.");
        }
    }

    const serialized = purchase.toJSON();
    const emailTasks = [];
    if (!purchase.receiptSentAt) {
        emailTasks.push({
            recipient: "customer",
            promise: sendProductPurchaseReceiptEmail({
                email: purchase.customerEmail,
                name: purchase.customerName,
                purchase: serialized,
                receiptPdf: purchase.receiptPdf
            })
        });
    }
    if (!purchase.adminEmailsSentAt) {
        adminEmails.forEach((email) => emailTasks.push({
            recipient: "admin",
            promise: sendProductPurchaseAdminNotificationEmail({
                email,
                purchase: serialized,
                receiptPdf: purchase.receiptPdf
            })
        }));
    }
    const deliveries = await Promise.allSettled(emailTasks.map((task) => task.promise));
    const customerDeliveryIndex = emailTasks.findIndex((task) => task.recipient === "customer");
    const customerDelivery = customerDeliveryIndex === -1
        ? null
        : deliveries[customerDeliveryIndex];
    if (customerDelivery?.status === "fulfilled") {
        purchase.receiptSentAt = new Date();
        try {
            await purchase.save();
        } catch (error) {
            console.error("Product receipt was sent, but its delivery status could not be saved.", {
                purchaseId: purchase.id,
                message: error.message
            });
            warnings.push("Customer email delivery status could not be saved.");
        }
    } else if (customerDelivery?.status === "rejected") {
        console.error("Product purchase receipt email delivery failed.", {
            purchaseId: purchase.id,
            message: customerDelivery.reason?.message
        });
        warnings.push("Customer confirmation email could not be delivered.");
    }

    const adminDeliveries = emailTasks
        .map((task, index) => ({ task, delivery: deliveries[index] }))
        .filter(({ task }) => task.recipient === "admin")
        .map(({ delivery }) => delivery);
    const adminFailures = adminDeliveries.filter((delivery) => delivery.status === "rejected");
    adminFailures.forEach((delivery) => {
        console.error("Product admin purchase email delivery failed.", {
            purchaseId: purchase.id,
            message: delivery.reason?.message
        });
    });
    if (!purchase.adminEmailsSentAt && adminEmails.length === 0 && !adminLookupFailed) {
        warnings.push("No active admin email address is available.");
    } else if (adminFailures.length > 0) {
        warnings.push("One or more admin notification emails could not be delivered.");
    } else if (!purchase.adminEmailsSentAt && adminEmails.length > 0) {
        purchase.adminEmailsSentAt = new Date();
        purchase.adminEmailsSentCount = adminEmails.length;
        try {
            await purchase.save();
        } catch (error) {
            console.error("Product admin emails were sent, but their delivery status could not be saved.", {
                purchaseId: purchase.id,
                message: error.message
            });
            warnings.push("Admin email delivery status could not be saved.");
        }
    }

    return {
        warnings,
        emailDelivery: {
            customer: Boolean(purchase.receiptSentAt),
            adminsSent: purchase.adminEmailsSentAt
                ? purchase.adminEmailsSentCount
                : adminDeliveries.filter((delivery) => delivery.status === "fulfilled").length
        }
    };
};

const serializeVipSubscription = (subscription, user = null) => ({
    ...subscription.toJSON(),
    customerName: user?.name || subscription.customerName,
    customerEmail: user?.email || subscription.customerEmail,
    customerImage: user?.image || "",
    customerPhone: user?.contact || ""
});

const handleVipSubscriptionError = (res, error, fallbackMessage) => {
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "This VIP subscription already exists." });
    }
    if (error.name === "ValidationError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.name === "CastError") {
        return res.status(400).json({ success: false, message: "Invalid VIP subscription ID." });
    }
    console.error(fallbackMessage, { name: error.name, code: error.code });
    return res.status(error.status || 500).json({
        success: false,
        message: error.status ? error.message : fallbackMessage
    });
};

const uploadVipPaymentProof = (file) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
        { folder: "investrade/vip-payment-proofs", resource_type: "auto" },
        (error, result) => error ? reject(error) : resolve(result)
    );
    stream.end(file.buffer);
});

const uploadProductPaymentProof = (file) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
        { folder: "investrade/product-payment-proofs", resource_type: "auto" },
        (error, result) => error ? reject(error) : resolve(result)
    );
    stream.end(file.buffer);
});

const sendReceiptIfNeeded = async (subscription) => {
    if (subscription.status !== "Active" || !["Paid", "Demo"].includes(subscription.paymentStatus) || subscription.receiptSentAt) {
        return false;
    }
    await sendVipReceiptEmail({
        email: subscription.customerEmail,
        name: subscription.customerName,
        subscription: { ...subscription.toJSON(), _id: subscription._id }
    });
    subscription.receiptSentAt = new Date();
    await subscription.save();
    return true;
};

export const getVipPlanExpiryDate = (duration, startsAt) => {
    const text = String(duration || "").trim().toLowerCase();
    const durationMatch = text.match(/\b(\d+|one|a|an)[\s-]*(years?|yrs?|months?|mos?|weeks?|wks?|days?)\b/);
    let quantity = durationMatch?.[1] === "one" || durationMatch?.[1] === "a" || durationMatch?.[1] === "an"
        ? 1
        : Number(durationMatch?.[1]);
    let unit = durationMatch?.[2];

    if (!durationMatch) {
        const namedDurations = [
            { pattern: /^(monthly|month-to-month)$/, quantity: 1, unit: "month" },
            { pattern: /^quarterly$/, quantity: 3, unit: "month" },
            { pattern: /^(semi-annual|semiannual|half-yearly)$/, quantity: 6, unit: "month" },
            { pattern: /^(annual|annually|yearly)$/, quantity: 1, unit: "year" },
            { pattern: /^weekly$/, quantity: 1, unit: "week" },
            { pattern: /^daily$/, quantity: 1, unit: "day" }
        ].find((candidate) => candidate.pattern.test(text));
        if (!namedDurations) return null;
        quantity = namedDurations.quantity;
        unit = namedDurations.unit;
    }

    if (!Number.isSafeInteger(quantity) || quantity <= 0) return null;

    const expiry = new Date(startsAt);
    if (!Number.isFinite(expiry.getTime())) return null;

    if (/^years?$|^yrs?$/.test(unit)) {
        unit = "month";
        quantity *= 12;
    } else if (/^mos?$|^months?$/.test(unit)) {
        unit = "month";
    } else if (/^wks?$|^weeks?$/.test(unit)) {
        unit = "week";
    } else if (/^days?$/.test(unit)) {
        unit = "day";
    } else {
        return null;
    }

    if (unit === "month") {
        const originalDay = expiry.getUTCDate();
        expiry.setUTCDate(1);
        expiry.setUTCMonth(expiry.getUTCMonth() + quantity);
        const lastDayOfTargetMonth = new Date(Date.UTC(
            expiry.getUTCFullYear(),
            expiry.getUTCMonth() + 1,
            0
        )).getUTCDate();
        expiry.setUTCDate(Math.min(originalDay, lastDayOfTargetMonth));
    } else {
        expiry.setUTCDate(expiry.getUTCDate() + quantity * (unit === "week" ? 7 : 1));
    }

    return Number.isFinite(expiry.getTime()) ? expiry : null;
};

export const createVipSubscription = async (req, res) => {
    try {
        const { marketId, duration, paymentMethod } = req.body || {};
        if (!["card", "qr"].includes(paymentMethod)) {
            return res.status(400).json({ success: false, message: "Select a valid payment method." });
        }
        if (paymentMethod === "qr" && !req.file) {
            return res.status(400).json({ success: false, message: "Upload your QR payment proof." });
        }
        if (paymentMethod !== "qr" && req.file) {
            return res.status(400).json({ success: false, message: "Payment proof uploads are only available for QR / bank transfer." });
        }
        if (req.file && !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
            return res.status(400).json({ success: false, message: "Payment proof must be a JPG, PNG, WebP, or PDF file." });
        }

        const group = await VipGroup.findOne({ marketId: String(marketId || "").trim().toLowerCase() });
        if (!group) return res.status(404).json({ success: false, message: "VIP group not found." });
        const plan = group.pricing.find((item) => item.duration === duration);
        if (!plan) return res.status(400).json({ success: false, message: "Select a valid plan for this VIP group." });
        if (!req.user.email) {
            return res.status(400).json({ success: false, message: "Add an email address to your account to purchase a VIP plan." });
        }

        const paymentConfirmedAt = new Date();
        const expiryDate = getVipPlanExpiryDate(plan.duration, paymentConfirmedAt);
        if (!expiryDate) {
            return res.status(400).json({
                success: false,
                message: "This plan needs a supported duration (for example, 1 Month or 3 Months) before it can be subscribed to."
            });
        }

        const uploadedProof = req.file ? await uploadVipPaymentProof(req.file) : null;
        const subscription = await VipSubscription.create({
            userId: req.user._id,
            customerName: req.user.name || req.user.email,
            customerEmail: req.user.email,
            marketId: group.marketId,
            marketName: group.name,
            badge: group.badge,
            plan: plan.duration,
            price: plan.pricePKR,
            priceUSD: plan.priceUSD,
            paymentMethod,
            autoRecurring: paymentMethod === "card" && req.body.autoRecurring === "true",
            isDemo: true,
            paymentProofUrl: uploadedProof?.secure_url || "",
            features: group.features,
            status: "Active",
            paymentStatus: "Demo",
            paymentConfirmedAt,
            startDate: paymentConfirmedAt,
            expiryDate
        });

        const warnings = [];
        void notifyClient({
            email: subscription.customerEmail,
            type: "vip-subscription",
            title: "VIP access activated",
            message: `Your ${subscription.marketName} ${subscription.plan} VIP subscription is now active.`,
            href: "/dashboard/vip-groups",
            sendEmail: false
        });
        let notification = null;
        try {
            notification = await VipAdminNotification.create({
                type: "vip-purchase",
                title: "New VIP subscription",
                message: `${subscription.customerName} activated ${subscription.marketName} (${subscription.plan}).`,
                subscriptionId: subscription._id,
                customerName: subscription.customerName,
                customerEmail: subscription.customerEmail,
                marketName: subscription.marketName,
                plan: subscription.plan,
                price: subscription.price
            });
        } catch (error) {
            console.error("VIP subscription activated, but the admin notification could not be saved.", {
                subscriptionId: subscription.id,
                message: error.message
            });
            warnings.push("Admin dashboard notification could not be saved.");
        }

        let adminEmails = [];
        let adminEmailLookupFailed = false;
        try {
            const admins = await User.find({
                role: "admin",
                status: "active",
                email: { $nin: [""] }
            }).select("email");
            adminEmails = [...new Set(admins.map((admin) => admin.email).filter(Boolean))];
        } catch (error) {
            adminEmailLookupFailed = true;
            console.error("VIP subscription activated, but admin email addresses could not be loaded.", {
                subscriptionId: subscription.id,
                message: error.message
            });
            warnings.push("Admin email addresses could not be loaded.");
        }
        const deliveryResults = await Promise.allSettled([
            (async () => {
                await sendVipReceiptEmail({
                    email: subscription.customerEmail,
                    name: subscription.customerName,
                    subscription: { ...subscription.toJSON(), _id: subscription._id }
                });
                subscription.receiptSentAt = new Date();
                await subscription.save();
            })(),
            ...adminEmails.map((email) => sendVipAdminNotificationEmail({
                email,
                subscription: { ...subscription.toJSON(), _id: subscription._id }
            }))
        ]);
        if (deliveryResults[0].status === "rejected") {
            console.error("VIP receipt email delivery failed.", {
                subscriptionId: subscription.id,
                message: deliveryResults[0].reason?.message
            });
            warnings.push("Customer receipt email could not be delivered.");
        }
        const adminEmailFailures = deliveryResults.slice(1).filter((result) => result.status === "rejected");
        adminEmailFailures.forEach((result) => {
            console.error("VIP admin purchase email delivery failed.", {
                subscriptionId: subscription.id,
                message: result.reason?.message
            });
        });
        if (adminEmails.length === 0 && !adminEmailLookupFailed) {
            warnings.push("No active admin email address is available.");
        } else if (adminEmailFailures.length > 0) {
            warnings.push("One or more admin notification emails could not be delivered.");
        } else if (notification) {
            try {
                notification.adminEmailsSentAt = new Date();
                await notification.save();
            } catch (error) {
                console.error("VIP admin emails were sent, but notification delivery status could not be saved.", {
                    notificationId: notification.id,
                    message: error.message
                });
                warnings.push("Admin email delivery status could not be saved.");
            }
        }

        return res.status(201).json({
            success: true,
            message: "VIP subscription activated immediately. No real payment was processed.",
            subscription: serializeVipSubscription(subscription),
            emailDelivery: {
                customer: deliveryResults[0].status === "fulfilled",
                adminsSent: adminEmails.length - adminEmailFailures.length
            },
            warnings
        });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "VIP subscription request could not be saved.");
    }
};

export const listMyVipSubscriptions = async (req, res) => {
    try {
        const subscriptions = await VipSubscription.find({ userId: req.user._id }).sort({ createdAt: -1 });
        for (const subscription of subscriptions) {
            if (subscription.status !== "Active" || subscription.expiryDate) continue;

            const startsAt = subscription.startDate || subscription.paymentConfirmedAt || subscription.createdAt;
            const expiryDate = getVipPlanExpiryDate(subscription.plan, startsAt);
            if (!expiryDate) continue;

            subscription.startDate = startsAt;
            subscription.expiryDate = expiryDate;
            await subscription.save();
        }
        return res.status(200).json({
            success: true,
            subscriptions: subscriptions.map(serializeVipSubscription)
        });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "Your VIP subscriptions could not be loaded.");
    }
};

export const createProductPurchase = async (req, res) => {
    let uploadedProof;
    let purchaseSaved = false;
    try {
        const { productId, duration, paymentMethod } = req.body || {};
        if (!["card", "qr"].includes(paymentMethod)) {
            return res.status(400).json({ success: false, message: "Select a valid payment method." });
        }
        if (paymentMethod === "qr" && !req.file) {
            return res.status(400).json({ success: false, message: "Upload the QR payment proof to continue." });
        }
        if (paymentMethod !== "qr" && req.file) {
            return res.status(400).json({ success: false, message: "Payment proof uploads are only available for the QR payment method." });
        }
        if (req.file && !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(req.file.mimetype)) {
            return res.status(400).json({ success: false, message: "Payment proof must be a JPG, PNG, WebP, or PDF file." });
        }
        if (!req.user.email) {
            return res.status(400).json({ success: false, message: "Add an email address to your account before purchasing a product." });
        }

        const product = await Product.findById(String(productId || "").trim());
        if (!product || !product.isActive) {
            return res.status(404).json({ success: false, message: "This product is not available for purchase." });
        }
        const plan = product.pricingPlans.find((item) => item.duration === String(duration || "").trim());
        if (!plan) {
            return res.status(400).json({ success: false, message: "Select a valid pricing plan for this product." });
        }

        const activatedAt = new Date();
        const expiresAt = getVipPlanExpiryDate(plan.duration, activatedAt);
        if (paymentMethod === "qr") uploadedProof = await uploadProductPaymentProof(req.file);

        const purchase = new ProductPurchase({
            userId: req.user._id,
            customerName: req.user.name || req.user.email,
            customerEmail: req.user.email,
            productId: product._id,
            productTitle: product.title,
            productCategory: product.category,
            productBadge: product.badge,
            productShortDesc: product.shortDesc,
            productMediaUrl: product.mediaUrl,
            productFeatures: product.features,
            productSpecs: product.specs,
            plan: plan.duration,
            pricePKR: plan.pricePKR,
            priceUSD: plan.priceUSD,
            paymentMethod,
            paymentStatus: "Demo",
            isDemo: true,
            status: "APPROVED",
            paymentProofUrl: uploadedProof?.secure_url || "",
            activatedAt,
            expiresAt
        });
        purchase.receiptFileName = `Investrade-Product-Receipt-${purchase.id}.pdf`;
        purchase.receiptGeneratedAt = activatedAt;
        purchase.receiptPdf = buildProductPurchaseReceiptPdf(purchase.toJSON());
        await purchase.save();
        purchaseSaved = true;

        const emailResult = await sendProductPurchaseEmails(purchase);
        void notifyAdmins({
            type: "product-purchase",
            title: "New product purchase",
            message: `${purchase.customerName} subscribed to ${purchase.productTitle} (${purchase.plan}).`,
            href: "/admin/products",
            email: false
        });
        void notifyClient({
            email: purchase.customerEmail,
            type: "product-purchase",
            title: "Product subscription active",
            message: `Your ${purchase.productTitle} subscription is active.`,
            href: "/dashboard/products",
            sendEmail: false
        });
        return res.status(201).json({
            success: true,
            message: "Product subscription activated. No real payment was processed or charged.",
            purchase: serializeProductPurchase(purchase),
            emailDelivery: emailResult.emailDelivery,
            warnings: emailResult.warnings
        });
    } catch (error) {
        if (uploadedProof?.public_id && !purchaseSaved) {
            try {
                await cloudinary.uploader.destroy(uploadedProof.public_id, {
                    resource_type: uploadedProof.resource_type || "image"
                });
            } catch (cleanupError) {
                console.error("Unable to clean up an unused product payment proof:", cleanupError.message);
            }
        }
        return handleProductPurchaseError(res, error, "Product purchase could not be saved.");
    }
};

export const listMyProductPurchases = async (req, res) => {
    try {
        const purchases = await ProductPurchase.find({ userId: req.user._id }).sort({ createdAt: -1 });
        return res.status(200).json({
            success: true,
            purchases: purchases.map(serializeProductPurchase)
        });
    } catch (error) {
        return handleProductPurchaseError(res, error, "Your product purchases could not be loaded.");
    }
};

export const listProductPurchases = async (_req, res) => {
    try {
        const purchases = await ProductPurchase.find().sort({ createdAt: -1 }).limit(500);
        return res.status(200).json({
            success: true,
            purchases: purchases.map(serializeProductPurchase)
        });
    } catch (error) {
        return handleProductPurchaseError(res, error, "Product purchases could not be loaded.");
    }
};

export const getProductPurchaseReceipt = async (req, res) => {
    try {
        const purchase = await ProductPurchase.findById(req.params.purchaseId);
        if (!purchase) {
            return res.status(404).json({ success: false, message: "Product purchase not found." });
        }
        if (String(purchase.userId) !== String(req.user._id) && req.user.role !== "admin") {
            return res.status(403).json({ success: false, message: "You cannot access this product receipt." });
        }
        if (
            purchase.isDemo
            && purchase.receiptPdf?.length
            && purchase.receiptPdf.toString("ascii").includes("DEMO MODE")
        ) {
            purchase.receiptPdf = buildProductPurchaseReceiptPdf(purchase.toJSON());
            purchase.receiptGeneratedAt = purchase.receiptGeneratedAt || purchase.activatedAt || purchase.createdAt || new Date();
            await purchase.save();
        }
        if (!purchase.receiptPdf?.length) {
            return res.status(404).json({ success: false, message: "The receipt PDF is not available for this purchase." });
        }

        const safeFileName = (purchase.receiptFileName || `Investrade-Product-Receipt-${purchase.id}.pdf`)
            .replace(/[^a-zA-Z0-9._-]/g, "_");
        res.set({
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${safeFileName}"`,
            "Content-Length": purchase.receiptPdf.length,
            "Cache-Control": "private, no-store"
        });
        return res.status(200).send(purchase.receiptPdf);
    } catch (error) {
        return handleProductPurchaseError(res, error, "Product purchase receipt could not be loaded.");
    }
};

export const resendProductPurchaseReceipt = async (req, res) => {
    try {
        const purchase = await ProductPurchase.findById(req.params.purchaseId);
        if (!purchase) {
            return res.status(404).json({ success: false, message: "Product purchase not found." });
        }
        if (purchase.status !== "APPROVED") {
            return res.status(409).json({
                success: false,
                message: "A receipt can only be emailed for an approved product subscription."
            });
        }

        if (
            !purchase.receiptPdf?.length
            || (purchase.isDemo && purchase.receiptPdf.toString("ascii").includes("DEMO MODE"))
        ) {
            purchase.receiptFileName = `Investrade-Product-Receipt-${purchase.id}.pdf`;
            purchase.receiptGeneratedAt = purchase.activatedAt || purchase.createdAt || new Date();
            purchase.receiptPdf = buildProductPurchaseReceiptPdf(purchase.toJSON());
        }
        purchase.receiptSentAt = null;
        purchase.adminEmailsSentAt = null;
        purchase.adminEmailsSentCount = 0;
        await purchase.save();

        const emailResult = await sendProductPurchaseEmails(purchase);
        return res.status(200).json({
            success: true,
            message: "The receipt email was queued for the customer and active admins.",
            purchase: serializeProductPurchase(purchase),
            emailDelivery: emailResult.emailDelivery,
            warnings: emailResult.warnings
        });
    } catch (error) {
        return handleProductPurchaseError(res, error, "Product purchase receipt emails could not be sent.");
    }
};

export const updateProductPurchaseStatus = async (req, res) => {
    try {
        const purchase = await ProductPurchase.findById(req.params.purchaseId);
        if (!purchase) {
            return res.status(404).json({ success: false, message: "Product purchase not found." });
        }

        const previousStatus = purchase.status;
        const status = String(req.body?.status || "").trim().toUpperCase();
        if (!["PENDING", "APPROVED", "REJECTED"].includes(status)) {
            return res.status(400).json({ success: false, message: "Select a valid purchase status." });
        }
        purchase.status = status;
        if (status === "APPROVED") {
            if (!purchase.activatedAt) purchase.activatedAt = new Date();
            purchase.expiresAt = getVipPlanExpiryDate(purchase.plan, purchase.activatedAt);
            purchase.paymentStatus = "Demo";
            if (previousStatus !== "APPROVED" || !purchase.receiptPdf?.length) {
                purchase.receiptFileName = `Investrade-Product-Receipt-${purchase.id}.pdf`;
                purchase.receiptGeneratedAt = new Date();
                purchase.receiptPdf = buildProductPurchaseReceiptPdf(purchase.toJSON());
                purchase.receiptSentAt = null;
                purchase.adminEmailsSentAt = null;
                purchase.adminEmailsSentCount = 0;
            }
        } else if (status === "REJECTED") {
            purchase.paymentStatus = "Rejected";
            purchase.activatedAt = null;
            purchase.expiresAt = null;
        } else {
            purchase.paymentStatus = "Demo";
            purchase.activatedAt = null;
            purchase.expiresAt = null;
        }
        await purchase.save();

        const emailResult = status === "APPROVED"
            ? await sendProductPurchaseEmails(purchase)
            : { warnings: [], emailDelivery: { customer: Boolean(purchase.receiptSentAt), adminsSent: 0 } };

        if (status !== previousStatus) {
            void notifyClient({
                email: purchase.customerEmail,
                type: "product-purchase-status",
                title: "Product purchase updated",
                message: `Your ${purchase.productTitle} purchase status is now ${status.toLowerCase()}.`,
                href: "/dashboard/products",
                sendEmail: status !== "APPROVED"
            });
        }
        return res.status(200).json({
            success: true,
            purchase: serializeProductPurchase(purchase),
            emailDelivery: emailResult.emailDelivery,
            warnings: emailResult.warnings
        });
    } catch (error) {
        return handleProductPurchaseError(res, error, "Product purchase status could not be updated.");
    }
};

export const listVipSubscriptions = async (_req, res) => {
    try {
        const subscriptions = await VipSubscription.find().sort({ createdAt: -1 });
        const userIds = [...new Set(subscriptions.map((subscription) => String(subscription.userId)))];
        const users = userIds.length
            ? await User.find({ _id: { $in: userIds } }).select("name email image contact")
            : [];
        const usersById = new Map(users.map((user) => [String(user._id), user]));
        return res.status(200).json({
            success: true,
            subscriptions: subscriptions.map((subscription) =>
                serializeVipSubscription(subscription, usersById.get(String(subscription.userId)))
            )
        });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "VIP subscriptions could not be loaded.");
    }
};

export const getVipSubscriptionById = async (req, res) => {
    try {
        const subscription = await VipSubscription.findById(req.params.subscriptionId);
        if (!subscription) return res.status(404).json({ success: false, message: "VIP subscription not found." });
        const user = await User.findById(subscription.userId).select("name email image contact");
        return res.status(200).json({
            success: true,
            subscription: serializeVipSubscription(subscription, user)
        });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "VIP subscription could not be loaded.");
    }
};

const getAdminSubscriptionPayload = async (body) => {
    const user = await User.findOne({ email: String(body.customerEmail || body.email || "").trim().toLowerCase() });
    if (!user) {
        const error = new Error("No registered user was found with this email address.");
        error.status = 404;
        throw error;
    }
    const group = await VipGroup.findOne({ marketId: String(body.marketId || "").trim().toLowerCase() });
    if (!group) {
        const error = new Error("VIP group not found.");
        error.status = 404;
        throw error;
    }
    const plan = group.pricing.find((item) => item.duration === body.plan);
    if (!plan) {
        const error = new Error("Select a valid plan for this VIP group.");
        error.status = 400;
        throw error;
    }
    return {
        userId: user._id,
        customerName: user.name || user.email,
        customerEmail: user.email,
        marketId: group.marketId,
        marketName: group.name,
        badge: group.badge,
        plan: plan.duration,
        price: plan.pricePKR,
        priceUSD: plan.priceUSD,
        paymentMethod: body.paymentMethod === "qr" ? "qr" : "card",
        autoRecurring: Boolean(body.autoRecurring),
        status: body.status || "Pending",
        paymentStatus: body.status === "Active" ? "Paid" : "Pending",
        paymentConfirmedAt: body.status === "Active" ? new Date() : null,
        startDate: body.startDate || null,
        expiryDate: body.expiryDate || null,
        accessLink: typeof body.accessLink === "string" ? body.accessLink.trim() : "",
        features: Array.isArray(body.features) ? body.features : group.features
    };
};

export const createAdminVipSubscription = async (req, res) => {
    try {
        const payload = await getAdminSubscriptionPayload(req.body || {});
        const subscription = await VipSubscription.create(payload);
        void notifyClient({
            email: subscription.customerEmail,
            type: "vip-subscription",
            title: "VIP subscription created",
            message: `Your ${subscription.marketName} VIP subscription is ${subscription.status.toLowerCase()}.`,
            href: "/dashboard/vip-groups",
            sendEmail: subscription.status !== "Active"
        });
        let receiptSent = false;
        try {
            receiptSent = await sendReceiptIfNeeded(subscription);
        } catch (error) {
            console.error("VIP subscription saved, but receipt email delivery failed.", {
                subscriptionId: subscription.id,
                message: error.message
            });
            return res.status(502).json({
                success: false,
                message: "Subscription saved, but the receipt email could not be sent. Use the resend receipt action.",
                subscription: serializeVipSubscription(subscription),
                receiptSent: false
            });
        }
        return res.status(201).json({
            success: true,
            subscription: serializeVipSubscription(subscription),
            receiptSent
        });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "VIP subscription could not be created.");
    }
};

export const updateVipSubscription = async (req, res) => {
    try {
        const subscription = await VipSubscription.findById(req.params.subscriptionId);
        if (!subscription) return res.status(404).json({ success: false, message: "VIP subscription not found." });

        const previousStatus = subscription.status;
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const wasConfirmed = ["Paid", "Demo"].includes(subscription.paymentStatus);
        const allowedFields = ["marketId", "plan", "price", "startDate", "expiryDate", "status", "accessLink", "features"];
        if (Object.hasOwn(body, "marketId") || Object.hasOwn(body, "plan")) {
            const marketId = Object.hasOwn(body, "marketId")
                ? String(body.marketId).trim().toLowerCase()
                : subscription.marketId;
            const group = await VipGroup.findOne({ marketId });
            if (!group) return res.status(404).json({ success: false, message: "VIP group not found." });
            const plan = group.pricing.find((item) => item.duration === (body.plan || subscription.plan));
            if (!plan) return res.status(400).json({ success: false, message: "Select a valid plan for this VIP group." });
            subscription.marketId = group.marketId;
            subscription.marketName = group.name;
            subscription.badge = group.badge;
            subscription.priceUSD = plan.priceUSD;
            if (Object.hasOwn(body, "plan") && !Object.hasOwn(body, "price")) {
                subscription.price = plan.pricePKR;
            }
        }
        for (const field of allowedFields) {
            if (Object.hasOwn(body, field)) subscription[field] = body[field];
        }
        if (body.status === "Active") {
            subscription.paymentStatus = subscription.isDemo ? "Demo" : "Paid";
            if (!wasConfirmed || !subscription.paymentConfirmedAt) subscription.paymentConfirmedAt = new Date();
            if (!subscription.startDate) subscription.startDate = new Date();
        } else if (body.status === "Rejected") {
            subscription.paymentStatus = "Rejected";
        } else if (body.status === "Pending") {
            subscription.paymentStatus = subscription.isDemo ? "Demo" : "Pending";
            subscription.paymentConfirmedAt = null;
        }
        await subscription.save();

        if (body.status && body.status !== previousStatus) {
            void notifyClient({
                email: subscription.customerEmail,
                type: "vip-subscription-status",
                title: "VIP subscription updated",
                message: `Your ${subscription.marketName} subscription status is now ${subscription.status.toLowerCase()}.`,
                href: "/dashboard/vip-groups",
                sendEmail: subscription.status !== "Active"
            });
        }

        let receiptSent = false;
        try {
            receiptSent = await sendReceiptIfNeeded(subscription);
        } catch (error) {
            console.error("VIP subscription updated, but receipt email delivery failed.", {
                subscriptionId: subscription.id,
                message: error.message
            });
            return res.status(502).json({
                success: false,
                message: "Subscription updated, but the receipt email could not be sent. Use the resend receipt action.",
                subscription: serializeVipSubscription(subscription),
                receiptSent: false
            });
        }
        return res.status(200).json({
            success: true,
            subscription: serializeVipSubscription(subscription),
            receiptSent
        });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "VIP subscription could not be updated.");
    }
};

export const deleteVipSubscription = async (req, res) => {
    try {
        const subscription = await VipSubscription.findByIdAndDelete(req.params.subscriptionId);
        if (!subscription) return res.status(404).json({ success: false, message: "VIP subscription not found." });
        return res.status(200).json({ success: true, message: "VIP subscription deleted." });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "VIP subscription could not be deleted.");
    }
};

export const resendVipSubscriptionReceipt = async (req, res) => {
    try {
        const subscription = await VipSubscription.findById(req.params.subscriptionId);
        if (!subscription) return res.status(404).json({ success: false, message: "VIP subscription not found." });
        if (subscription.status !== "Active" || !["Paid", "Demo"].includes(subscription.paymentStatus)) {
            return res.status(409).json({ success: false, message: "Only active subscriptions can receive a receipt." });
        }
        await sendVipReceiptEmail({
            email: subscription.customerEmail,
            name: subscription.customerName,
            subscription: { ...subscription.toJSON(), _id: subscription._id }
        });
        subscription.receiptSentAt = new Date();
        await subscription.save();
        return res.status(200).json({
            success: true,
            message: "Payment receipt sent.",
            subscription: serializeVipSubscription(subscription)
        });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "Payment receipt could not be sent.");
    }
};

export const listVipAdminNotifications = async (_req, res) => {
    try {
        const [notifications, unreadCount] = await Promise.all([
            VipAdminNotification.find().sort({ createdAt: -1 }).limit(50),
            VipAdminNotification.countDocuments({ readAt: null })
        ]);
        return res.status(200).json({
            success: true,
            notifications: notifications.map((notification) => notification.toJSON()),
            unreadCount
        });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "Admin notifications could not be loaded.");
    }
};

export const markVipAdminNotificationRead = async (req, res) => {
    try {
        const notification = await VipAdminNotification.findByIdAndUpdate(
            req.params.notificationId,
            { readAt: new Date() },
            { new: true, runValidators: true }
        );
        if (!notification) return res.status(404).json({ success: false, message: "Notification not found." });
        return res.status(200).json({ success: true, notification: notification.toJSON() });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "Notification could not be marked as read.");
    }
};

export const markAllVipAdminNotificationsRead = async (_req, res) => {
    try {
        await VipAdminNotification.updateMany({ readAt: null }, { readAt: new Date() });
        return res.status(200).json({ success: true, message: "All notifications marked as read." });
    } catch (error) {
        return handleVipSubscriptionError(res, error, "Notifications could not be marked as read.");
    }
};

export const seedVipGroupsIfEmpty = async () => {
    if (await VipGroup.exists({})) return;

    try {
        await VipGroup.insertMany(defaultVipGroups.map((group) => ({
            marketId: group.id,
            name: group.name,
            badge: group.badge,
            description: group.description,
            features: group.features,
            pricing: group.pricing
        })), { ordered: false });
    } catch (error) {
        const groupCount = await VipGroup.countDocuments();
        if (error.code !== 11000 || groupCount < defaultVipGroups.length) throw error;
    }
};

export const listVipGroups = async (_req, res) => {
    try {
        const groups = await VipGroup.find().sort({ createdAt: 1 });
        return res.status(200).json({ success: true, groups: groups.map((group) => group.toJSON()) });
    } catch (error) {
        return handleVipGroupError(res, error, "VIP groups could not be loaded.");
    }
};

export const getVipGroupById = async (req, res) => {
    try {
        const group = await VipGroup.findOne({ marketId: req.params.marketId.toLowerCase() });
        if (!group) return res.status(404).json({ success: false, message: "VIP group not found." });
        return res.status(200).json({ success: true, group: group.toJSON() });
    } catch (error) {
        return handleVipGroupError(res, error, "VIP group could not be loaded.");
    }
};

export const createVipGroup = async (req, res) => {
    try {
        const group = await VipGroup.create(getVipGroupPayload(req.body));
        return res.status(201).json({ success: true, group: group.toJSON() });
    } catch (error) {
        return handleVipGroupError(res, error, "VIP group could not be created.");
    }
};

export const updateVipGroup = async (req, res) => {
    try {
        const body = req.body && typeof req.body === "object" ? req.body : {};
        const marketId = req.params.marketId.toLowerCase();
        if (body.marketId && body.marketId.trim().toLowerCase() !== marketId) {
            return res.status(400).json({ success: false, message: "VIP group ID cannot be changed." });
        }
        const group = await VipGroup.findOne({ marketId });
        if (!group) return res.status(404).json({ success: false, message: "VIP group not found." });

        Object.assign(group, getVipGroupPayload(body));
        group.marketId = marketId;
        await group.save();
        return res.status(200).json({ success: true, group: group.toJSON() });
    } catch (error) {
        return handleVipGroupError(res, error, "VIP group could not be updated.");
    }
};

export const deleteVipGroup = async (req, res) => {
    try {
        const marketId = req.params.marketId.toLowerCase();
        const group = await VipGroup.findOne({ marketId });
        if (!group) return res.status(404).json({ success: false, message: "VIP group not found." });
        if (await VipGroup.countDocuments() <= 1) {
            return res.status(409).json({
                success: false,
                message: "At least one VIP group must remain available."
            });
        }

        await group.deleteOne();
        return res.status(200).json({ success: true, message: "VIP group deleted successfully." });
    } catch (error) {
        return handleVipGroupError(res, error, "VIP group could not be deleted.");
    }
};

export const listProducts = async (req, res) => {
    try {
        const filter = {};
        if (req.query.active === "true") filter.isActive = true;
        if (req.query.category) filter.category = req.query.category;

        const products = await Product.find(filter).sort({ createdAt: -1 });
        return res.status(200).json({ success: true, count: products.length, products });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getProductById = async (req, res) => {
    try {
        const product = await Product.findById(req.params.productId);
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }
        return res.status(200).json({ success: true, product });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Product not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const createProduct = async (req, res) => {
    let uploadedImage;
    let uploadedVideo;
    try {
        const payload = getPayload(req.body);
        const mediaUrl = typeof payload.mediaUrl === "string" ? payload.mediaUrl.trim() : "";
        const videoUrl = typeof payload.howItWorksVideoUrl === "string" ? payload.howItWorksVideoUrl.trim() : "";
        const imageFile = req.files?.image?.[0] || req.file;
        const imageData = [payload.image, payload.imageData].some(
            (value) => typeof value === "string" && /^data:image\/[^;]+;base64,/i.test(value)
        );
        const videoFile = req.files?.howItWorksVideo?.[0];
        const mediaUrlError = imageFile || imageData
            ? ""
            : getPublicMediaUrlError(mediaUrl, "product media");
        const videoUrlError = videoFile ? "" : getPublicMediaUrlError(videoUrl, "video");
        if (mediaUrlError) {
            const error = new Error(mediaUrlError);
            error.statusCode = 400;
            throw error;
        }
        if (videoUrlError) {
            const error = new Error(videoUrlError);
            error.statusCode = 400;
            throw error;
        }

        uploadedImage = await uploadProductImage(req, payload);
        if (videoFile) uploadedVideo = await uploadProductVideo(videoFile.buffer);
        delete payload.image;
        delete payload.imageData;
        delete payload.howItWorksVideoPublicId;
        delete payload.howItWorksVideoSource;
        setFirstPlanPrices(payload);

        if (uploadedImage) {
            payload.mediaUrl = uploadedImage.secure_url;
            payload.imagePublicId = uploadedImage.public_id;
        } else {
            payload.mediaUrl = mediaUrl;
        }
        payload.howItWorksVideoUrl = uploadedVideo?.secure_url || videoUrl;
        payload.howItWorksVideoSource = uploadedVideo ? "cloudinary" : "external";
        payload.howItWorksVideoPublicId = uploadedVideo?.public_id || "";

        if (!payload.mediaUrl && !uploadedImage) {
            const error = new Error("Product media is required");
            error.statusCode = 400;
            throw error;
        }

        const product = await Product.create(payload);
        return res.status(201).json({ success: true, product });
    } catch (error) {
        if (uploadedImage?.public_id) {
            try {
                await cloudinary.uploader.destroy(uploadedImage.public_id);
            } catch (cleanupError) {
                console.error("Unable to clean up an unused product image:", cleanupError.message);
            }
        }
        if (uploadedVideo?.public_id) {
            try {
                await cloudinary.uploader.destroy(uploadedVideo.public_id, { resource_type: "video" });
            } catch (cleanupError) {
                console.error("Unable to clean up an unused product video:", cleanupError.message);
            }
        }
        return res.status(error.statusCode || (error.name === "ValidationError" ? 400 : 500)).json({
            success: false,
            message: error.message
        });
    }
};

export const updateProduct = async (req, res) => {
    let uploadedImage;
    let uploadedVideo;
    try {
        const product = await Product.findById(req.params.productId);
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        const payload = getPayload(req.body);
        const previousImagePublicId = product.imagePublicId;
        const previousVideoPublicId = product.howItWorksVideoPublicId;
        const imageFile = req.files?.image?.[0] || req.file;
        const videoFile = req.files?.howItWorksVideo?.[0];
        const imageData = [payload.image, payload.imageData].some(
            (value) => typeof value === "string" && /^data:image\/[^;]+;base64,/i.test(value)
        );
        const hasReplacementMedia = Boolean(
            imageFile
            || imageData
            || (typeof payload.mediaUrl === "string" && payload.mediaUrl !== product.mediaUrl)
        );
        if (!hasReplacementMedia) delete payload.mediaUrl;
        if (hasReplacementMedia && !imageFile && !imageData) {
            const mediaUrlError = getPublicMediaUrlError(payload.mediaUrl.trim(), "product media");
            if (mediaUrlError) {
                const error = new Error(mediaUrlError);
                error.statusCode = 400;
                throw error;
            }
        }
        uploadedImage = hasReplacementMedia ? await uploadProductImage(req, payload) : null;
        if (videoFile) uploadedVideo = await uploadProductVideo(videoFile.buffer);
        delete payload.image;
        delete payload.imageData;
        delete payload.imagePublicId;
        delete payload.howItWorksVideoPublicId;
        delete payload.howItWorksVideoSource;

        if (uploadedImage) {
            payload.mediaUrl = uploadedImage.secure_url;
            payload.imagePublicId = uploadedImage.public_id;
        } else if (hasReplacementMedia) {
            payload.mediaUrl = payload.mediaUrl.trim();
            payload.imagePublicId = "";
        }
        if (uploadedVideo) {
            payload.howItWorksVideoUrl = uploadedVideo.secure_url;
            payload.howItWorksVideoSource = "cloudinary";
            payload.howItWorksVideoPublicId = uploadedVideo.public_id;
        } else if (payload.howItWorksVideoUrl !== undefined) {
            const videoUrl = typeof payload.howItWorksVideoUrl === "string"
                ? payload.howItWorksVideoUrl.trim()
                : "";
            if (videoUrl !== product.howItWorksVideoUrl) {
                const videoUrlError = getPublicMediaUrlError(videoUrl, "video");
                if (videoUrlError) {
                    const error = new Error(videoUrlError);
                    error.statusCode = 400;
                    throw error;
                }
                payload.howItWorksVideoUrl = videoUrl;
                payload.howItWorksVideoSource = "external";
                payload.howItWorksVideoPublicId = "";
            } else {
                delete payload.howItWorksVideoUrl;
            }
        }
        const shouldRemovePreviousVideo = Boolean(
            previousVideoPublicId
            && (uploadedVideo || (
                payload.howItWorksVideoUrl !== undefined
                && payload.howItWorksVideoUrl !== product.howItWorksVideoUrl
            ))
        );

        Object.assign(product, payload);
        if (Array.isArray(product.pricingPlans) && product.pricingPlans.length > 0) {
            product.pricePKR = `${product.pricingPlans[0].pricePKR} (${product.pricingPlans[0].duration})`;
            product.priceUSD = `${product.pricingPlans[0].priceUSD} (${product.pricingPlans[0].duration})`;
        }

        await product.save();
        if (previousImagePublicId && hasReplacementMedia) {
            try {
                await cloudinary.uploader.destroy(previousImagePublicId);
            } catch (cleanupError) {
                console.error("Updated product image, but unable to remove its previous image:", cleanupError.message);
            }
        }
        if (shouldRemovePreviousVideo) {
            try {
                await cloudinary.uploader.destroy(previousVideoPublicId, { resource_type: "video" });
            } catch (cleanupError) {
                console.error("Updated product video, but unable to remove its previous video:", cleanupError.message);
            }
        }
        return res.status(200).json({ success: true, product });
    } catch (error) {
        if (uploadedImage?.public_id) {
            try {
                await cloudinary.uploader.destroy(uploadedImage.public_id);
            } catch (cleanupError) {
                console.error("Unable to clean up an unused replacement product image:", cleanupError.message);
            }
        }
        if (uploadedVideo?.public_id) {
            try {
                await cloudinary.uploader.destroy(uploadedVideo.public_id, { resource_type: "video" });
            } catch (cleanupError) {
                console.error("Unable to clean up an unused replacement product video:", cleanupError.message);
            }
        }
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Product not found" });
        }
        return res.status(error.statusCode || (error.name === "ValidationError" ? 400 : 500)).json({
            success: false,
            message: error.message
        });
    }
};

export const deleteProduct = async (req, res) => {
    try {
        const product = await Product.findById(req.params.productId);
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        if (product.imagePublicId) {
            const result = await cloudinary.uploader.destroy(product.imagePublicId);
            if (result?.result !== "ok" && result?.result !== "not found") {
                return res.status(502).json({
                    success: false,
                    message: "Product image could not be removed from Cloudinary."
                });
            }
        }
        if (product.howItWorksVideoPublicId) {
            const result = await cloudinary.uploader.destroy(
                product.howItWorksVideoPublicId,
                { resource_type: "video" }
            );
            if (result?.result !== "ok" && result?.result !== "not found") {
                return res.status(502).json({
                    success: false,
                    message: "Product video could not be removed from Cloudinary."
                });
            }
        }
        await product.deleteOne();

        return res.status(200).json({
            success: true,
            message: "Product deleted successfully"
        });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Product not found" });
        }
        return res.status(500).json({ success: false, message: "Product could not be deleted: " + error.message });
    }
};