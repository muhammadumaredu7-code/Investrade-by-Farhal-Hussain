import Course from "../model/Course.js";
import CourseEnrollment from "../model/CourseEnrollment.js";
import User from "../model/User.js";
import {
    buildCourseEnrollmentReceiptPdf,
    sendCourseEnrollmentAdminNotificationEmail,
    sendCourseEnrollmentReceiptEmail
} from "../services/emailVerification.js";
import { notifyAdmins, notifyClient } from "../services/notifications.js";

const serializeEnrollment = (enrollment) => enrollment.toJSON();

const handleEnrollmentError = (res, error, fallbackMessage) => {
    if (error.status) {
        return res.status(error.status).json({ success: false, message: error.message });
    }
    if (error.name === "ValidationError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.name === "CastError") {
        return res.status(400).json({ success: false, message: "Invalid course or enrollment ID." });
    }
    console.error(fallbackMessage, { name: error.name, code: error.code });
    return res.status(500).json({ success: false, message: fallbackMessage });
};

const makeEnrollmentSnapshot = ({ user, course, paymentMethod, paymentStatus, isDemo, status }) => ({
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
    paymentMethod,
    paymentStatus,
    isDemo,
    status,
    progressPercentage: 0,
    completedModules: 0,
    totalModules: course.modules.length,
    lastWatchedModule: ""
});

const sendEnrollmentReceiptEmails = async (enrollment) => {
    const warnings = [];
    let adminEmails = [];
    let adminLookupFailed = false;
    if (!enrollment.adminEmailsSentAt) {
        try {
            const admins = await User.find({
                role: "admin",
                status: "active",
                email: { $nin: [""] }
            }).select("email");
            adminEmails = [...new Set(admins.map((admin) => admin.email).filter(Boolean))];
        } catch (error) {
            adminLookupFailed = true;
            console.error("Academy enrollment was saved, but admin email addresses could not be loaded.", {
                enrollmentId: enrollment.id,
                message: error.message
            });
            warnings.push("Admin email addresses could not be loaded.");
        }
    }

    const serialized = serializeEnrollment(enrollment);
    const emailTasks = [];
    if (!enrollment.receiptSentAt) {
        emailTasks.push({
            recipient: "customer",
            promise: sendCourseEnrollmentReceiptEmail({
                email: enrollment.customerEmail,
                name: enrollment.customerName,
                enrollment: serialized,
                receiptPdf: enrollment.receiptPdf
            })
        });
    }
    if (!enrollment.adminEmailsSentAt) {
        adminEmails.forEach((email) => emailTasks.push({
            recipient: "admin",
            promise: sendCourseEnrollmentAdminNotificationEmail({
                email,
                enrollment: serialized,
                receiptPdf: enrollment.receiptPdf
            })
        }));
    }

    const deliveries = await Promise.allSettled(emailTasks.map((task) => task.promise));
    const customerIndex = emailTasks.findIndex((task) => task.recipient === "customer");
    const customerDelivery = customerIndex === -1 ? null : deliveries[customerIndex];
    let deliveryStatusChanged = false;
    if (customerDelivery?.status === "fulfilled") {
        enrollment.receiptSentAt = new Date();
        deliveryStatusChanged = true;
    } else if (customerDelivery?.status === "rejected") {
        console.error("Academy receipt email delivery failed.", {
            enrollmentId: enrollment.id,
            message: customerDelivery.reason?.message
        });
        warnings.push("Customer receipt email could not be delivered.");
    }

    const adminDeliveries = emailTasks
        .map((task, index) => ({ task, delivery: deliveries[index] }))
        .filter(({ task }) => task.recipient === "admin")
        .map(({ delivery }) => delivery);
    const adminFailures = adminDeliveries.filter((delivery) => delivery.status === "rejected");
    adminFailures.forEach((delivery) => {
        console.error("Academy admin receipt email delivery failed.", {
            enrollmentId: enrollment.id,
            message: delivery.reason?.message
        });
    });
    if (!enrollment.adminEmailsSentAt && adminEmails.length === 0 && !adminLookupFailed) {
        warnings.push("No active admin email address is available.");
    } else if (adminFailures.length > 0) {
        warnings.push("One or more admin receipt emails could not be delivered.");
    } else if (!enrollment.adminEmailsSentAt && adminEmails.length > 0) {
        enrollment.adminEmailsSentAt = new Date();
        enrollment.adminEmailsSentCount = adminEmails.length;
        deliveryStatusChanged = true;
    }

    if (deliveryStatusChanged) {
        try {
            await enrollment.save();
        } catch (error) {
            console.error("Academy receipt emails were sent, but delivery status could not be saved.", {
                enrollmentId: enrollment.id,
                message: error.message
            });
            warnings.push("Email delivery status could not be saved.");
        }
    }

    return {
        warnings,
        emailDelivery: {
            customer: Boolean(enrollment.receiptSentAt),
            adminsSent: enrollment.adminEmailsSentCount || 0
        }
    };
};

