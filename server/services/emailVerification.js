import { createRequire } from "node:module";
import nodemailer from "nodemailer";

const require = createRequire(import.meta.url);
const dummyData = require("../../client/src/assets/dummyData.json");

const getTransporter = () => {
    const host = process.env.SMTP_HOST?.trim();
    const port = Number(process.env.SMTP_PORT);
    const user = process.env.SMTP_USER?.trim();
    const pass = process.env.SMTP_PASS;

    if (!host || !Number.isInteger(port) || port < 1 || port > 65535 || !user || !pass) {
        const error = new Error("Email verification is not configured on the server.");
        error.status = 503;
        throw error;
    }

    const secure = process.env.SMTP_SECURE
        ? process.env.SMTP_SECURE.toLowerCase() === "true"
        : port === 465;

    return nodemailer.createTransport({
        host,
        port,
        secure,
        auth: { user, pass },
        connectionTimeout: 10000,
        greetingTimeout: 10000,
        socketTimeout: 15000
    });
};

const escapeHtml = (value) => value.replace(/[&<>"']/g, (character) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#39;"
})[character]);

const isDemoPaymentRecord = (record) => record?.isDemo === true || record?.paymentStatus === "Demo";

export const assertEmailDeliveryConfigured = () => {
    getTransporter().close();
};

export const getEmailSender = ({
    configuredFrom = process.env.SMTP_FROM,
    smtpUser = process.env.SMTP_USER
} = {}) => {
    const sender = configuredFrom?.trim() || smtpUser?.trim();
    const address = sender?.match(/<([^<>]+)>/)?.[1]?.trim() || sender;
    if (!address) {
        throw new Error("Email sender address is not configured on the server.");
    }

    return { name: "Investrade", address };
};

export const sendMailWithSenderFallback = async ({
    transporter,
    message,
    configuredSender,
    authenticatedSender
}) => {
    try {
        await transporter.sendMail({ ...message, from: configuredSender });
    } catch (error) {
        const responseCode = Number(error?.responseCode);
        const senderWasRejected = error?.command?.toUpperCase().startsWith("MAIL FROM")
            && responseCode >= 500
            && responseCode < 600;
        const senderAddressesMatch = configuredSender.address.toLowerCase()
            === authenticatedSender.address.toLowerCase();

        if (!senderWasRejected || senderAddressesMatch) throw error;

        console.warn("SMTP rejected the configured sender; retrying with the authenticated mailbox.", {
            responseCode
        });
        await transporter.sendMail({ ...message, from: authenticatedSender });
    }
};

export const sendAppNotificationEmail = async ({ email, title, message, href }) => {
    const transporter = getTransporter();
    try {
        const sender = getEmailSender();
        const siteUrl = (process.env.CLIENT_URL || "https://investrade.pk").split(",")[0].trim();
        const destination = new URL(href, siteUrl).toString();
        const safeTitle = escapeHtml(String(title));
        const safeMessage = escapeHtml(String(message));
        const safeDestination = escapeHtml(destination);
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: sender,
            authenticatedSender: getEmailSender({ configuredFrom: "", smtpUser: process.env.SMTP_USER }),
            message: {
                to: email,
                subject: `Investrade: ${title}`,
                text: `${message}\n\nOpen Investrade: ${destination}`,
                html: `<div style="background:#07110a;padding:32px;font-family:Arial,sans-serif;color:#f8fafc"><div style="max-width:560px;margin:0 auto;border:1px solid #a3e63533;border-radius:20px;padding:28px;background:#0b140d"><p style="color:#a3e635;font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase">Investrade update</p><h1 style="font-size:22px">${safeTitle}</h1><p style="color:#cbd5e1;line-height:1.7">${safeMessage}</p><a href="${safeDestination}" style="display:inline-block;margin-top:12px;padding:12px 18px;border-radius:10px;background:#a3e635;color:#07110a;font-weight:bold;text-decoration:none">Open notification</a></div></div>`
            }
        });
    } finally {
        transporter.close();
    }
};

const renderTemplate = (template, values) => template.replace(
    /\{\{(\w+)\}\}/g,
    (_match, key) => values[key] ?? ""
);

export const buildVerificationEmail = async ({ name, code, purpose = "signup" }) => {
    const passwordResetTemplate = {
        ...dummyData.passwordChangeEmail,
        subject: "Your Investrade password reset code",
        preheader: "Use this code to securely reset your Investrade password.",
        heading: "Reset your password",
        intro: "We received a request to reset the password on your Investrade account. Enter this one-time code on the password reset page to continue.",
        plainTextTemplate: "Hi {{name}},\n\nWe received a request to reset the password on your Investrade account. Enter this one-time code on the password reset page to continue:\n\n{{code}}\n\nThis code expires in {{expiresInMinutes}} minutes. Never share it. If you did not request this reset, ignore this email and secure your account.\n\nInvestrade",
        htmlTemplate: dummyData.passwordChangeEmail.htmlTemplate.map((line) => (
            line.replace("this change", "this reset")
        ))
    };
    const templates = {
        "account-deletion": dummyData.accountDeletionEmail,
        "password-change": dummyData.passwordChangeEmail,
        "password-reset": passwordResetTemplate,
        signup: dummyData.verificationEmail
    };
    const template = templates[purpose];
    if (!template?.subject || !template?.plainTextTemplate || !Array.isArray(template.htmlTemplate)) {
        throw new Error("The verification email template is missing or invalid.");
    }

    const logoUrl = template.logoUrl;
    let parsedLogoUrl;
    try {
        parsedLogoUrl = new URL(logoUrl);
    } catch {
        throw new Error("The verification email logo URL is missing or invalid.");
    }
    if (parsedLogoUrl.protocol !== "https:") {
        throw new Error("The verification email logo URL must use HTTPS.");
    }

    const values = {
        name: escapeHtml(name),
        code,
        expiresInMinutes: String(template.expiresInMinutes),
        preheader: escapeHtml(template.preheader || ""),
        heading: escapeHtml(template.heading || ""),
        intro: escapeHtml(template.intro || ""),
        logoUrl: escapeHtml(parsedLogoUrl.href),
        logoAlt: escapeHtml(template.logoAlt || "Investrade"),
        year: String(new Date().getFullYear())
    };

    return {
        subject: template.subject,
        text: renderTemplate(template.plainTextTemplate, { ...values, name }),
        html: template.htmlTemplate.map((line) => renderTemplate(line, values)).join("\n")
    };
};

export const sendVerificationCode = async ({ email, name, code, purpose = "signup" }) => {
    const message = await buildVerificationEmail({ name, code, purpose });
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({
                configuredFrom: "",
                smtpUser: process.env.SMTP_USER
            }),
            message: {
                to: email,
                ...message
            }
        });
    } finally {
        transporter.close();
    }
};

