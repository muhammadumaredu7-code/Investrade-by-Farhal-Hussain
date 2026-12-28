import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { test } from "node:test";
import {
    buildAccountManagementClientMessageEmail,
    buildAccountManagementTrackingEmail,
    buildVerificationEmail,
    buildCourseEnrollmentAdminNotificationEmail,
    buildCourseEnrollmentReceiptAttachment,
    buildCourseEnrollmentReceiptEmail,
    buildCourseEnrollmentReceiptPdf,
    buildProductPurchaseAdminNotificationEmail,
    buildProductPurchaseReceiptAttachment,
    buildProductPurchaseReceiptPdf,
    buildProductPurchaseReceiptEmail,
    buildVipAdminNotificationEmail,
    buildVipReceiptEmail,
    getEmailSender,
    sendMailWithSenderFallback
} from "./emailVerification.js";
import CourseEnrollment from "../model/CourseEnrollment.js";
import { ProductPurchase } from "../model/Product.js";

const require = createRequire(import.meta.url);
const dummyData = require("../../client/src/assets/dummyData.json");

test("account management tracking email provides the code and escapes client-provided HTML", () => {
    const message = buildAccountManagementTrackingEmail({
        name: "<Client & Member>",
        trackingCode: "A1B2C3".repeat(8)
    });

    assert.match(message.subject, /Track your Investrade account management request/);
    assert.match(message.text, /A1B2C3A1B2C3/);
    assert.match(message.text, /never ask you to send your MT5 password by email/);
    assert.match(message.html, /&lt;Client &amp; Member&gt;/);
    assert.match(message.html, /A1B2C3A1B2C3/);
    assert.doesNotMatch(message.html, /<Client & Member>/);
});

test("account management client messages safely escape status and message content", () => {
    const message = buildAccountManagementClientMessageEmail({
        name: "Client",
        status: "<script>alert(1)</script>",
        message: "<img src=x onerror=alert(1)> Please resubmit."
    });

    assert.match(message.text, /Please resubmit/);
    assert.match(message.html, /&lt;script&gt;alert\(1\)&lt;\/script&gt;/);
    assert.match(message.html, /&lt;img src=x onerror=alert\(1\)&gt;/);
    assert.doesNotMatch(message.html, /<script>|<img/);
});

test("password reset email contains reset guidance and the one-time code", async () => {
    const message = await buildVerificationEmail({
        name: "Test Member",
        code: "482619",
        purpose: "password-reset"
    });

    assert.equal(message.subject, "Your Investrade password reset code");
    assert.match(message.text, /reset the password/);
    assert.match(message.text, /482619/);
    assert.match(message.html, /Reset your password/);
    assert.match(message.html, /482619/);
    assert.match(message.html, /this reset/);
    assert.doesNotMatch(message.text, /signed-in session/);
});

test("VIP payment receipt includes the confirmed plan and safely escapes customer data", () => {
    const receipt = buildVipReceiptEmail({
        name: "<VIP & Member>",
        confirmedAt: "2026-11-25T10:30:00.000Z",
        subscription: {
            id: "receipt-123",
            marketName: "Pakistan Stock Exchange",
            plan: "One Month",
            price: "6,000 PKR",
            paymentMethod: "qr"
        }
    });

    assert.equal(receipt.subject, "VIP payment receipt - receipt-123");
    assert.match(receipt.text, /payment has been confirmed/);
    assert.match(receipt.text, /Amount: 6,000 PKR/);
    assert.match(receipt.text, /Date: 25 Nov 2026/);
    assert.match(receipt.text, /Time: 03:30 PM PKT/);
    assert.match(receipt.html, /&lt;VIP &amp; Member&gt;/);
    assert.match(receipt.html, /Pakistan Stock Exchange/);
    assert.match(receipt.html, /QR \/ bank transfer/);
    assert.match(receipt.html, new RegExp(`src="${dummyData.verificationEmail.logoUrl}"`));
    assert.match(receipt.html, /25 Nov 2026 · 03:30 PM PKT/);
    assert.match(receipt.html, /Payment confirmed/);
});

