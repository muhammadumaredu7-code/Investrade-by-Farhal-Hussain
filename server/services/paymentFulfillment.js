import CourseEnrollment from "../model/CourseEnrollment.js";
import { ProductPurchase, VipAdminNotification, VipSubscription } from "../model/Product.js";
import User from "../model/User.js";
import {
    buildCourseEnrollmentReceiptPdf,
    buildProductPurchaseReceiptPdf,
    sendCourseEnrollmentAdminNotificationEmail,
    sendCourseEnrollmentReceiptEmail,
    sendProductPurchaseAdminNotificationEmail,
    sendProductPurchaseReceiptEmail,
    sendVipAdminNotificationEmail,
    sendVipReceiptEmail
} from "./emailVerification.js";
import { getVipPlanExpiryDate } from "../controller/Product.js";

const paymentMethodForProvider = (provider) => provider === "binance" ? "crypto" : "normal";

const sendCourseEmails = async (enrollment) => {
    const warnings = [];
    const admins = await User.find({
        role: "admin",
        status: "active",
        email: { $nin: [""] }
    }).select("email");
    const adminEmails = [...new Set(admins.map((admin) => admin.email).filter(Boolean))];
    const deliveryResults = await Promise.allSettled([
        sendCourseEnrollmentReceiptEmail({
            email: enrollment.customerEmail,
            name: enrollment.customerName,
            enrollment: enrollment.toJSON(),
            receiptPdf: enrollment.receiptPdf
        }),
        ...adminEmails.map((email) => sendCourseEnrollmentAdminNotificationEmail({
            email,
            enrollment: enrollment.toJSON(),
            receiptPdf: enrollment.receiptPdf
        }))
    ]);
    if (deliveryResults[0].status === "fulfilled") {
        enrollment.receiptSentAt = new Date();
        await enrollment.save();
    } else {
        warnings.push("Customer receipt email could not be delivered.");
    }
    if (deliveryResults.slice(1).some((result) => result.status === "rejected")) {
        warnings.push("One or more admin notification emails could not be delivered.");
    }
    return warnings;
};

export const fulfillCourse = async ({ user, course, provider }) => {
    const existing = await CourseEnrollment.findOne({
        userId: String(user._id),
        courseId: course._id,
        status: { $in: ["PENDING", "ACTIVE", "COMPLETED"] }
    });
    if (existing) {
        if (!existing.isDemo) return { fulfillmentId: existing.id, warnings: [] };
        existing.paymentMethod = paymentMethodForProvider(provider);
        existing.paymentStatus = "Paid";
        existing.isDemo = false;
        await existing.save();
        return { fulfillmentId: existing.id, warnings: [] };
    }

    const enrollment = new CourseEnrollment({
        userId: user._id,
        customerName: user.name || user.email,
        customerEmail: user.email,
        customerImage: user.image || "",
        courseId: course._id,
        courseTitle: course.title,
        courseCategory: course.category,
        courseLevel: course.level,
        courseThumbnail: course.thumbnail,
        instructorName: course.instructor?.name || "",
        pricePKR: course.pricePKR,
        priceUSD: course.priceUSD,
        paymentMethod: paymentMethodForProvider(provider),
        paymentStatus: "Paid",
        isDemo: false,
        status: "ACTIVE",
        progressPercentage: 0,
        completedModules: 0,
        totalModules: course.modules.length,
        lastWatchedModule: ""
    });
    enrollment.receiptFileName = `Investrade-Academy-Receipt-${enrollment.id}.pdf`;
    enrollment.receiptGeneratedAt = new Date();
    enrollment.receiptPdf = buildCourseEnrollmentReceiptPdf(enrollment.toJSON());
    enrollment.receiptAvailable = true;
    await enrollment.save();
    const warnings = await sendCourseEmails(enrollment);
    return { fulfillmentId: enrollment.id, warnings };
};