export const buildAccountManagementTrackingEmail = ({ name, trackingCode }) => {
    const clientName = String(name || "Client");
    const code = String(trackingCode || "");
    return {
        subject: "Track your Investrade account management request",
        text: `Hello ${clientName},\n\nYour account management request has been received. Use the tracking code below with your email address on the Account Management page to check its status:\n\n${code}\n\nKeep this code private. Investrade will never ask you to send your MT5 password by email.`,
        html: `<div style="font-family:Arial,sans-serif;color:#14212b;line-height:1.6"><h2 style="color:#397b25">Request received</h2><p>Hello ${escapeHtml(clientName)},</p><p>Your account management request has been received. Use this tracking code with your email address on the Account Management page to check its status:</p><p style="padding:14px;background:#f2f7ef;border-radius:8px;font-family:monospace;font-size:18px;font-weight:bold;letter-spacing:1px">${escapeHtml(code)}</p><p>Keep this code private. Investrade will never ask you to send your MT5 password by email.</p></div>`
    };
};

export const buildAccountManagementClientMessageEmail = ({ name, status, message }) => {
    const clientName = String(name || "Client");
    const clientMessage = String(message || "");
    const statusLabel = String(status || "Updated");
    return {
        subject: "Update on your Investrade account management request",
        text: `Hello ${clientName},\n\nThere is an update to your account management request.\nStatus: ${statusLabel}\n\nMessage from Investrade:\n${clientMessage}\n\nSign in to the Account Management page and use your tracking code and email address to view the update.`,
        html: `<div style="font-family:Arial,sans-serif;color:#14212b;line-height:1.6"><h2 style="color:#397b25">Request update</h2><p>Hello ${escapeHtml(clientName)},</p><p>There is an update to your account management request.</p><p><strong>Status:</strong> ${escapeHtml(statusLabel)}</p><p><strong>Message from Investrade:</strong></p><div style="padding:14px;background:#f2f7ef;border-radius:8px;white-space:pre-wrap">${escapeHtml(clientMessage)}</div><p>Use your tracking code and email address on the Account Management page to view the update.</p></div>`
    };
};

const sendAccountManagementEmail = async ({ email, message }) => {
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({
                configuredFrom: "",
                smtpUser: process.env.SMTP_USER
            }),
            message: { to: email, ...message }
        });
    } finally {
        transporter.close();
    }
};

export const sendAccountManagementTrackingEmail = ({ email, name, trackingCode }) => (
    sendAccountManagementEmail({
        email,
        message: buildAccountManagementTrackingEmail({ name, trackingCode })
    })
);

export const sendAccountManagementClientMessageEmail = ({ email, name, status, message }) => (
    sendAccountManagementEmail({
        email,
        message: buildAccountManagementClientMessageEmail({ name, status, message })
    })
);

export const sendBankTransferReviewNotificationEmail = async ({
    email,
    payment,
    customerName,
    customerEmail,
    itemTitle,
    proofUrl
}) => {
    const subject = `Bank transfer needs review: ${payment.merchantTradeNo}`;
    const text = [
        "A bank transfer screenshot is waiting for admin review.",
        `Customer: ${customerName} (${customerEmail})`,
        `Item: ${itemTitle}`,
        `Amount: PKR ${Number(payment.amount).toLocaleString("en-PK")}`,
        `Transfer time: ${new Date(payment.transferTimestamp).toLocaleString("en-PK", { timeZone: "Asia/Karachi" })} PKT`,
        `Reference: ${payment.merchantTradeNo}`,
        `Payment screenshot: ${proofUrl}`
    ].join("\n");
    const html = `<div style="font-family:Arial,sans-serif;color:#14212b;line-height:1.6"><h2 style="color:#397b25">Bank transfer awaiting review</h2><p><strong>Customer:</strong> ${escapeHtml(customerName)} (${escapeHtml(customerEmail)})</p><p><strong>Item:</strong> ${escapeHtml(itemTitle)}</p><p><strong>Amount:</strong> PKR ${Number(payment.amount).toLocaleString("en-PK")}</p><p><strong>Transfer time:</strong> ${escapeHtml(new Date(payment.transferTimestamp).toLocaleString("en-PK", { timeZone: "Asia/Karachi" }))} PKT</p><p><strong>Reference:</strong> ${escapeHtml(payment.merchantTradeNo)}</p><p><a href="${escapeHtml(proofUrl)}">View payment screenshot</a></p><p>Approve or reject this payment in the Investrade admin panel.</p></div>`;
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({
                configuredFrom: "",
                smtpUser: process.env.SMTP_USER
            }),
            message: { to: email, subject, text, html }
        });
    } finally {
        transporter.close();
    }
};

export const sendBankTransferDecisionEmail = async ({ email, name, approved, message }) => {
    const subject = approved
        ? "Your Investrade payment has been approved"
        : "Update on your Investrade bank transfer";
    const detail = approved
        ? "Your payment is approved and the purchased access is now available in your account."
        : `Your payment screenshot could not be approved. ${message || "Please contact support if you need help."}`;
    const text = `Hello ${name},\n\n${detail}\n\nInvestrade`;
    const html = `<div style="font-family:Arial,sans-serif;color:#14212b;line-height:1.6"><h2 style="color:#397b25">${approved ? "Payment approved" : "Payment needs attention"}</h2><p>Hello ${escapeHtml(name)},</p><p>${escapeHtml(detail)}</p><p>Investrade</p></div>`;
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({
                configuredFrom: "",
                smtpUser: process.env.SMTP_USER
            }),
            message: { to: email, subject, text, html }
        });
    } finally {
        transporter.close();
    }
};