test("paid VIP, product, and course notifications do not claim that payment was not processed", () => {
    const subscription = {
        id: "vip-paid-123",
        customerName: "Paid Customer",
        customerEmail: "customer@example.com",
        marketName: "Pakistan Stock Exchange",
        plan: "One Month",
        price: "6,000 PKR",
        paymentMethod: "bank_transfer",
        paymentStatus: "Paid",
        isDemo: false,
        paymentConfirmedAt: "2026-11-25T10:30:00.000Z"
    };
    const purchase = {
        id: "product-paid-123",
        customerName: "Paid Customer",
        customerEmail: "customer@example.com",
        productTitle: "Signal Bot",
        plan: "One Month",
        pricePKR: "5,000 PKR",
        paymentMethod: "bank_transfer",
        paymentStatus: "Paid",
        isDemo: false,
        status: "APPROVED",
        activatedAt: "2026-11-25T10:30:00.000Z"
    };
    const enrollment = {
        id: "academy-paid-123",
        customerName: "Paid Customer",
        customerEmail: "customer@example.com",
        courseTitle: "Forex & Risk Management",
        pricePKR: "5,000 PKR",
        paymentMethod: "bank_transfer",
        paymentStatus: "Paid",
        isDemo: false,
        status: "ACTIVE",
        receiptGeneratedAt: "2026-11-25T10:30:00.000Z"
    };
    const messages = [
        buildVipReceiptEmail({ name: subscription.customerName, subscription }),
        buildVipAdminNotificationEmail({ subscription }),
        buildProductPurchaseReceiptEmail({ name: purchase.customerName, purchase }),
        buildProductPurchaseAdminNotificationEmail({ purchase }),
        buildCourseEnrollmentReceiptEmail({ name: enrollment.customerName, enrollment }),
        buildCourseEnrollmentAdminNotificationEmail({ enrollment })
    ];

    for (const message of messages) {
        assert.doesNotMatch(`${message.text}\n${message.html}`, /NO PAYMENT PROCESSED|not charged|no real payment was processed|no money was charged|payment was not processed/i);
        assert.match(`${message.text}\n${message.html}`, /Payment (has been )?confirmed|Amount paid/i);
    }

    const productPdf = buildProductPurchaseReceiptPdf(purchase).toString("ascii");
    const coursePdf = buildCourseEnrollmentReceiptPdf(enrollment).toString("ascii");
    assert.doesNotMatch(productPdf, /NO PAYMENT PROCESSED|not charged|no real payment was processed/i);
    assert.doesNotMatch(coursePdf, /NO PAYMENT PROCESSED|not charged|no real payment was processed/i);
});

test("demo activation emails clearly state that no real payment was processed", () => {
    const subscription = {
        id: "vip-456",
        customerName: "<Test Customer>",
        customerEmail: "customer@example.com",
        marketName: "Pakistan Stock Exchange",
        plan: "One Month",
        price: "6,000 PKR",
        paymentMethod: "card",
        paymentStatus: "Demo",
        paymentConfirmedAt: "2026-11-25T10:30:00.000Z"
    };
    const customerReceipt = buildVipReceiptEmail({
        name: subscription.customerName,
        subscription,
        confirmedAt: subscription.paymentConfirmedAt
    });
    const adminNotice = buildVipAdminNotificationEmail({ subscription });

    assert.match(customerReceipt.subject, /VIP subscription activation/);
    assert.match(customerReceipt.text, /No real payment was processed or charged/);
    assert.match(customerReceipt.html, /NO PAYMENT PROCESSED/);
    assert.doesNotMatch(customerReceipt.text, /\bdemo\b/i);
    assert.doesNotMatch(customerReceipt.html, /\bdemo\b/i);
    assert.match(customerReceipt.html, /25 Nov 2026 · 03:30 PM PKT/);
    assert.match(adminNotice.subject, /New VIP subscription activation/);
    assert.match(adminNotice.text, /no real payment was processed/i);
    assert.match(adminNotice.html, /customer@example\.com/);
    assert.match(adminNotice.html, new RegExp(`src="${dummyData.verificationEmail.logoUrl}"`));
    assert.match(adminNotice.html, /NO PAYMENT PROCESSED/);
    assert.doesNotMatch(adminNotice.text, /\bdemo\b/i);
    assert.doesNotMatch(adminNotice.html, /\bdemo\b/i);
});