const sendProductEmails = async (purchase) => {
    const warnings = [];
    const admins = await User.find({
        role: "admin",
        status: "active",
        email: { $nin: [""] }
    }).select("email");
    const adminEmails = [...new Set(admins.map((admin) => admin.email).filter(Boolean))];
    const deliveryResults = await Promise.allSettled([
        sendProductPurchaseReceiptEmail({
            email: purchase.customerEmail,
            name: purchase.customerName,
            purchase: purchase.toJSON(),
            receiptPdf: purchase.receiptPdf
        }),
        ...adminEmails.map((email) => sendProductPurchaseAdminNotificationEmail({
            email,
            purchase: purchase.toJSON(),
            receiptPdf: purchase.receiptPdf
        }))
    ]);
    if (deliveryResults[0].status === "fulfilled") {
        purchase.receiptSentAt = new Date();
        await purchase.save();
    } else {
        warnings.push("Customer receipt email could not be delivered.");
    }
    if (deliveryResults.slice(1).some((result) => result.status === "rejected")) {
        warnings.push("One or more admin notification emails could not be delivered.");
    }
    return warnings;
};

export const fulfillProduct = async ({ user, product, plan, provider }) => {
    const activatedAt = new Date();
    const purchase = new ProductPurchase({
        userId: user._id,
        customerName: user.name || user.email,
        customerEmail: user.email,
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
        paymentMethod: paymentMethodForProvider(provider),
        paymentStatus: "Paid",
        isDemo: false,
        status: "APPROVED",
        activatedAt,
        expiresAt: getVipPlanExpiryDate(plan.duration, activatedAt)
    });
    purchase.receiptFileName = `Investrade-Product-Receipt-${purchase.id}.pdf`;
    purchase.receiptGeneratedAt = activatedAt;
    purchase.receiptPdf = buildProductPurchaseReceiptPdf(purchase.toJSON());
    await purchase.save();
    const warnings = await sendProductEmails(purchase);
    return { fulfillmentId: purchase.id, warnings };
};

export const fulfillVip = async ({ user, group, plan, provider }) => {
    const paymentConfirmedAt = new Date();
    const subscription = new VipSubscription({
        userId: user._id,
        customerName: user.name || user.email,
        customerEmail: user.email,
        marketId: group.marketId,
        marketName: group.name,
        badge: group.badge,
        plan: plan.duration,
        price: plan.pricePKR,
        priceUSD: plan.priceUSD,
        paymentMethod: paymentMethodForProvider(provider),
        autoRecurring: false,
        isDemo: false,
        paymentStatus: "Paid",
        status: "Active",
        paymentConfirmedAt,
        startDate: paymentConfirmedAt,
        expiryDate: getVipPlanExpiryDate(plan.duration, paymentConfirmedAt),
        features: group.features
    });
    await subscription.save();
    const warnings = [];
    try {
        await sendVipReceiptEmail({
            email: subscription.customerEmail,
            name: subscription.customerName,
            subscription: { ...subscription.toJSON(), _id: subscription._id }
        });
        subscription.receiptSentAt = new Date();
        await subscription.save();
    } catch (error) {
        console.error("VIP customer receipt email could not be delivered.", { message: error.message });
        warnings.push("Customer receipt email could not be delivered.");
    }
    try {
        const admins = await User.find({
            role: "admin",
            status: "active",
            email: { $nin: [""] }
        }).select("email");
        const adminEmails = [...new Set(admins.map((admin) => admin.email).filter(Boolean))];
        await Promise.allSettled(adminEmails.map((email) => sendVipAdminNotificationEmail({
            email,
            subscription: { ...subscription.toJSON(), _id: subscription._id }
        })));
        await VipAdminNotification.create({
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
        console.error("VIP admin notification could not be completed.", { message: error.message });
        warnings.push("Admin notification could not be completed.");
    }
    return { fulfillmentId: subscription.id, warnings };
};