export const buildVipReceiptEmail = ({ name, subscription, confirmedAt = new Date() }) => {
    const receiptId = subscription.id || subscription._id.toString();
    const isDemoPayment = isDemoPaymentRecord(subscription);
    const confirmationDate = new Date(confirmedAt);
    if (!Number.isFinite(confirmationDate.getTime())) {
        throw new Error("VIP receipt confirmation date is invalid.");
    }
    const receiptDate = new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Karachi"
    }).format(confirmationDate);
    const receiptTime = `${new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Karachi"
    }).format(confirmationDate)} PKT`;
    const receiptYear = new Intl.DateTimeFormat("en", {
        year: "numeric",
        timeZone: "Asia/Karachi"
    }).format(confirmationDate);
    const template = dummyData.verificationEmail;
    let logoUrl;
    try {
        logoUrl = new URL(template.logoUrl);
    } catch {
        throw new Error("The VIP receipt email logo URL is missing or invalid.");
    }
    if (logoUrl.protocol !== "https:") {
        throw new Error("The VIP receipt email logo URL must use HTTPS.");
    }
    const safeName = escapeHtml(name || "Client");
    const safeMarket = escapeHtml(subscription.marketName);
    const safePlan = escapeHtml(subscription.plan);
    const safePrice = escapeHtml(subscription.price);
    const safeReceiptId = escapeHtml(receiptId);
    const safeLogoUrl = escapeHtml(logoUrl.href);
    const safeLogoAlt = escapeHtml(template.logoAlt || "Investrade");
    const safePaymentMethod = subscription.paymentMethod === "qr" ? "QR / bank transfer" : "Card";
    const preheader = escapeHtml(isDemoPayment
        ? `VIP subscription activated for ${subscription.marketName}. No real payment was processed.`
        : `Payment confirmed for ${subscription.marketName} VIP subscription.`);
    const text = [
        `Hello ${name || "Client"},`,
        "",
        isDemoPayment
            ? "Your VIP subscription has been activated. No real payment was processed or charged."
            : "Your VIP subscription payment has been confirmed.",
        `Receipt: ${receiptId}`,
        `Date: ${receiptDate}`,
        `Time: ${receiptTime}`,
        `Market: ${subscription.marketName}`,
        `Plan: ${subscription.plan}`,
        `Amount: ${subscription.price}`,
        `Payment method: ${safePaymentMethod}`,
        "",
        "Thank you for choosing Investrade."
    ].join("\n");
    const html = [
        "<!doctype html>",
        "<html lang=\"en\">",
        "<head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>",
        "<body style=\"margin:0;padding:0;background:#f2f5ef;font-family:Arial,Helvetica,sans-serif;color:#142017\">",
        `<div style="display:none;max-height:0;overflow:hidden;opacity:0">${preheader}</div>`,
        "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:#f2f5ef;padding:32px 12px\"><tr><td align=\"center\">",
        "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:560px;background:#07110a;border:1px solid #d5e5c7;border-radius:20px;overflow:hidden\">",
        `<tr><td align="center" style="padding:30px 24px 24px;background:#102416"><img src="${safeLogoUrl}" width="230" alt="${safeLogoAlt}" draggable="false" style="display:block;width:230px;max-width:80%;height:auto;border:0;outline:none;text-decoration:none;pointer-events:none;user-select:none;-ms-interpolation-mode:bicubic"></td></tr>`,
        "<tr><td style=\"padding:12px 28px 32px\">",
        "<p style=\"margin:16px 0 10px;color:#84cc16;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase\">VIP payment receipt</p>",
        `<h1 style="margin:0 0 16px;color:#f7fee7;font-size:28px;line-height:1.25">${isDemoPayment ? "Subscription activated" : "Payment confirmed"}</h1>`,
        `<p style="margin:0 0 20px;color:#d1d5db;font-size:15px;line-height:1.7">Hello ${safeName}, your VIP subscription is active. Thank you for choosing Investrade.</p>`,
        ...(isDemoPayment ? [
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:0 0 20px\"><tr><td style=\"padding:12px 16px;background:#281a08;border:1px solid #8a5a16;border-radius:12px;color:#fcd34d;font-size:12px;line-height:1.6\"><strong>NO PAYMENT PROCESSED</strong><br>This activation did not charge or transfer any money.</td></tr></table>"
        ] : []),
        "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:0 0 20px\"><tr><td style=\"padding:18px 20px;background:#101d12;border:1px solid #365314;border-radius:14px\">",
        `<p style="margin:0 0 6px;color:#aab5a8;font-size:12px">${isDemoPayment ? "Amount (not charged)" : "Amount paid"}</p>`,
        `<p style="margin:0;color:#bef264;font-size:28px;font-weight:bold;line-height:1.2">${safePrice}</p>`,
        "</td></tr></table>",
        "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"border-collapse:collapse\">",
        `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Receipt ID</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px;font-weight:bold;word-break:break-all">${safeReceiptId}</td></tr>`,
        `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Market</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${safeMarket}</td></tr>`,
        `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Plan</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${safePlan}</td></tr>`,
        `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Payment method</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${safePaymentMethod}</td></tr>`,
        `<tr><td style="padding:11px 8px 11px 0;color:#8f9b8e;font-size:12px">Date &amp; time</td><td align="right" style="padding:11px 0;color:#bef264;font-size:12px;font-weight:bold">${receiptDate} · ${receiptTime}</td></tr>`,
        "</table>",
        "<p style=\"margin:24px 0 0;color:#aab5a8;font-size:13px;line-height:1.7\">Keep this email for your records. If you have questions about your subscription, contact Investrade support.</p>",
        "</td></tr>",
        `<tr><td style="padding:18px 24px;background:#050a06;border-top:1px solid #1f3020;text-align:center;color:#71806f;font-size:11px;line-height:1.6">Investrade · Secure access to your investment journey<br>© ${receiptYear} Investrade. All rights reserved.</td></tr>`,
        "</table>",
        "<p style=\"margin:16px 0 0;color:#829080;font-size:11px;line-height:1.5;text-align:center\">This is an automated message; please do not reply.</p>",
        "</td></tr></table>",
        "</body>",
        "</html>"
    ].join("\n");

    return {
        subject: `${isDemoPayment ? "VIP subscription activation" : "VIP payment receipt"} - ${receiptId}`,
        text,
        html
    };
};