test("product demo receipt and admin emails use the branded template and disclose demo payment", () => {
    const purchase = {
        id: "product-789",
        customerName: "Test Customer",
        customerEmail: "customer@example.com",
        productTitle: "<Signal & Bot>",
        plan: "One Month",
        pricePKR: "5,000 PKR",
        paymentMethod: "qr",
        paymentStatus: "Demo",
        activatedAt: "2026-11-25T10:30:00.000Z"
    };
    const receipt = buildProductPurchaseReceiptEmail({
        name: purchase.customerName,
        purchase
    });
    const adminNotice = buildProductPurchaseAdminNotificationEmail({ purchase });

    assert.equal(receipt.subject, "Product subscription activation - product-789");
    assert.match(receipt.text, /No real payment was processed or charged/);
    assert.match(receipt.text, /QR \/ bank transfer/);
    assert.match(receipt.html, /&lt;Signal &amp; Bot&gt;/);
    assert.match(receipt.html, /NO PAYMENT PROCESSED/);
    assert.doesNotMatch(receipt.text, /\bdemo\b/i);
    assert.doesNotMatch(receipt.html, /\bdemo\b/i);
    assert.match(receipt.html, new RegExp(`src="${dummyData.verificationEmail.logoUrl}"`));
    assert.match(adminNotice.subject, /New product subscription activation/);
    assert.match(adminNotice.text, /no real payment was processed/i);
    assert.match(adminNotice.html, /customer@example\.com/);
    assert.match(adminNotice.html, /NO PAYMENT PROCESSED/);
    assert.doesNotMatch(adminNotice.text, /\bdemo\b/i);
    assert.doesNotMatch(adminNotice.html, /\bdemo\b/i);
});

test("product demo receipt PDF contains the saved order details and a valid PDF structure", () => {
    const pdf = buildProductPurchaseReceiptPdf({
        id: "product-789",
        customerName: "Test (Customer)",
        customerEmail: "customer@example.com",
        productTitle: "Signal Bot",
        plan: "One Month",
        pricePKR: "5,000 PKR",
        paymentMethod: "qr",
        paymentStatus: "Demo",
        status: "APPROVED",
        activatedAt: "2026-11-25T10:30:00.000Z"
    });
    const contents = pdf.toString("ascii");

    assert.ok(Buffer.isBuffer(pdf));
    assert.match(contents, /^%PDF-1\.4/);
    assert.match(contents, /product-789/);
    assert.ok(contents.includes("Test \\(Customer\\)"));
    assert.match(contents, /5,000 PKR/);
    assert.match(contents, /NO PAYMENT PROCESSED OR CHARGED/);
    assert.doesNotMatch(contents, /\bdemo\b/i);
    assert.match(contents, /startxref\n\d+\n%%EOF$/);
    const xrefOffset = Number(contents.match(/startxref\n(\d+)\n%%EOF$/)[1]);
    assert.equal(contents.slice(xrefOffset, xrefOffset + 5), "xref\n");
});

test("product receipt email attachment reuses the saved PDF with a safe filename", () => {
    const pdf = buildProductPurchaseReceiptPdf({
        id: "product-789",
        activatedAt: "2026-11-25T10:30:00.000Z"
    });
    const attachment = buildProductPurchaseReceiptAttachment({
        purchase: { id: "product-789", receiptFileName: 'receipt";.pdf' },
        receiptPdf: pdf
    });

    assert.equal(attachment.filename, "receipt__.pdf");
    assert.equal(attachment.content, pdf);
    assert.equal(attachment.contentType, "application/pdf");
});