const ensureNoActiveDuplicate = async (userId, courseId) => {
    const existing = await CourseEnrollment.findOne({
        userId: String(userId),
        courseId,
        status: { $in: ["PENDING", "ACTIVE", "COMPLETED"] }
    });
    if (existing) {
        const error = new Error("You already have an enrollment for this course.");
        error.status = 409;
        throw error;
    }
};

export const createCourseEnrollment = async (req, res) => {
    try {
        const courseId = String(req.body?.courseId || "").trim();
        if (!courseId) {
            return res.status(400).json({ success: false, message: "Select a course to enroll in." });
        }
        if (String(req.body?.paymentMethod || "") !== "demo") {
            return res.status(400).json({
                success: false,
                message: "Only enrollment preview is available; no live payment gateway is configured."
            });
        }
        if (!req.user.email) {
            return res.status(400).json({
                success: false,
                message: "Add an email address to your account to receive your Academy receipt."
            });
        }

        const course = await Course.findById(courseId);
        if (!course) return res.status(404).json({ success: false, message: "Course not found." });
        await ensureNoActiveDuplicate(req.user._id, course._id);

        const enrollment = new CourseEnrollment(makeEnrollmentSnapshot({
            user: req.user,
            course,
            paymentMethod: "demo",
            paymentStatus: "Demo",
            isDemo: true,
            status: "ACTIVE"
        }));
        enrollment.receiptGeneratedAt = new Date();
        enrollment.receiptFileName = `Investrade-Academy-Receipt-${enrollment.id}.pdf`;
        enrollment.receiptPdf = buildCourseEnrollmentReceiptPdf(enrollment.toJSON());
        enrollment.receiptAvailable = true;
        await enrollment.save();

        const emailResult = await sendEnrollmentReceiptEmails(enrollment);
        void notifyAdmins({
            type: "course-enrollment",
            title: "New course enrollment",
            message: `${enrollment.customerName} enrolled in ${enrollment.courseTitle}.`,
            href: "/admin/content",
            email: false
        });
        void notifyClient({
            email: enrollment.customerEmail,
            type: "course-enrollment",
            title: "Course enrollment confirmed",
            message: `Your enrollment in ${enrollment.courseTitle} is confirmed.`,
            href: "/dashboard/courses",
            sendEmail: false
        });
        return res.status(201).json({
            success: true,
            message: "Enrollment confirmed. No real payment was processed or charged.",
            enrollment: serializeEnrollment(enrollment),
            emailDelivery: emailResult.emailDelivery,
            warnings: emailResult.warnings
        });
    } catch (error) {
        return handleEnrollmentError(res, error, "Course enrollment could not be saved.");
    }
};

export const listMyCourseEnrollments = async (req, res) => {
    try {
        const enrollments = await CourseEnrollment.find({ userId: String(req.user._id) })
            .sort({ createdAt: -1 })
            .limit(200);
        return res.status(200).json({
            success: true,
            enrollments: enrollments.map(serializeEnrollment)
        });
    } catch (error) {
        return handleEnrollmentError(res, error, "Your Academy enrollments could not be loaded.");
    }
};

export const listCourseEnrollments = async (_req, res) => {
    try {
        const enrollments = await CourseEnrollment.find()
            .sort({ createdAt: -1 })
            .limit(500);
        return res.status(200).json({
            success: true,
            enrollments: enrollments.map(serializeEnrollment)
        });
    } catch (error) {
        return handleEnrollmentError(res, error, "Academy enrollments could not be loaded.");
    }
};