export const buildVipAdminNotificationEmail = ({ subscription }) => {
    const isDemoPayment = isDemoPaymentRecord(subscription);
    const template = dummyData.verificationEmail;
    let logoUrl;
    try {
        logoUrl = new URL(template.logoUrl);
    } catch {
        throw new Error("The VIP notification email logo URL is missing or invalid.");
    }
    if (logoUrl.protocol !== "https:") {
        throw new Error("The VIP notification email logo URL must use HTTPS.");
    }
    const customerName = escapeHtml(subscription.customerName);
    const customerEmail = escapeHtml(subscription.customerEmail);
    const marketName = escapeHtml(subscription.marketName);
    const plan = escapeHtml(subscription.plan);
    const price = escapeHtml(subscription.price);
    const receiptId = escapeHtml(subscription.id || subscription._id.toString());
    const confirmedAt = new Date(subscription.paymentConfirmedAt || new Date());
    if (!Number.isFinite(confirmedAt.getTime())) {
        throw new Error("VIP notification confirmation date is invalid.");
    }
    const confirmedTime = `${new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Karachi"
    }).format(confirmedAt)} PKT`;
    return {
        subject: `New VIP subscription activation - ${subscription.id || subscription._id.toString()}`,
        text: [
            "A new VIP subscription was activated.",
            ...(isDemoPayment ? ["No real payment was processed."] : ["Payment has been confirmed."]),
            `Customer: ${subscription.customerName} <${subscription.customerEmail}>`,
            `Market: ${subscription.marketName}`,
            `Plan: ${subscription.plan}`,
            `Amount${isDemoPayment ? " (not charged)" : " paid"}: ${subscription.price}`,
            `Receipt: ${subscription.id || subscription._id.toString()}`,
            `Activated: ${confirmedTime}`
        ].join("\n"),
        html: [
            "<!doctype html>",
            "<html lang=\"en\">",
            "<head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>",
            "<body style=\"margin:0;padding:0;background:#f2f5ef;font-family:Arial,Helvetica,sans-serif;color:#142017\">",
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:#f2f5ef;padding:32px 12px\"><tr><td align=\"center\">",
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:560px;background:#07110a;border:1px solid #d5e5c7;border-radius:20px;overflow:hidden\">",
            `<tr><td align="center" style="padding:30px 24px 24px;background:#102416"><img src="${escapeHtml(logoUrl.href)}" width="230" alt="${escapeHtml(template.logoAlt || "Investrade")}" draggable="false" style="display:block;width:230px;max-width:80%;height:auto;border:0"></td></tr>`,
            "<tr><td style=\"padding:12px 28px 32px\">",
            "<p style=\"margin:16px 0 10px;color:#84cc16;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase\">Admin notification</p>",
            "<h1 style=\"margin:0 0 16px;color:#f7fee7;font-size:26px;line-height:1.25\">New VIP subscription activation</h1>",
            ...(isDemoPayment ? [
                "<p style=\"margin:0 0 20px;padding:12px 16px;background:#281a08;border:1px solid #8a5a16;border-radius:12px;color:#fcd34d;font-size:12px;line-height:1.6\"><strong>NO PAYMENT PROCESSED</strong><br>This activation did not charge or transfer any money.</p>"
            ] : []),
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"border-collapse:collapse\">",
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Customer</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${customerName}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Email</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px;word-break:break-all">${customerEmail}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Market / plan</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${marketName} · ${plan}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Amount${isDemoPayment ? " (not charged)" : " paid"}</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#bef264;font-size:12px;font-weight:bold">${price}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Receipt ID</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${receiptId}</td></tr>`,
            `<tr><td style="padding:11px 8px 0 0;color:#8f9b8e;font-size:12px">Activated</td><td align="right" style="padding:11px 0 0;color:#bef264;font-size:12px;font-weight:bold">${confirmedTime}</td></tr>`,
            "</table>",
            "</td></tr>",
            "<tr><td style=\"padding:18px 24px;background:#050a06;border-top:1px solid #1f3020;text-align:center;color:#71806f;font-size:11px\">Investrade · Automated admin notification</td></tr>",
            "</table></td></tr></table>",
            "</body>",
            "</html>"
        ].join("\n")
    };
};

export const buildProductPurchaseReceiptEmail = ({ name, purchase }) => {
    const receiptId = purchase.id || purchase._id?.toString() || "";
    const isDemoPayment = isDemoPaymentRecord(purchase);
    const activatedAt = new Date(purchase.activatedAt || purchase.createdAt || new Date());
    if (!Number.isFinite(activatedAt.getTime())) {
        throw new Error("Product receipt activation date is invalid.");
    }
    const template = dummyData.verificationEmail;
    let logoUrl;
    try {
        logoUrl = new URL(template.logoUrl);
    } catch {
        throw new Error("The product receipt email logo URL is missing or invalid.");
    }
    if (logoUrl.protocol !== "https:") {
        throw new Error("The product receipt email logo URL must use HTTPS.");
    }

    const safeName = escapeHtml(name || "Client");
    const safeTitle = escapeHtml(purchase.productTitle || "Product subscription");
    const safePlan = escapeHtml(purchase.plan || "Standard");
    const safePrice = escapeHtml(purchase.pricePKR || "Not specified");
    const safeReceiptId = escapeHtml(receiptId);
    const safePaymentMethod = purchase.paymentMethod === "qr" ? "QR / bank transfer" : "Card";
    const safeLogoUrl = escapeHtml(logoUrl.href);
    const receiptDate = new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "Asia/Karachi"
    }).format(activatedAt);
    const receiptTime = `${new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Karachi"
    }).format(activatedAt)} PKT`;
    const receiptYear = new Intl.DateTimeFormat("en", {
        year: "numeric",
        timeZone: "Asia/Karachi"
    }).format(activatedAt);

    return {
        subject: `Product subscription activation - ${receiptId}`,
        text: [
            `Hello ${name || "Client"},`,
            "",
            `Your subscription for ${purchase.productTitle || "your product"} is active.`,
            ...(isDemoPayment ? ["No real payment was processed or charged."] : ["Your payment has been confirmed."]),
            `Receipt: ${receiptId}`,
            `Product: ${purchase.productTitle || "Product subscription"}`,
            `Plan: ${purchase.plan || "Standard"}`,
            `Amount${isDemoPayment ? " (not charged)" : " paid"}: ${purchase.pricePKR || "Not specified"}`,
            `Payment method: ${safePaymentMethod}`,
            `Activated: ${receiptDate} · ${receiptTime}`,
            "",
            "Thank you for choosing Investrade."
        ].join("\n"),
        html: [
            "<!doctype html>",
            "<html lang=\"en\">",
            "<head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>",
            "<body style=\"margin:0;padding:0;background:#f2f5ef;font-family:Arial,Helvetica,sans-serif;color:#142017\">",
            `<div style="display:none;max-height:0;overflow:hidden;opacity:0">Product subscription activated for ${safeTitle}.${isDemoPayment ? " No real payment was processed." : " Payment confirmed."}</div>`,
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:#f2f5ef;padding:32px 12px\"><tr><td align=\"center\">",
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:560px;background:#07110a;border:1px solid #d5e5c7;border-radius:20px;overflow:hidden\">",
            `<tr><td align="center" style="padding:30px 24px 24px;background:#102416"><img src="${safeLogoUrl}" width="230" alt="${escapeHtml(template.logoAlt || "Investrade")}" draggable="false" style="display:block;width:230px;max-width:80%;height:auto;border:0"></td></tr>`,
            "<tr><td style=\"padding:12px 28px 32px\">",
            "<p style=\"margin:16px 0 10px;color:#84cc16;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase\">Product subscription receipt</p>",
            "<h1 style=\"margin:0 0 16px;color:#f7fee7;font-size:28px;line-height:1.25\">Subscription activated</h1>",
            `<p style="margin:0 0 20px;color:#d1d5db;font-size:15px;line-height:1.7">Hello ${safeName}, your subscription for ${safeTitle} is active.</p>`,
            ...(isDemoPayment ? [
                "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:0 0 20px\"><tr><td style=\"padding:12px 16px;background:#281a08;border:1px solid #8a5a16;border-radius:12px;color:#fcd34d;font-size:12px;line-height:1.6\"><strong>NO PAYMENT PROCESSED</strong><br>This activation did not charge or transfer any money.</td></tr></table>"
            ] : []),
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:0 0 20px\"><tr><td style=\"padding:18px 20px;background:#101d12;border:1px solid #365314;border-radius:14px\">",
            `<p style="margin:0 0 6px;color:#aab5a8;font-size:12px">Amount${isDemoPayment ? " (not charged)" : " paid"}</p>`,
            `<p style="margin:0;color:#bef264;font-size:28px;font-weight:bold;line-height:1.2">${safePrice}</p>`,
            "</td></tr></table>",
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"border-collapse:collapse\">",
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Receipt ID</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px;font-weight:bold;word-break:break-all">${safeReceiptId}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Plan</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${safePlan}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Payment method</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${escapeHtml(safePaymentMethod)}</td></tr>`,
            `<tr><td style="padding:11px 8px 0 0;color:#8f9b8e;font-size:12px">Activated</td><td align="right" style="padding:11px 0 0;color:#bef264;font-size:12px;font-weight:bold">${receiptDate} · ${receiptTime}</td></tr>`,
            "</table>",
            "<p style=\"margin:24px 0 0;color:#aab5a8;font-size:13px;line-height:1.7\">Keep this email for your records. Your product subscription is available in your client dashboard.</p>",
            "</td></tr>",
            `<tr><td style="padding:18px 24px;background:#050a06;border-top:1px solid #1f3020;text-align:center;color:#71806f;font-size:11px;line-height:1.6">Investrade · Secure access to your investment journey<br>© ${receiptYear} Investrade. All rights reserved.</td></tr>`,
            "</table>",
            "<p style=\"margin:16px 0 0;color:#829080;font-size:11px;line-height:1.5;text-align:center\">This is an automated message; please do not reply.</p>",
            "</td></tr></table>",
            "</body>",
            "</html>"
        ].join("\n")
    };
};