test("Academy enrollment receipt emails and PDF clearly disclose demo status", () => {
    const enrollment = {
        id: "academy-123",
        customerName: "<Test Customer>",
        customerEmail: "customer@example.com",
        courseTitle: "Forex & Risk Management",
        pricePKR: "5,000 PKR",
        paymentMethod: "demo",
        paymentStatus: "Demo",
        status: "ACTIVE",
        receiptGeneratedAt: "2026-11-25T10:30:00.000Z",
        receiptFileName: 'academy";.pdf'
    };
    const receipt = buildCourseEnrollmentReceiptEmail({
        name: enrollment.customerName,
        enrollment
    });
    const adminNotice = buildCourseEnrollmentAdminNotificationEmail({ enrollment });
    const pdf = buildCourseEnrollmentReceiptPdf(enrollment);
    const attachment = buildCourseEnrollmentReceiptAttachment({ enrollment, receiptPdf: pdf });
    const pdfContents = pdf.toString("ascii");

    assert.match(receipt.subject, /Academy enrollment - academy-123/);
    assert.match(receipt.text, /No real payment was processed or charged/);
    assert.match(receipt.html, /&lt;Test Customer&gt;/);
    assert.match(receipt.html, /NO PAYMENT PROCESSED/);
    assert.match(adminNotice.subject, /New Academy enrollment/);
    assert.match(adminNotice.text, /No real payment was processed or charged/);
    assert.match(pdfContents, /^%PDF-1\.4/);
    assert.match(pdfContents, /ACADEMY COURSE ENROLLMENT RECEIPT/);
    assert.match(pdfContents, /NO PAYMENT PROCESSED OR CHARGED/);
    assert.doesNotMatch(receipt.text, /\bdemo\b/i);
    assert.doesNotMatch(receipt.html, /\bdemo\b/i);
    assert.doesNotMatch(adminNotice.text, /\bdemo\b/i);
    assert.doesNotMatch(adminNotice.html, /\bdemo\b/i);
    assert.doesNotMatch(pdfContents, /\bdemo\b/i);
    assert.equal(attachment.filename, "academy__.pdf");
    assert.equal(attachment.content, pdf);
});

test("Academy enrollment JSON exposes receipt availability without returning PDF bytes", () => {
    const enrollment = new CourseEnrollment({
        userId: "test-user",
        customerName: "Test Customer",
        customerEmail: "customer@example.com",
        courseId: "507f1f77bcf86cd799439011",
        courseTitle: "Forex Basics",
        pricePKR: "5,000 PKR",
        paymentMethod: "demo",
        paymentStatus: "Demo",
        receiptPdf: Buffer.from("%PDF-1.4 receipt"),
        receiptAvailable: true
    });
    const payload = enrollment.toJSON();

    assert.equal(payload.receiptAvailable, true);
    assert.equal(Object.hasOwn(payload, "receiptPdf"), false);
});

test("product purchase JSON exposes receipt availability without returning PDF bytes", () => {
    const purchase = new ProductPurchase({
        userId: "test-user",
        customerName: "Test Customer",
        customerEmail: "customer@example.com",
        productId: "507f1f77bcf86cd799439011",
        productTitle: "Signal Bot",
        plan: "One Month",
        pricePKR: "5,000 PKR",
        paymentMethod: "card",
        receiptPdf: Buffer.from("%PDF-1.4 receipt")
    });
    const payload = purchase.toJSON();

    assert.equal(payload.receiptAvailable, true);
    assert.equal(Object.hasOwn(payload, "receiptPdf"), false);
});