export const createAdminCourseEnrollment = async (req, res) => {
    try {
        const userId = String(req.body?.userId || "").trim();
        const courseId = String(req.body?.courseId || "").trim();
        if (!userId || !courseId) {
            return res.status(400).json({ success: false, message: "Select a client and course." });
        }
        const [user, course] = await Promise.all([
            User.findById(userId),
            Course.findById(courseId)
        ]);
        if (!user) return res.status(404).json({ success: false, message: "Client account not found." });
        if (user.role === "admin" || user.status !== "active") {
            return res.status(400).json({ success: false, message: "Select an active client account." });
        }
        if (!user.email) {
            return res.status(400).json({ success: false, message: "The selected client needs an email address." });
        }
        if (!course) return res.status(404).json({ success: false, message: "Course not found." });
        await ensureNoActiveDuplicate(user._id, course._id);

        const status = String(req.body?.status || "ACTIVE").toUpperCase();
        if (!["PENDING", "ACTIVE", "COMPLETED"].includes(status)) {
            return res.status(400).json({ success: false, message: "Select a valid enrollment status." });
        }
        const totalModules = course.modules.length;
        const completedModules = status === "COMPLETED"
            ? totalModules
            : Math.min(totalModules, Math.max(0, Number(req.body?.completedModules) || 0));
        const enrollment = new CourseEnrollment({
            ...makeEnrollmentSnapshot({
                user,
                course,
                paymentMethod: "admin_grant",
                paymentStatus: "Waived",
                isDemo: false,
                status
            }),
            totalModules,
            completedModules,
            progressPercentage: status === "COMPLETED"
                ? 100
                : Math.min(99, Math.max(0, Number(req.body?.progressPercentage) || 0)),
            lastWatchedModule: String(req.body?.lastWatchedModule || "").trim()
        });
        await enrollment.save();
        void notifyClient({
            email: enrollment.customerEmail,
            type: "course-enrollment",
            title: "Course access granted",
            message: `An administrator enrolled you in ${enrollment.courseTitle}.`,
            href: "/dashboard/courses"
        });
        return res.status(201).json({
            success: true,
            message: "Course access granted by an admin.",
            enrollment: serializeEnrollment(enrollment)
        });
    } catch (error) {
        return handleEnrollmentError(res, error, "Admin course enrollment could not be created.");
    }
};

export const updateCourseEnrollment = async (req, res) => {
    try {
        const enrollment = await CourseEnrollment.findById(req.params.enrollmentId);
        if (!enrollment) {
            return res.status(404).json({ success: false, message: "Course enrollment not found." });
        }

        const previousStatus = enrollment.status;
        if (req.body?.status !== undefined) {
            const status = String(req.body.status).toUpperCase();
            if (!["PENDING", "ACTIVE", "COMPLETED", "REJECTED"].includes(status)) {
                return res.status(400).json({ success: false, message: "Select a valid enrollment status." });
            }
            enrollment.status = status;
        }
        if (req.body?.totalModules !== undefined) {
            const totalModules = Number(req.body.totalModules);
            if (!Number.isInteger(totalModules) || totalModules < 0 || totalModules > 500) {
                return res.status(400).json({ success: false, message: "Total modules must be a whole number between 0 and 500." });
            }
            enrollment.totalModules = totalModules;
        }
        if (req.body?.completedModules !== undefined) {
            const completedModules = Number(req.body.completedModules);
            if (!Number.isInteger(completedModules) || completedModules < 0 || completedModules > enrollment.totalModules) {
                return res.status(400).json({ success: false, message: "Completed modules must be a whole number within the course module count." });
            }
            enrollment.completedModules = completedModules;
        }
        if (req.body?.progressPercentage !== undefined) {
            const progressPercentage = Number(req.body.progressPercentage);
            if (!Number.isFinite(progressPercentage) || progressPercentage < 0 || progressPercentage > 100) {
                return res.status(400).json({ success: false, message: "Progress must be between 0 and 100 percent." });
            }
            enrollment.progressPercentage = progressPercentage;
        }
        if (req.body?.lastWatchedModule !== undefined) {
            if (typeof req.body.lastWatchedModule !== "string" || req.body.lastWatchedModule.length > 160) {
                return res.status(400).json({ success: false, message: "Last watched module must be 160 characters or fewer." });
            }
            enrollment.lastWatchedModule = req.body.lastWatchedModule.trim();
        }
        if (enrollment.status === "COMPLETED") {
            enrollment.progressPercentage = 100;
            enrollment.completedModules = enrollment.totalModules;
        }

        await enrollment.save();
        if (enrollment.status !== previousStatus) {
            void notifyClient({
                email: enrollment.customerEmail,
                type: "course-enrollment-status",
                title: "Course enrollment updated",
                message: `Your ${enrollment.courseTitle} enrollment is now ${enrollment.status.toLowerCase()}.`,
                href: "/dashboard/courses"
            });
        }
        return res.status(200).json({
            success: true,
            message: "Course enrollment updated successfully.",
            enrollment: serializeEnrollment(enrollment)
        });
    } catch (error) {
        return handleEnrollmentError(res, error, "Course enrollment could not be updated.");
    }
};