export const buildProductPurchaseReceiptPdf = (purchase) => {
    const receiptId = purchase.id || purchase._id?.toString() || "";
    const isDemoPayment = isDemoPaymentRecord(purchase);
    const activatedAt = new Date(purchase.activatedAt || purchase.createdAt || "");
    if (!receiptId || !Number.isFinite(activatedAt.getTime())) {
        throw new Error("Product receipt details are incomplete.");
    }

    const receiptDate = new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Karachi"
    }).format(activatedAt);
    const escapePdfText = (value) => String(value)
        .normalize("NFKD")
        .replace(/[^\x20-\x7E]/g, "")
        .replace(/[\\()]/g, "\\$&");
    const fitPdfText = (value, limit = 62) => {
        const ascii = String(value).normalize("NFKD").replace(/[^\x20-\x7E]/g, "");
        return escapePdfText(ascii.length > limit ? `${ascii.slice(0, limit - 3)}...` : ascii);
    };
    const fields = [
        ["Receipt reference", receiptId],
        ["Customer", purchase.customerName || "Client"],
        ["Email", purchase.customerEmail || "Not available"],
        ["Product", purchase.productTitle || "Product subscription"],
        ["Plan", purchase.plan || "Standard"],
        [`Amount${isDemoPayment ? " (not charged)" : " paid"}`, purchase.pricePKR || "Not specified"],
        ["Payment method", purchase.paymentMethod === "qr" ? "QR / bank transfer" : "Card"],
        ["Status", purchase.status || "APPROVED"],
        ["Activated", `${receiptDate} PKT`]
    ];
    const content = [
        "q",
        "0.035 0.10 0.06 rg",
        "0 740 612 102 re f",
        "Q",
        "BT",
        "/F1 22 Tf",
        "1 1 1 rg",
        "1 0 0 1 50 800 Tm",
        "(INVESTRADE) Tj",
        "/F1 10 Tf",
        "1 0 0 1 50 778 Tm",
        "(PRODUCT SUBSCRIPTION RECEIPT) Tj",
        "ET",
        "q",
        "0.83 0.93 0.67 RG",
        "1.5 w",
        "50 724 m 562 724 l S",
        "Q",
        ...fields.flatMap(([label, value], index) => {
            const y = 695 - index * 25;
            return [
                "BT",
                "/F1 10 Tf",
                "0.38 0.43 0.39 rg",
                `1 0 0 1 50 ${y} Tm (${escapePdfText(label)}) Tj`,
                "/F1 10 Tf",
                "0.06 0.10 0.07 rg",
                `1 0 0 1 190 ${y} Tm (${fitPdfText(value)}) Tj`,
                "ET"
            ];
        }),
        ...(isDemoPayment ? [
            "q",
            "0.99 0.96 0.88 rg",
            "50 115 512 76 re f",
            "Q",
            "BT",
            "/F1 11 Tf",
            "0.40 0.25 0.04 rg",
            "1 0 0 1 66 166 Tm",
            "(NO PAYMENT PROCESSED OR CHARGED) Tj",
            "/F1 9 Tf",
            "1 0 0 1 66 146 Tm",
            "(This record is not proof of payment.) Tj",
            "1 0 0 1 66 130 Tm",
            "(It is not proof of a real payment or bank transfer.) Tj",
            "ET"
        ] : []),
        "BT",
        "/F1 8 Tf",
        "0.45 0.49 0.46 rg",
        "1 0 0 1 50 70 Tm",
        "(Investrade - Automated subscription receipt) Tj",
        "ET"
    ].join("\n");
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        `<< /Length ${Buffer.byteLength(content, "ascii")} >>\nstream\n${content}\nendstream`
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    objects.forEach((object, index) => {
        offsets.push(Buffer.byteLength(pdf, "ascii"));
        pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xrefOffset = Buffer.byteLength(pdf, "ascii");
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach((offset) => {
        pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    });
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    return Buffer.from(pdf, "ascii");
};

export const buildProductPurchaseAdminNotificationEmail = ({ purchase }) => {
    const receiptId = purchase.id || purchase._id?.toString() || "";
    const isDemoPayment = isDemoPaymentRecord(purchase);
    const activatedAt = new Date(purchase.activatedAt || purchase.createdAt || new Date());
    if (!Number.isFinite(activatedAt.getTime())) {
        throw new Error("Product admin notification activation date is invalid.");
    }
    const template = dummyData.verificationEmail;
    let logoUrl;
    try {
        logoUrl = new URL(template.logoUrl);
    } catch {
        throw new Error("The product notification email logo URL is missing or invalid.");
    }
    if (logoUrl.protocol !== "https:") {
        throw new Error("The product notification email logo URL must use HTTPS.");
    }

    const customerName = escapeHtml(purchase.customerName || "Client");
    const customerEmail = escapeHtml(purchase.customerEmail || "");
    const productTitle = escapeHtml(purchase.productTitle || "Product subscription");
    const plan = escapeHtml(purchase.plan || "Standard");
    const price = escapeHtml(purchase.pricePKR || "Not specified");
    const paymentMethod = escapeHtml(purchase.paymentMethod === "qr" ? "QR / bank transfer" : "Card");
    const confirmedTime = `${new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Karachi"
    }).format(activatedAt)} PKT`;
    return {
        subject: `New product subscription activation - ${receiptId}`,
        text: [
            "A new product subscription was activated.",
            ...(isDemoPayment ? ["No real payment was processed."] : ["Payment has been confirmed."]),
            `Customer: ${purchase.customerName || "Client"} <${purchase.customerEmail || ""}>`,
            `Product: ${purchase.productTitle || "Product subscription"}`,
            `Plan: ${purchase.plan || "Standard"}`,
            `Amount${isDemoPayment ? " (not charged)" : " paid"}: ${purchase.pricePKR || "Not specified"}`,
            `Payment method: ${purchase.paymentMethod === "qr" ? "QR / bank transfer" : "Card"}`,
            `Receipt: ${receiptId}`,
            `Activated: ${confirmedTime}`
        ].join("\n"),
        html: [
            "<!doctype html>",
            "<html lang=\"en\">",
            "<head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>",
            "<body style=\"margin:0;padding:0;background:#f2f5ef;font-family:Arial,Helvetica,sans-serif;color:#142017\">",
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:#f2f5ef;padding:32px 12px\"><tr><td align=\"center\">",
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:560px;background:#07110a;border:1px solid #d5e5c7;border-radius:20px;overflow:hidden\">",
            `<tr><td align="center" style="padding:30px 24px 24px;background:#102416"><img src="${escapeHtml(logoUrl.href)}" width="230" alt="${escapeHtml(template.logoAlt || "Investrade")}" draggable="false" style="display:block;width:230px;max-width:80%;height:auto;border:0"></td></tr>`,
            "<tr><td style=\"padding:12px 28px 32px\">",
            "<p style=\"margin:16px 0 10px;color:#84cc16;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase\">Admin notification</p>",
            "<h1 style=\"margin:0 0 16px;color:#f7fee7;font-size:26px;line-height:1.25\">New product subscription activation</h1>",
            ...(isDemoPayment ? [
                "<p style=\"margin:0 0 20px;padding:12px 16px;background:#281a08;border:1px solid #8a5a16;border-radius:12px;color:#fcd34d;font-size:12px;line-height:1.6\"><strong>NO PAYMENT PROCESSED</strong><br>This activation did not charge or transfer any money.</p>"
            ] : []),
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"border-collapse:collapse\">",
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Customer</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${customerName}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Email</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px;word-break:break-all">${customerEmail}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Product / plan</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${productTitle} · ${plan}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Amount${isDemoPayment ? " (not charged)" : " paid"}</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#bef264;font-size:12px;font-weight:bold">${price}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Payment method</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${paymentMethod}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Receipt ID</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#bef264;font-size:12px;font-weight:bold">${escapeHtml(receiptId)}</td></tr>`,
            `<tr><td style="padding:11px 8px 0 0;color:#8f9b8e;font-size:12px">Activated</td><td align="right" style="padding:11px 0 0;color:#bef264;font-size:12px;font-weight:bold">${confirmedTime}</td></tr>`,
            "</table>",
            "</td></tr>",
            "<tr><td style=\"padding:18px 24px;background:#050a06;border-top:1px solid #1f3020;text-align:center;color:#71806f;font-size:11px\">Investrade · Automated admin notification</td></tr>",
            "</table></td></tr></table>",
            "</body>",
            "</html>"
        ].join("\n")
    };
};

export const sendVipAdminNotificationEmail = async ({ email, subscription }) => {
    const message = buildVipAdminNotificationEmail({ subscription });
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({ configuredFrom: "", smtpUser: process.env.SMTP_USER }),
            message: { to: email, ...message }
        });
    } finally {
        transporter.close();
    }
};

