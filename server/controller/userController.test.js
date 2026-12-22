import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import nodemailer from "nodemailer";
import { afterEach, test } from "node:test";
import cloudinary from "../config/cloudinary.js";
import Blog from "../model/systemAnalytics/blogsModal.js";
import CommunityPost from "../model/systemAnalytics/communityPostModal.js";
import ContactMessage from "../model/systemAnalytics/contactMessageModal.js";
import Course from "../model/Course.js";
import CourseEnrollment from "../model/CourseEnrollment.js";
import EmailVerification from "../model/EmailVerification.js";
import { ProductPurchase, VipSubscription } from "../model/Product.js";
import Review from "../model/Review.js";
import User from "../model/User.js";
import {
    deleteCurrentUser,
    deleteCurrentUserImage,
    changeCurrentUserPassword,
    getCurrentUser,
    getForexReferralDetails,
    listPublicTeamMembers,
    requestCurrentUserPasswordCode,
    requestAccountDeletionCode,
    updateCurrentUser,
    updateUserById,
    uploadCurrentUserImage,
    verifyCurrentUserPasswordCode
} from "./userController.js";

const originalMethods = new Map();
const smtpKeys = ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"];
const originalSmtpValues = Object.fromEntries(smtpKeys.map((key) => [key, process.env[key]]));

const replaceMethod = (target, method, implementation) => {
    const key = `${target.modelName || "cloudinary"}.${method}`;
    if (!originalMethods.has(key)) {
        originalMethods.set(key, {
            target,
            method,
            descriptor: Object.getOwnPropertyDescriptor(target, method)
        });
    }
    target[method] = implementation;
};

const mockProfileSyncUpdates = () => {
    [
        Blog,
        CommunityPost,
        ContactMessage,
        Course,
        CourseEnrollment,
        ProductPurchase,
        Review,
        VipSubscription
    ].forEach((model) => replaceMethod(model, "updateMany", async () => ({ acknowledged: true })));
};

const restoreMethods = () => {
    for (const { target, method, descriptor } of originalMethods.values()) {
        if (descriptor) Object.defineProperty(target, method, descriptor);
        else delete target[method];
    }
    originalMethods.clear();
};

const createResponse = () => ({
    statusCode: 200,
    body: null,
    clearedCookies: [],
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    },
    clearCookie(name, options) {
        this.clearedCookies.push({ name, options });
        return this;
    }
});

afterEach(() => {
    restoreMethods();
    for (const key of smtpKeys) {
        if (originalSmtpValues[key] === undefined) delete process.env[key];
        else process.env[key] = originalSmtpValues[key];
    }
});

test("anonymous session restore returns an empty user without an auth error", async () => {
    const response = createResponse();
    await getCurrentUser({ user: null }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, { success: true, user: null });
});