export const deleteCourseEnrollment = async (req, res) => {
    try {
        const enrollment = await CourseEnrollment.findById(req.params.enrollmentId);
        if (!enrollment) {
            return res.status(404).json({ success: false, message: "Course enrollment not found." });
        }
        await enrollment.deleteOne();
        return res.status(200).json({ success: true, message: "Course enrollment deleted successfully." });
    } catch (error) {
        return handleEnrollmentError(res, error, "Course enrollment could not be deleted.");
    }
};

export const getCourseEnrollmentReceipt = async (req, res) => {
    try {
        const enrollment = await CourseEnrollment.findById(req.params.enrollmentId)
            .select("+receiptPdf");
        if (!enrollment) {
            return res.status(404).json({ success: false, message: "Course enrollment not found." });
        }
        if (String(enrollment.userId) !== String(req.user._id) && req.user.role !== "admin") {
            return res.status(403).json({ success: false, message: "You cannot access this Academy receipt." });
        }
        if (
            enrollment.isDemo
            && enrollment.receiptPdf?.length
            && enrollment.receiptPdf.toString("ascii").includes("DEMO MODE")
        ) {
            enrollment.receiptPdf = buildCourseEnrollmentReceiptPdf(enrollment.toJSON());
            enrollment.receiptGeneratedAt = enrollment.receiptGeneratedAt || enrollment.createdAt || new Date();
            await enrollment.save();
        }
        if (!enrollment.receiptPdf?.length) {
            return res.status(404).json({ success: false, message: "The Academy receipt PDF is not available." });
        }

        const safeFileName = (enrollment.receiptFileName || `Investrade-Academy-Receipt-${enrollment.id}.pdf`)
            .replace(/[^a-zA-Z0-9._-]/g, "_");
        res.set({
            "Content-Type": "application/pdf",
            "Content-Disposition": `attachment; filename="${safeFileName}"`,
            "Content-Length": enrollment.receiptPdf.length,
            "Cache-Control": "private, no-store"
        });
        return res.status(200).send(enrollment.receiptPdf);
    } catch (error) {
        return handleEnrollmentError(res, error, "Academy receipt could not be loaded.");
    }
};

export const resendCourseEnrollmentReceipt = async (req, res) => {
    try {
        const enrollment = await CourseEnrollment.findById(req.params.enrollmentId)
            .select("+receiptPdf");
        if (!enrollment) {
            return res.status(404).json({ success: false, message: "Course enrollment not found." });
        }
        if (!enrollment.isDemo || !["ACTIVE", "COMPLETED"].includes(enrollment.status)) {
            return res.status(409).json({
                success: false,
                message: "A receipt can only be sent for an active enrollment without a processed payment."
            });
        }
        if (
            !enrollment.receiptPdf?.length
            || (enrollment.isDemo && enrollment.receiptPdf.toString("ascii").includes("DEMO MODE"))
        ) {
            enrollment.receiptGeneratedAt = new Date();
            enrollment.receiptFileName = `Investrade-Academy-Receipt-${enrollment.id}.pdf`;
            enrollment.receiptPdf = buildCourseEnrollmentReceiptPdf(enrollment.toJSON());
            enrollment.receiptAvailable = true;
        }
        enrollment.receiptSentAt = null;
        enrollment.adminEmailsSentAt = null;
        enrollment.adminEmailsSentCount = 0;
        await enrollment.save();

        const emailResult = await sendEnrollmentReceiptEmails(enrollment);
        return res.status(200).json({
            success: true,
            message: "The Academy receipt was re-sent to the client and active admins.",
            enrollment: serializeEnrollment(enrollment),
            emailDelivery: emailResult.emailDelivery,
            warnings: emailResult.warnings
        });
    } catch (error) {
        return handleEnrollmentError(res, error, "Academy receipt emails could not be sent.");
    }
};