export const sendVipReceiptEmail = async ({ email, name, subscription }) => {
    const message = buildVipReceiptEmail({
        name,
        subscription,
        confirmedAt: subscription.paymentConfirmedAt || new Date()
    });
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({ configuredFrom: "", smtpUser: process.env.SMTP_USER }),
            message: { to: email, ...message }
        });
    } finally {
        transporter.close();
    }
};

export const buildProductPurchaseReceiptAttachment = ({ purchase, receiptPdf }) => {
    if (!Buffer.isBuffer(receiptPdf) || receiptPdf.length === 0) {
        throw new Error("The product receipt PDF is not available to attach.");
    }
    const filename = (
        purchase.receiptFileName
        || `Investrade-Product-Receipt-${purchase.id || purchase._id?.toString()}.pdf`
    ).replace(/[^a-zA-Z0-9._-]/g, "_");
    return {
        filename,
        content: receiptPdf,
        contentType: "application/pdf"
    };
};

export const sendProductPurchaseReceiptEmail = async ({ email, name, purchase, receiptPdf }) => {
    const message = buildProductPurchaseReceiptEmail({ name, purchase });
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({ configuredFrom: "", smtpUser: process.env.SMTP_USER }),
            message: {
                to: email,
                ...message,
                attachments: [buildProductPurchaseReceiptAttachment({ purchase, receiptPdf })]
            }
        });
    } finally {
        transporter.close();
    }
};

export const sendProductPurchaseAdminNotificationEmail = async ({ email, purchase, receiptPdf }) => {
    const message = buildProductPurchaseAdminNotificationEmail({ purchase });
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({ configuredFrom: "", smtpUser: process.env.SMTP_USER }),
            message: {
                to: email,
                ...message,
                attachments: [buildProductPurchaseReceiptAttachment({ purchase, receiptPdf })]
            }
        });
    } finally {
        transporter.close();
    }
};

const getCourseEnrollmentEmailContext = (enrollment) => {
    const receiptId = enrollment.id || enrollment._id?.toString() || "";
    const receiptDate = new Date(enrollment.receiptGeneratedAt || enrollment.createdAt || "");
    if (!receiptId || !Number.isFinite(receiptDate.getTime())) {
        throw new Error("Course enrollment receipt details are incomplete.");
    }

    const template = dummyData.verificationEmail;
    let logoUrl;
    try {
        logoUrl = new URL(template.logoUrl);
    } catch {
        throw new Error("The Academy receipt email logo URL is missing or invalid.");
    }
    if (logoUrl.protocol !== "https:") {
        throw new Error("The Academy receipt email logo URL must use HTTPS.");
    }

    return {
        receiptId,
        receiptDate,
        safeLogoUrl: escapeHtml(logoUrl.href),
        safeReceiptId: escapeHtml(receiptId),
        safeCourseTitle: escapeHtml(enrollment.courseTitle || "Academy course"),
        safeCustomerName: escapeHtml(enrollment.customerName || "Client"),
        safeCustomerEmail: escapeHtml(enrollment.customerEmail || ""),
        safePrice: escapeHtml(enrollment.pricePKR || "Not specified"),
        formattedDate: new Intl.DateTimeFormat("en-GB", {
            dateStyle: "medium",
            timeStyle: "short",
            timeZone: "Asia/Karachi"
        }).format(receiptDate),
        receiptYear: new Intl.DateTimeFormat("en", {
            year: "numeric",
            timeZone: "Asia/Karachi"
        }).format(receiptDate)
    };
};