test("verification email uses a hosted logo without an attachment", async () => {
    const message = await buildVerificationEmail({
        name: "<Test & Member>",
        code: "482619"
    });

    assert.equal(message.subject, dummyData.verificationEmail.subject);
    assert.match(message.html, /&lt;Test &amp; Member&gt;/);
    assert.match(message.html, /482619/);
    assert.match(message.html, new RegExp(`src="${dummyData.verificationEmail.logoUrl}"`));
    assert.match(message.html, /draggable="false"/);
    assert.doesNotMatch(message.html, /<a\b[^>]*>\s*<img\b/);
    assert.doesNotMatch(message.html, /cid:|data:image/);
    assert.equal(message.attachments, undefined);
    assert.match(message.text, /482619/);
    assert.doesNotMatch(message.html, /\{\{\w+\}\}/);
});

test("account deletion email warns about permanent deletion and uses the logo", async () => {
    const template = dummyData.accountDeletionEmail;
    const message = await buildVerificationEmail({
        name: "Test Member",
        code: "593027",
        purpose: "account-deletion"
    });

    assert.equal(message.subject, template.subject);
    assert.match(message.html, /Confirm account deletion/);
    assert.match(message.html, /permanently delete your Investrade account/);
    assert.match(message.html, /593027/);
    assert.match(message.html, new RegExp(`src="${template.logoUrl}"`));
    assert.match(message.html, /draggable="false"/);
    assert.doesNotMatch(message.html, /<a\b[^>]*>\s*<img\b/);
    assert.doesNotMatch(message.html, /cid:|data:image/);
    assert.equal(message.attachments, undefined);
    assert.match(message.text, /do not share this code/i);
    assert.doesNotMatch(message.html, /\{\{\w+\}\}/);
});

test("password-change email sends a single-use security code", async () => {
    const template = dummyData.passwordChangeEmail;
    const message = await buildVerificationEmail({
        name: "Test Member",
        code: "593027",
        purpose: "password-change"
    });

    assert.equal(message.subject, template.subject);
    assert.match(message.html, /Verify your password change/);
    assert.match(message.html, /signed-in session/);
    assert.match(message.html, /593027/);
    assert.match(message.html, new RegExp(`src="${template.logoUrl}"`));
    assert.match(message.text, /never share it/i);
    assert.doesNotMatch(message.html, /\{\{\w+\}\}/);
});

test("verification sender displays Investrade for the configured mailbox", () => {
    assert.deepEqual(
        getEmailSender({ configuredFrom: "Support Team <support@investrade.pk>" }),
        { name: "Investrade", address: "support@investrade.pk" }
    );
    assert.deepEqual(
        getEmailSender({ configuredFrom: "", smtpUser: "mailer@investrade.pk" }),
        { name: "Investrade", address: "mailer@investrade.pk" }
    );
});

test("email delivery retries with the authenticated mailbox if SMTP rejects the configured sender", async () => {
    const sentMessages = [];
    const transporter = {
        sendMail: async (message) => {
            sentMessages.push(message);
            if (sentMessages.length === 1) {
                const error = new Error("Sender rejected");
                error.command = "MAIL FROM";
                error.responseCode = 550;
                throw error;
            }
        }
    };
    const configuredSender = { name: "Investrade", address: "no-reply@example.com" };
    const authenticatedSender = { name: "Investrade", address: "mailer@example.com" };

    await sendMailWithSenderFallback({
        transporter,
        message: { to: "member@example.com", subject: "Verification" },
        configuredSender,
        authenticatedSender
    });

    assert.equal(sentMessages.length, 2);
    assert.equal(sentMessages[0].from, configuredSender);
    assert.equal(sentMessages[1].from, authenticatedSender);
});

test("email delivery does not retry when SMTP rejects the recipient", async () => {
    let attempts = 0;
    const transporter = {
        sendMail: async () => {
            attempts += 1;
            const error = new Error("Recipient rejected");
            error.command = "RCPT TO";
            error.responseCode = 550;
            throw error;
        }
    };

    await assert.rejects(
        sendMailWithSenderFallback({
            transporter,
            message: { to: "member@example.com", subject: "Verification" },
            configuredSender: { name: "Investrade", address: "no-reply@example.com" },
            authenticatedSender: { name: "Investrade", address: "mailer@example.com" }
        }),
        /Recipient rejected/
    );
    assert.equal(attempts, 1);
});