test("public team directory only returns active team profiles and safe fields", async () => {
    let query;
    let selectedFields;
    replaceMethod(User, "find", (filters) => {
        query = filters;
        return {
            select(fields) {
                selectedFields = fields;
                return this;
            },
            sort() {
                return this;
            },
            lean: async () => [{
                _id: "team-1",
                name: "Team Member",
                image: "https://images.example.com/team.jpg",
                responsibility: "Account Opening Manager",
                email: "private@example.com"
            }]
        };
    });

    const response = createResponse();
    await listPublicTeamMembers({}, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(query, {
        role: "team_member",
        status: "active",
        name: { $type: "string", $ne: "" },
        responsibility: { $type: "string", $ne: "" }
    });
    assert.equal(selectedFields, "_id name image responsibility");
    assert.deepEqual(response.body, {
        success: true,
        members: [{
            id: "team-1",
            name: "Team Member",
            image: "https://images.example.com/team.jpg",
            responsibility: "Account Opening Manager"
        }]
    });
});

test("profile update persists E.164 phone, country, username, PSX account number, and MT5 ID", async () => {
    mockProfileSyncUpdates();
    let update;
    const user = {
        _id: "profile-user",
        name: "Test User",
        email: "test@example.com",
        contact: "+923001234567",
        country: "Pakistan",
        username: "test_trader",
        psxAccountNumber: "PSX-123",
        mt5Id: "MT5-456",
        status: "active"
    };
    replaceMethod(User, "findByIdAndUpdate", async (userId, fields, options) => {
        update = { userId, fields, options };
        return user;
    });

    const response = createResponse();
    await updateCurrentUser({
        user: { _id: "profile-user" },
        body: {
            contact: " +923001234567 ",
            country: " Pakistan ",
            username: " test_trader ",
            psxAccountNumber: " PSX-123 ",
            mt5Id: " MT5-456 "
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(update.userId, "profile-user");
    assert.deepEqual(update.fields, {
        contact: "+923001234567",
        country: "Pakistan",
        username: "test_trader",
        psxAccountNumber: "PSX-123",
        mt5Id: "MT5-456"
    });
    assert.equal(response.body.user.contact, "+923001234567");
    assert.equal(response.body.user.country, "Pakistan");
    assert.equal(response.body.user.username, "test_trader");
    assert.equal(response.body.user.psxAccountNumber, "PSX-123");
    assert.equal(response.body.user.mt5Id, "MT5-456");
});

test("team member can save referral remarks through their profile", async () => {
    mockProfileSyncUpdates();
    let update;
    const user = {
        _id: "team-member",
        role: "team_member",
        name: "Team Member",
        email: "team@example.com",
        referralRemarks: "Dealer 548 C/O Umar"
    };
    replaceMethod(User, "findByIdAndUpdate", async (userId, fields, options) => {
        update = { userId, fields, options };
        return user;
    });

    const response = createResponse();
    await updateCurrentUser({
        user: { _id: user._id, role: user.role },
        body: { referralRemarks: " Dealer 548 C/O Umar " }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(update.fields, { referralRemarks: "Dealer 548 C/O Umar" });
    assert.equal(response.body.user.referralRemarks, "Dealer 548 C/O Umar");
});

test("team member can save a validated Exness partner link and code", async () => {
    mockProfileSyncUpdates();
    let updatedFields;
    const user = {
        _id: "team-member",
        role: "team_member",
        name: "Team Member",
        email: "team@example.com",
        referralRemarks: "Dealer 548",
        exnessPartnerLink: "https://one.exnessonelink.com/a/member",
        exnessPartnerCode: "MEMBER-123"
    };
    replaceMethod(User, "findByIdAndUpdate", async (_userId, fields) => {
        updatedFields = fields;
        return user;
    });

    const response = createResponse();
    await updateCurrentUser({
        user: { _id: user._id, role: user.role },
        body: {
            exnessPartnerLink: " https://one.exnessonelink.com/a/member ",
            exnessPartnerCode: " MEMBER-123 "
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(updatedFields, {
        exnessPartnerLink: "https://one.exnessonelink.com/a/member",
        exnessPartnerCode: "MEMBER-123"
    });
    assert.equal(response.body.user.exnessPartnerLink, user.exnessPartnerLink);
    assert.equal(response.body.user.exnessPartnerCode, user.exnessPartnerCode);
});

test("team member profile rejects non-Exness partner URLs", async () => {
    let databaseWasUpdated = false;
    replaceMethod(User, "findByIdAndUpdate", async () => {
        databaseWasUpdated = true;
    });

    const response = createResponse();
    await updateCurrentUser({
        user: { _id: "team-member", role: "team_member" },
        body: { exnessPartnerLink: "https://example.com/affiliate" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(databaseWasUpdated, false);
});

test("team member profile accepts Exness OneLink and toExness partner domains", async () => {
    mockProfileSyncUpdates();
    let savedLink;
    const user = {
        _id: "team-member",
        role: "team_member",
        name: "Team Member",
        email: "team@example.com",
        exnessPartnerLink: "https://one.toexness.com/a/partner"
    };
    replaceMethod(User, "findByIdAndUpdate", async (_userId, fields) => {
        savedLink = fields.exnessPartnerLink;
        return user;
    });

    const response = createResponse();
    await updateCurrentUser({
        user: { _id: user._id, role: user.role },
        body: { exnessPartnerLink: "https://one.toexness.com/a/partner" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(savedLink, "https://one.toexness.com/a/partner");
});

test("Forex referral details only return the matching Team Member's partner information", async () => {
    replaceMethod(User, "findById", () => ({
        select() {
            return Promise.resolve({
                role: "team_member",
                referralRemarks: "Dealer 548",
                exnessPartnerLink: "https://one.exnessonelink.com/a/member",
                exnessPartnerCode: "MEMBER-123"
            });
        }
    }));

    const response = createResponse();
    await getForexReferralDetails({
        params: { userId: "team-member" },
        query: { referral: "Dealer 548" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.referral, {
        isTeamMember: true,
        exnessPartnerLink: "https://one.exnessonelink.com/a/member",
        exnessPartnerCode: "MEMBER-123"
    });
});

test("client cannot set referral remarks through their profile", async () => {
    let databaseWasUpdated = false;
    replaceMethod(User, "findByIdAndUpdate", async () => {
        databaseWasUpdated = true;
    });

    const response = createResponse();
    await updateCurrentUser({
        user: { _id: "client-user", role: "client" },
        body: { referralRemarks: "Forged attribution" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(databaseWasUpdated, false);
});

test("profile update rejects non-international phone numbers before database writes", async () => {
    let databaseWasUpdated = false;
    replaceMethod(User, "findByIdAndUpdate", async () => {
        databaseWasUpdated = true;
    });

    const response = createResponse();
    await updateCurrentUser({
        user: { _id: "profile-user" },
        body: { contact: "0300 1234567", country: "Pakistan" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(databaseWasUpdated, false);
});

test("admin can assign a team member responsibility and it is returned in the user profile", async () => {
    mockProfileSyncUpdates();
    let update;
    const user = {
        _id: "team-member",
        name: "Team Member",
        email: "team@example.com",
        role: "team_member",
        responsibility: "  Manage client onboarding  ",
        status: "active"
    };
    replaceMethod(User, "findByIdAndUpdate", async (userId, fields, options) => {
        update = { userId, fields, options };
        user.responsibility = fields.responsibility;
        return user;
    });

    const response = createResponse();
    await updateUserById({
        params: { userId: user._id },
        body: { role: "team_member", responsibility: user.responsibility }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(update.userId, user._id);
    assert.equal(update.fields.responsibility, "Manage client onboarding");
    assert.equal(response.body.user.role, "team_member");
    assert.equal(response.body.user.responsibility, "Manage client onboarding");
});

test("admin cannot assign team member role without a responsibility", async () => {
    let databaseWasUpdated = false;
    replaceMethod(User, "findByIdAndUpdate", async () => {
        databaseWasUpdated = true;
    });

    const response = createResponse();
    await updateUserById({
        params: { userId: "team-member" },
        body: { role: "team_member", responsibility: "   " }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(databaseWasUpdated, false);
});

test("password-change code is emailed and stored as a hash", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1025";
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "mailer@example.com";
    process.env.SMTP_PASS = "test-password";
    process.env.SMTP_FROM = "Investrade <mailer@example.com>";
    let sentMessage;
    const user = {
        _id: "profile-user",
        email: "member@example.com",
        name: "Test Member",
        passwordHash: "existing-password-hash",
        save: async () => {}
    };
    replaceMethod(nodemailer, "createTransport", () => ({
        close: () => {},
        sendMail: async (message) => {
            sentMessage = message;
        }
    }));
    replaceMethod(User, "findById", () => ({
        select: async () => user
    }));

    const response = createResponse();
    await requestCurrentUserPasswordCode({ user: { _id: user._id } }, response);

    assert.equal(response.statusCode, 202);
    assert.equal(sentMessage.to, user.email);
    assert.equal(sentMessage.subject, "Your Investrade password verification code");
    const code = sentMessage.text.match(/\b\d{6}\b/)?.[0];
    assert.ok(code);
    assert.equal(await bcrypt.compare(code, user.passwordChangeCodeHash), true);
    assert.equal(user.passwordChangeCodeAttempts, 0);
    assert.ok(user.passwordChangeCodeExpiresAt > new Date());
});

test("password-change code resend is rate limited", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1025";
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "mailer@example.com";
    process.env.SMTP_PASS = "test-password";
    process.env.SMTP_FROM = "Investrade <mailer@example.com>";
    let emailWasSent = false;
    let userWasSaved = false;
    replaceMethod(nodemailer, "createTransport", () => ({
        close: () => {},
        sendMail: async () => {
            emailWasSent = true;
        }
    }));
    replaceMethod(User, "findById", () => ({
        select: async () => ({
            _id: "profile-user",
            email: "member@example.com",
            passwordHash: "existing-password-hash",
            passwordChangeCodeLastSentAt: new Date(Date.now() - 10_000),
            save: async () => {
                userWasSaved = true;
            }
        })
    }));

    const response = createResponse();
    await requestCurrentUserPasswordCode({ user: { _id: "profile-user" } }, response);

    assert.equal(response.statusCode, 429);
    assert.ok(response.body.retryAfterSeconds > 0);
    assert.equal(emailWasSent, false);
    assert.equal(userWasSaved, false);
});

test("email code verification issues a one-time token before password update", async () => {
    const user = {
        _id: "profile-user",
        passwordHash: await bcrypt.hash("correct-password", 4),
        passwordChangeCodeHash: await bcrypt.hash("654321", 4),
        passwordChangeCodeAttempts: 0,
        passwordChangeCodeExpiresAt: new Date(Date.now() + 60_000),
        save: async () => {}
    };
    replaceMethod(User, "findById", () => ({
        select: async () => user
    }));

    const wrongCodeResponse = createResponse();
    await verifyCurrentUserPasswordCode({
        user: { _id: user._id },
        body: { code: "000000" }
    }, wrongCodeResponse);

    assert.equal(wrongCodeResponse.statusCode, 401);
    assert.equal(user.passwordChangeCodeAttempts, 1);
    assert.equal(await bcrypt.compare("correct-password", user.passwordHash), true);

    const verifiedResponse = createResponse();
    await verifyCurrentUserPasswordCode({
        user: { _id: user._id },
        body: { code: "654321" }
    }, verifiedResponse);

    assert.equal(verifiedResponse.statusCode, 200);
    assert.match(verifiedResponse.body.verificationToken, /^[a-f0-9]{64}$/);
    assert.equal(user.passwordChangeCodeHash, undefined);
    assert.ok(user.passwordChangeVerifiedExpiresAt > new Date());
    assert.equal(await bcrypt.compare("correct-password", user.passwordHash), true);

    const invalidTokenResponse = createResponse();
    await changeCurrentUserPassword({
        user: { _id: user._id },
        body: { verificationToken: "a".repeat(64), newPassword: "new-password-123" }
    }, invalidTokenResponse);

    assert.equal(invalidTokenResponse.statusCode, 401);

    const response = createResponse();
    await changeCurrentUserPassword({
        user: { _id: user._id },
        body: {
            verificationToken: verifiedResponse.body.verificationToken,
            newPassword: "new-password-123"
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(await bcrypt.compare("new-password-123", user.passwordHash), true);
    assert.equal(user.passwordChangeCodeHash, undefined);
    assert.equal(user.passwordChangeCodeExpiresAt, undefined);
    assert.equal(user.passwordChangeVerifiedTokenHash, undefined);
});

test("password-change codes expire and lock after repeated incorrect attempts", async () => {
    const passwordHash = await bcrypt.hash("correct-password", 4);
    let user = {
        _id: "profile-user",
        passwordHash,
        passwordChangeCodeHash: await bcrypt.hash("123456", 4),
        passwordChangeCodeAttempts: 0,
        passwordChangeCodeExpiresAt: new Date(Date.now() - 1),
        save: async () => {}
    };
    replaceMethod(User, "findById", () => ({
        select: async () => user
    }));

    const expiredResponse = createResponse();
    await verifyCurrentUserPasswordCode({
        user: { _id: user._id },
        body: { code: "123456" }
    }, expiredResponse);

    assert.equal(expiredResponse.statusCode, 410);
    assert.equal(user.passwordChangeCodeHash, undefined);

    user = {
        _id: "profile-user",
        passwordHash,
        passwordChangeCodeHash: await bcrypt.hash("123456", 4),
        passwordChangeCodeAttempts: 4,
        passwordChangeCodeExpiresAt: new Date(Date.now() + 60_000),
        save: async () => {}
    };
    const lockedResponse = createResponse();
    await verifyCurrentUserPasswordCode({
        user: { _id: user._id },
        body: { code: "000000" }
    }, lockedResponse);

    assert.equal(lockedResponse.statusCode, 429);
    assert.equal(user.passwordChangeCodeHash, undefined);
});

test("password change rejects weak passwords and passwordless accounts", async () => {
    let databaseWasAccessed = false;
    replaceMethod(User, "findById", () => {
        databaseWasAccessed = true;
        return { select: async () => ({ _id: "profile-user" }) };
    });

    const weakPasswordResponse = createResponse();
    await changeCurrentUserPassword({
        user: { _id: "profile-user" },
        body: { verificationToken: "a".repeat(64), newPassword: "short" }
    }, weakPasswordResponse);

    assert.equal(weakPasswordResponse.statusCode, 400);
    assert.equal(databaseWasAccessed, false);

    const passwordlessResponse = createResponse();
    await changeCurrentUserPassword({
        user: { _id: "profile-user" },
        body: { verificationToken: "a".repeat(64), newPassword: "new-password-123" }
    }, passwordlessResponse);

    assert.equal(passwordlessResponse.statusCode, 400);
    assert.match(passwordlessResponse.body.message, /does not use a password sign-in/);
});

test("profile image upload stores its Cloudinary URL and removes the replaced asset", async () => {
    mockProfileSyncUpdates();
    const user = {
        _id: "profile-user",
        name: "Test User",
        email: "test@example.com",
        image: "https://res.cloudinary.com/demo/old.jpg",
        imagePublicId: "investrade/profile-images/old",
        status: "active",
        save: async () => {}
    };
    const deletedIds = [];
    let uploadOptions;
    replaceMethod(User, "findById", () => ({
        select: async () => user
    }));
    replaceMethod(cloudinary.uploader, "upload_stream", (options, callback) => {
        uploadOptions = options;
        return {
            end: () => callback(null, {
                secure_url: "https://res.cloudinary.com/demo/new.jpg",
                public_id: "investrade/profile-images/new"
            })
        };
    });
    replaceMethod(cloudinary.uploader, "destroy", async (publicId) => {
        deletedIds.push(publicId);
        return { result: "ok" };
    });

    const response = createResponse();
    await uploadCurrentUserImage({
        user: { _id: "profile-user" },
        file: {
            mimetype: "image/png",
            buffer: Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.user.image, "https://res.cloudinary.com/demo/new.jpg");
    assert.deepEqual(uploadOptions.transformation, [{
        width: 1200,
        height: 1200,
        crop: "limit",
        quality: "auto:best",
        fetch_format: "auto"
    }]);
    assert.equal(user.imagePublicId, "investrade/profile-images/new");
    assert.deepEqual(deletedIds, ["investrade/profile-images/old"]);
});

test("profile image deletion clears the database URL and Cloudinary asset", async () => {
    mockProfileSyncUpdates();
    const user = {
        _id: "profile-user",
        name: "Test User",
        email: "test@example.com",
        image: "https://res.cloudinary.com/demo/avatar.jpg",
        imagePublicId: "investrade/profile-images/avatar",
        status: "active",
        save: async () => {}
    };
    let deletedPublicId;
    replaceMethod(User, "findById", () => ({
        select: async () => user
    }));
    replaceMethod(cloudinary.uploader, "destroy", async (publicId) => {
        deletedPublicId = publicId;
        return { result: "ok" };
    });

    const response = createResponse();
    await deleteCurrentUserImage({ user: { _id: "profile-user" } }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(user.image, "");
    assert.equal(user.imagePublicId, "");
    assert.equal(response.body.user.image, "");
    assert.equal(deletedPublicId, "investrade/profile-images/avatar");
});

test("account deletion requires a valid code and deletes the user after confirmation", async () => {
    const user = {
        _id: "profile-user",
        email: "test@example.com",
        imagePublicId: "investrade/profile-images/avatar"
    };
    const pendingVerification = {
        _id: "delete-code-id",
        codeHash: await bcrypt.hash("654321", 4),
        attempts: 0,
        expiresAt: new Date(Date.now() + 60_000),
        save: async () => {}
    };
    let userDeleted = false;
    let verificationDeleted = false;
    let cloudinaryDeleted = false;
    replaceMethod(User, "findById", () => ({
        select: async () => user
    }));
    replaceMethod(User, "findByIdAndDelete", async () => {
        userDeleted = true;
        return user;
    });
    replaceMethod(EmailVerification, "findOne", () => ({
        select: async () => pendingVerification
    }));
    replaceMethod(EmailVerification, "deleteOne", async () => {
        verificationDeleted = true;
        return { deletedCount: 1 };
    });
    replaceMethod(cloudinary.uploader, "destroy", async () => {
        cloudinaryDeleted = true;
        return { result: "ok" };
    });

    const rejectedResponse = createResponse();
    await deleteCurrentUser({
        user: { _id: user._id },
        body: { code: "000000" }
    }, rejectedResponse);

    assert.equal(rejectedResponse.statusCode, 401);
    assert.equal(userDeleted, false);

    const response = createResponse();
    await deleteCurrentUser({
        user: { _id: user._id },
        body: { code: "654321" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.success, true);
    assert.equal(userDeleted, true);
    assert.equal(verificationDeleted, true);
    assert.equal(cloudinaryDeleted, true);
    assert.equal(response.clearedCookies[0].name, "investrade_session");
});

test("account deletion refuses a missing confirmation code", async () => {
    let databaseWasAccessed = false;
    replaceMethod(User, "findById", async () => {
        databaseWasAccessed = true;
        return null;
    });
    const response = createResponse();

    await deleteCurrentUser({ user: { _id: "profile-user" }, body: {} }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(databaseWasAccessed, false);
});

test("account deletion code request fails closed when email delivery is unconfigured", async () => {
    for (const key of smtpKeys) delete process.env[key];
    let databaseWasAccessed = false;
    replaceMethod(User, "findById", async () => {
        databaseWasAccessed = true;
        return null;
    });
    const response = createResponse();

    await requestAccountDeletionCode({ user: { _id: "profile-user" } }, response);

    assert.equal(response.statusCode, 503);
    assert.equal(response.body.success, false);
    assert.equal(databaseWasAccessed, false);
});