export const buildCourseEnrollmentReceiptEmail = ({ name, enrollment }) => {
    const context = getCourseEnrollmentEmailContext(enrollment);
    const isDemoPayment = isDemoPaymentRecord(enrollment);
    const safeName = escapeHtml(name || enrollment.customerName || "Client");
    const receiptTime = `${new Intl.DateTimeFormat("en-US", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true,
        timeZone: "Asia/Karachi"
    }).format(context.receiptDate)} PKT`;

    return {
        subject: `Academy enrollment - ${context.receiptId}`,
        text: [
            `Hello ${name || enrollment.customerName || "Client"},`,
            "",
            `Your enrollment for ${enrollment.courseTitle || "your Academy course"} is active.`,
            ...(isDemoPayment ? ["No real payment was processed or charged."] : ["Your payment has been confirmed."]),
            `Receipt: ${context.receiptId}`,
            `Course: ${enrollment.courseTitle || "Academy course"}`,
            `Amount${isDemoPayment ? " (not charged)" : " paid"}: ${enrollment.pricePKR || "Not specified"}`,
            `Payment status: ${enrollment.paymentStatus === "Demo" ? "No payment processed" : enrollment.paymentStatus || "Not specified"}`,
            `Date: ${context.formattedDate} · ${receiptTime}`,
            "",
            "Your course is available in your client dashboard.",
            "Thank you for choosing Investrade Academy."
        ].join("\n"),
        html: [
            "<!doctype html>",
            "<html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>",
            "<body style=\"margin:0;padding:0;background:#f2f5ef;font-family:Arial,Helvetica,sans-serif;color:#142017\">",
            `<div style="display:none;max-height:0;overflow:hidden;opacity:0">Academy enrollment for ${context.safeCourseTitle}.${isDemoPayment ? " No real payment was processed." : " Payment confirmed."}</div>`,
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:#f2f5ef;padding:32px 12px\"><tr><td align=\"center\">",
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:560px;background:#07110a;border:1px solid #d5e5c7;border-radius:20px;overflow:hidden\">",
            `<tr><td align=\"center\" style="padding:30px 24px 24px;background:#102416"><img src="${context.safeLogoUrl}" width="230" alt="${escapeHtml(dummyData.verificationEmail.logoAlt || "Investrade")}" draggable="false" style="display:block;width:230px;max-width:80%;height:auto;border:0"></td></tr>`,
            "<tr><td style=\"padding:12px 28px 32px\">",
            "<p style=\"margin:16px 0 10px;color:#84cc16;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase\">Academy enrollment receipt</p>",
            "<h1 style=\"margin:0 0 16px;color:#f7fee7;font-size:28px;line-height:1.25\">Course access confirmed</h1>",
            `<p style="margin:0 0 20px;color:#d1d5db;font-size:15px;line-height:1.7">Hello ${safeName}, your enrollment for <strong>${context.safeCourseTitle}</strong> is active.</p>`,
            ...(isDemoPayment ? [
                "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"margin:0 0 20px\"><tr><td style=\"padding:12px 16px;background:#281a08;border:1px solid #8a5a16;border-radius:12px;color:#fcd34d;font-size:12px;line-height:1.6\"><strong>NO PAYMENT PROCESSED</strong><br>No money was charged or transferred for this enrollment.</td></tr></table>"
            ] : []),
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"border-collapse:collapse\">",
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Receipt reference</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px;font-weight:bold;word-break:break-all">${context.safeReceiptId}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Course</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${context.safeCourseTitle}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Amount${isDemoPayment ? " (not charged)" : " paid"}</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#bef264;font-size:12px;font-weight:bold">${context.safePrice}</td></tr>`,
            `<tr><td style="padding:11px 8px 0 0;color:#8f9b8e;font-size:12px">Enrolled</td><td align="right" style="padding:11px 0 0;color:#bef264;font-size:12px;font-weight:bold">${context.formattedDate} · ${receiptTime}</td></tr>`,
            "</table>",
            "<p style=\"margin:24px 0 0;color:#aab5a8;font-size:13px;line-height:1.7\">Keep this email for your records. Your course is available from the client dashboard.</p>",
            "</td></tr>",
            `<tr><td style="padding:18px 24px;background:#050a06;border-top:1px solid #1f3020;text-align:center;color:#71806f;font-size:11px;line-height:1.6">Investrade Academy · Automated receipt<br>© ${context.receiptYear} Investrade. All rights reserved.</td></tr>`,
            "</table></td></tr></table>",
            "</body></html>"
        ].join("\n")
    };
};

export const buildCourseEnrollmentAdminNotificationEmail = ({ enrollment }) => {
    const context = getCourseEnrollmentEmailContext(enrollment);
    const isDemoPayment = isDemoPaymentRecord(enrollment);
    return {
        subject: `New Academy enrollment - ${context.receiptId}`,
        text: [
            "A new Academy enrollment was created.",
            ...(isDemoPayment ? ["No real payment was processed or charged."] : ["Payment has been confirmed."]),
            `Customer: ${enrollment.customerName || "Client"}`,
            `Email: ${enrollment.customerEmail || "Not available"}`,
            `Course: ${enrollment.courseTitle || "Academy course"}`,
            `Amount${isDemoPayment ? " (not charged)" : " paid"}: ${enrollment.pricePKR || "Not specified"}`,
            `Receipt: ${context.receiptId}`,
            `Date: ${context.formattedDate}`
        ].join("\n"),
        html: [
            "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1\"></head>",
            "<body style=\"margin:0;padding:0;background:#f2f5ef;font-family:Arial,Helvetica,sans-serif;color:#142017\">",
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"background:#f2f5ef;padding:32px 12px\"><tr><td align=\"center\">",
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"max-width:560px;background:#07110a;border:1px solid #d5e5c7;border-radius:20px;overflow:hidden\">",
            `<tr><td align=\"center\" style="padding:30px 24px 24px;background:#102416"><img src="${context.safeLogoUrl}" width="230" alt="${escapeHtml(dummyData.verificationEmail.logoAlt || "Investrade")}" draggable="false" style="display:block;width:230px;max-width:80%;height:auto;border:0"></td></tr>`,
            "<tr><td style=\"padding:12px 28px 32px\">",
            "<p style=\"margin:16px 0 10px;color:#84cc16;font-size:11px;font-weight:bold;letter-spacing:2px;text-transform:uppercase\">Admin notification</p>",
            "<h1 style=\"margin:0 0 16px;color:#f7fee7;font-size:26px;line-height:1.25\">New course enrollment</h1>",
            ...(isDemoPayment ? [
                "<p style=\"margin:0 0 20px;padding:12px 16px;background:#281a08;border:1px solid #8a5a16;border-radius:12px;color:#fcd34d;font-size:12px;line-height:1.6\"><strong>NO PAYMENT PROCESSED</strong><br>This enrollment did not charge or transfer money.</p>"
            ] : []),
            "<table role=\"presentation\" width=\"100%\" cellspacing=\"0\" cellpadding=\"0\" style=\"border-collapse:collapse\">",
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Customer</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${context.safeCustomerName}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Email</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px;word-break:break-all">${context.safeCustomerEmail}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Course</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#f7fee7;font-size:12px">${context.safeCourseTitle}</td></tr>`,
            `<tr><td style="padding:11px 8px 11px 0;border-bottom:1px solid #1f3020;color:#8f9b8e;font-size:12px">Amount${isDemoPayment ? " (not charged)" : " paid"}</td><td align="right" style="padding:11px 0;border-bottom:1px solid #1f3020;color:#bef264;font-size:12px;font-weight:bold">${context.safePrice}</td></tr>`,
            `<tr><td style="padding:11px 8px 0 0;color:#8f9b8e;font-size:12px">Receipt</td><td align="right" style="padding:11px 0 0;color:#f7fee7;font-size:12px">${context.safeReceiptId}</td></tr>`,
            "</table></td></tr>",
            "<tr><td style=\"padding:18px 24px;background:#050a06;border-top:1px solid #1f3020;text-align:center;color:#71806f;font-size:11px\">Investrade · Automated admin notification</td></tr>",
            "</table></td></tr></table></body></html>"
        ].join("\n")
    };
};

export const buildCourseEnrollmentReceiptPdf = (enrollment) => {
    const receiptId = enrollment.id || enrollment._id?.toString() || "";
    const isDemoPayment = isDemoPaymentRecord(enrollment);
    const enrolledAt = new Date(enrollment.receiptGeneratedAt || enrollment.createdAt || "");
    if (!receiptId || !Number.isFinite(enrolledAt.getTime())) {
        throw new Error("Course enrollment receipt details are incomplete.");
    }
    const receiptDate = new Intl.DateTimeFormat("en-GB", {
        dateStyle: "medium",
        timeStyle: "short",
        timeZone: "Asia/Karachi"
    }).format(enrolledAt);
    const escapePdfText = (value) => String(value)
        .normalize("NFKD")
        .replace(/[^\x20-\x7E]/g, "")
        .replace(/[\\()]/g, "\\$&");
    const fitPdfText = (value, limit = 62) => {
        const ascii = String(value).normalize("NFKD").replace(/[^\x20-\x7E]/g, "");
        return escapePdfText(ascii.length > limit ? `${ascii.slice(0, limit - 3)}...` : ascii);
    };
    const fields = [
        ["Receipt reference", receiptId],
        ["Customer", enrollment.customerName || "Client"],
        ["Email", enrollment.customerEmail || "Not available"],
        ["Course", enrollment.courseTitle || "Academy course"],
        [`Amount${isDemoPayment ? " (not charged)" : " paid"}`, enrollment.pricePKR || "Not specified"],
        ["Payment status", enrollment.paymentStatus === "Demo" ? "No payment processed" : enrollment.paymentStatus || "Not specified"],
        ["Enrollment status", enrollment.status || "ACTIVE"],
        ["Enrolled", `${receiptDate} PKT`]
    ];
    const content = [
        "q", "0.035 0.10 0.06 rg", "0 740 612 102 re f", "Q",
        "BT", "/F1 22 Tf", "1 1 1 rg", "1 0 0 1 50 800 Tm", "(INVESTRADE) Tj",
        "/F1 10 Tf", "1 0 0 1 50 778 Tm", "(ACADEMY COURSE ENROLLMENT RECEIPT) Tj", "ET",
        "q", "0.83 0.93 0.67 RG", "1.5 w", "50 724 m 562 724 l S", "Q",
        ...fields.flatMap(([label, value], index) => {
            const y = 695 - index * 25;
            return [
                "BT", "/F1 10 Tf", "0.38 0.43 0.39 rg",
                `1 0 0 1 50 ${y} Tm (${escapePdfText(label)}) Tj`,
                "/F1 10 Tf", "0.06 0.10 0.07 rg",
                `1 0 0 1 190 ${y} Tm (${fitPdfText(value)}) Tj`, "ET"
            ];
        }),
        ...(isDemoPayment ? [
            "q", "0.99 0.96 0.88 rg", "50 115 512 76 re f", "Q",
            "BT", "/F1 11 Tf", "0.40 0.25 0.04 rg",
            "1 0 0 1 66 166 Tm", "(NO PAYMENT PROCESSED OR CHARGED) Tj",
            "/F1 9 Tf", "1 0 0 1 66 146 Tm", "(This record is not proof of payment.) Tj",
            "1 0 0 1 66 130 Tm", "(It is not proof of a real payment or bank transfer.) Tj", "ET"
        ] : []),
        "BT", "/F1 8 Tf", "0.45 0.49 0.46 rg", "1 0 0 1 50 70 Tm",
        "(Investrade Academy - Automated receipt) Tj", "ET"
    ].join("\n");
    const objects = [
        "<< /Type /Catalog /Pages 2 0 R >>",
        "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
        "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
        "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
        `<< /Length ${Buffer.byteLength(content, "ascii")} >>\nstream\n${content}\nendstream`
    ];
    let pdf = "%PDF-1.4\n";
    const offsets = [0];
    objects.forEach((object, index) => {
        offsets.push(Buffer.byteLength(pdf, "ascii"));
        pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
    });
    const xrefOffset = Buffer.byteLength(pdf, "ascii");
    pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
    offsets.slice(1).forEach((offset) => {
        pdf += `${String(offset).padStart(10, "0")} 00000 n \n`;
    });
    pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF`;
    return Buffer.from(pdf, "ascii");
};

export const buildCourseEnrollmentReceiptAttachment = ({ enrollment, receiptPdf }) => {
    if (!Buffer.isBuffer(receiptPdf) || receiptPdf.length === 0) {
        throw new Error("The Academy receipt PDF is not available to attach.");
    }
    return {
        filename: (enrollment.receiptFileName || `Investrade-Academy-Receipt-${enrollment.id || enrollment._id?.toString()}.pdf`)
            .replace(/[^a-zA-Z0-9._-]/g, "_"),
        content: receiptPdf,
        contentType: "application/pdf"
    };
};

export const sendCourseEnrollmentReceiptEmail = async ({ email, name, enrollment, receiptPdf }) => {
    const message = buildCourseEnrollmentReceiptEmail({ name, enrollment });
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({ configuredFrom: "", smtpUser: process.env.SMTP_USER }),
            message: {
                to: email,
                ...message,
                attachments: [buildCourseEnrollmentReceiptAttachment({ enrollment, receiptPdf })]
            }
        });
    } finally {
        transporter.close();
    }
};

export const sendCourseEnrollmentAdminNotificationEmail = async ({ email, enrollment, receiptPdf }) => {
    const message = buildCourseEnrollmentAdminNotificationEmail({ enrollment });
    const transporter = getTransporter();
    try {
        await sendMailWithSenderFallback({
            transporter,
            configuredSender: getEmailSender(),
            authenticatedSender: getEmailSender({ configuredFrom: "", smtpUser: process.env.SMTP_USER }),
            message: {
                to: email,
                ...message,
                attachments: [buildCourseEnrollmentReceiptAttachment({ enrollment, receiptPdf })]
            }
        });
    } finally {
        transporter.close();
    }
};
