import assert from "node:assert/strict";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import nodemailer from "nodemailer";
import { afterEach, test } from "node:test";
import EmailVerification from "../model/EmailVerification.js";
import User from "../model/User.js";
import {
    signInWithEmail,
    signUpWithEmail,
    verifyEmailCode,
    requestPasswordReset,
    verifyPasswordResetCode,
    completePasswordReset
} from "./authController.js";

const originalJwtSecret = process.env.JWT_SECRET;
const originalNodeEnv = process.env.NODE_ENV;
const originalCookieSameSite = process.env.COOKIE_SAME_SITE;
const smtpKeys = ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASS", "SMTP_FROM"];
const originalSmtpValues = Object.fromEntries(smtpKeys.map((key) => [key, process.env[key]]));
const originalMethods = new Map();

const replaceMethod = (model, method, implementation) => {
    const key = `${model.modelName}.${method}`;
    if (!originalMethods.has(key)) {
        originalMethods.set(key, {
            model,
            method,
            descriptor: Object.getOwnPropertyDescriptor(model, method)
        });
    }
    model[method] = implementation;
};

const restoreUserMethods = () => {
    for (const { model, method, descriptor } of originalMethods.values()) {
        if (descriptor) Object.defineProperty(model, method, descriptor);
        else delete model[method];
    }
    originalMethods.clear();
};

const createResponse = () => ({
    statusCode: 200,
    body: null,
    cookieOptions: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    set(name, value) {
        this.headers = { ...this.headers, [name]: value };
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    },
    cookie(_name, _token, options) {
        this.cookieOptions = options;
        return this;
    }
});

afterEach(() => {
    restoreUserMethods();
    if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
    else process.env.JWT_SECRET = originalJwtSecret;
    if (originalNodeEnv === undefined) delete process.env.NODE_ENV;
    else process.env.NODE_ENV = originalNodeEnv;
    if (originalCookieSameSite === undefined) delete process.env.COOKIE_SAME_SITE;
    else process.env.COOKIE_SAME_SITE = originalCookieSameSite;
    for (const key of smtpKeys) {
        if (originalSmtpValues[key] === undefined) delete process.env[key];
        else process.env[key] = originalSmtpValues[key];
    }
});

test("email signup does not create a user when email delivery is unconfigured", async () => {
    process.env.JWT_SECRET = "test-jwt-secret-that-is-long-enough-for-auth";
    for (const key of smtpKeys) delete process.env[key];
    let userWasCreated = false;
    let pendingSignupWasCreated = false;
    replaceMethod(User, "create", async () => {
        userWasCreated = true;
    });
    replaceMethod(EmailVerification, "create", async () => {
        pendingSignupWasCreated = true;
    });

    const response = createResponse();
    await signUpWithEmail({
        body: { name: "  Test Member ", email: " MEMBER@EXAMPLE.COM ", password: "securepass123" }
    }, response);

    assert.equal(response.statusCode, 503);
    assert.equal(userWasCreated, false);
    assert.equal(pendingSignupWasCreated, false);
});

test("email signup rejects weak passwords before accessing the database", async () => {
    let databaseWasAccessed = false;
    replaceMethod(User, "exists", async () => {
        databaseWasAccessed = true;
        return null;
    });

    const response = createResponse();
    await signUpWithEmail({
        body: { name: "Test Member", email: "member@example.com", password: "short" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(databaseWasAccessed, false);
});

test("email verification creates the user only after the correct code", async () => {
    process.env.JWT_SECRET = "test-jwt-secret-that-is-long-enough-for-auth";
    const passwordHash = await bcrypt.hash("securepass123", 4);
    const codeHash = await bcrypt.hash("314159", 4);
    const pendingSignup = {
        _id: "pending-signup-id",
        name: "Test Member",
        email: "member@example.com",
        passwordHash,
        codeHash,
        attempts: 0,
        expiresAt: new Date(Date.now() + 60_000),
        save: async () => {}
    };
    let createdUser;
    let pendingSignupDeleted = false;
    replaceMethod(EmailVerification, "findOne", () => ({
        select: async () => pendingSignup
    }));
    replaceMethod(EmailVerification, "deleteOne", async () => {
        pendingSignupDeleted = true;
        return { deletedCount: 1 };
    });
    replaceMethod(User, "exists", async () => null);
    replaceMethod(User, "create", async (fields) => {
        createdUser = { ...fields, createdAt: new Date(), updatedAt: new Date() };
        return createdUser;
    });

    const response = createResponse();
    await verifyEmailCode({
        body: { email: " MEMBER@EXAMPLE.COM ", code: "314159" }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdUser.email, "member@example.com");
    assert.equal(createdUser.passwordHash, passwordHash);
    assert.equal(await bcrypt.compare("securepass123", createdUser.passwordHash), true);
    assert.equal(pendingSignupDeleted, true);
    assert.equal(response.body.user._id, createdUser._id);
    assert.equal(response.cookieOptions.httpOnly, true);
});

test("incorrect email verification code never creates a user", async () => {
    process.env.JWT_SECRET = "test-jwt-secret-that-is-long-enough-for-auth";
    const pendingSignup = {
        _id: "pending-signup-id",
        email: "member@example.com",
        codeHash: await bcrypt.hash("314159", 4),
        attempts: 0,
        expiresAt: new Date(Date.now() + 60_000),
        save: async () => {}
    };
    let userWasCreated = false;
    replaceMethod(EmailVerification, "findOne", () => ({
        select: async () => pendingSignup
    }));
    replaceMethod(User, "create", async () => {
        userWasCreated = true;
    });

    const response = createResponse();
    await verifyEmailCode({
        body: { email: "member@example.com", code: "000000" }
    }, response);

    assert.equal(response.statusCode, 401);
    assert.equal(userWasCreated, false);
    assert.equal(pendingSignup.attempts, 1);
});

test("email signin creates a session only for the correct password", async () => {
    process.env.JWT_SECRET = "test-jwt-secret-that-is-long-enough-for-auth";
    const passwordHash = await bcrypt.hash("correct-password", 4);
    replaceMethod(User, "findOne", () => ({
        select: async () => ({
            _id: "test-user-id",
            name: "Test Member",
            email: "member@example.com",
            username: "test-member",
            psxAccountNumber: "PSX-123",
            mt5Id: "MT5-456",
            passwordHash,
            status: "active"
        })
    }));

    const successResponse = createResponse();
    await signInWithEmail({
        body: { email: "member@example.com", password: "correct-password" }
    }, successResponse);

    assert.equal(successResponse.statusCode, 200);
    assert.equal(successResponse.body.user._id, "test-user-id");
    assert.equal(successResponse.body.user.username, "test-member");
    assert.equal(successResponse.body.user.psxAccountNumber, "PSX-123");
    assert.equal(successResponse.body.user.mt5Id, "MT5-456");
    assert.equal(
        jwt.verify(successResponse.body.token, process.env.JWT_SECRET, {
            issuer: "investrade-api",
            audience: "investrade-client"
        }).sub,
        "test-user-id"
    );
    assert.equal(successResponse.cookieOptions.httpOnly, true);
    assert.equal(successResponse.headers["Cache-Control"], "no-store");
    assert.equal("passwordHash" in successResponse.body.user, false);

    const response = createResponse();
    await signInWithEmail({
        body: { email: "member@example.com", password: "wrong-password" }
    }, response);

    assert.equal(response.statusCode, 401);
    assert.equal(response.body.message, "Invalid email or password.");
});

test("password reset requests do not disclose whether an account exists", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1025";
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "mailer@example.com";
    process.env.SMTP_PASS = "test-password";
    replaceMethod(User, "findOne", () => ({
        select: async () => null
    }));

    const response = createResponse();
    await requestPasswordReset({ body: { email: "UNKNOWN@example.com" } }, response);

    assert.equal(response.statusCode, 202);
    assert.equal(response.body.success, true);
    assert.match(response.body.message, /Check your inbox and spam folder/);
    assert.equal("email" in response.body, false);
});

test("password reset sends a one-time email code and stores only its hash", async () => {
    process.env.SMTP_HOST = "127.0.0.1";
    process.env.SMTP_PORT = "1025";
    process.env.SMTP_SECURE = "false";
    process.env.SMTP_USER = "mailer@example.com";
    process.env.SMTP_PASS = "test-password";
    process.env.SMTP_FROM = "Investrade <mailer@example.com>";
    let sentMessage;
    const user = {
        _id: "password-reset-user",
        email: "member@example.com",
        name: "Test Member",
        passwordHash: await bcrypt.hash("current-password", 4),
        save: async () => {}
    };
    replaceMethod(nodemailer, "createTransport", () => ({
        close: () => {},
        sendMail: async (message) => {
            sentMessage = message;
        }
    }));
    replaceMethod(User, "findOne", () => ({
        select: async () => user
    }));

    const response = createResponse();
    await requestPasswordReset({ body: { email: " MEMBER@EXAMPLE.COM " } }, response);

    assert.equal(response.statusCode, 202);
    assert.equal(response.body.email, undefined);
    assert.equal(sentMessage.to, user.email);
    assert.equal(sentMessage.subject, "Your Investrade password reset code");
    const code = sentMessage.text.match(/\b\d{6}\b/)?.[0];
    assert.ok(code);
    assert.equal(await bcrypt.compare(code, user.passwordChangeCodeHash), true);
    assert.equal(user.passwordChangeCodeAttempts, 0);
    assert.ok(user.passwordChangeCodeExpiresAt > new Date());
});

test("password reset verifies a one-time code and changes the password only with its token", async () => {
    const user = {
        _id: "password-reset-user",
        passwordHash: await bcrypt.hash("current-password", 4),
        passwordChangeCodeHash: await bcrypt.hash("482619", 4),
        passwordChangeCodeAttempts: 0,
        passwordChangeCodeExpiresAt: new Date(Date.now() + 60_000),
        save: async () => {}
    };
    replaceMethod(User, "findOne", () => ({
        select: async () => user
    }));

    const wrongCodeResponse = createResponse();
    await verifyPasswordResetCode({
        body: { email: "member@example.com", code: "000000" }
    }, wrongCodeResponse);
    assert.equal(wrongCodeResponse.statusCode, 401);
    assert.equal(user.passwordChangeCodeAttempts, 1);
    assert.equal(await bcrypt.compare("current-password", user.passwordHash), true);

    const verifyResponse = createResponse();
    await verifyPasswordResetCode({
        body: { email: "member@example.com", code: "482619" }
    }, verifyResponse);
    assert.equal(verifyResponse.statusCode, 200);
    assert.match(verifyResponse.body.verificationToken, /^[a-f0-9]{64}$/);
    assert.equal(user.passwordChangeCodeHash, undefined);

    const invalidTokenResponse = createResponse();
    await completePasswordReset({
        body: {
            email: "member@example.com",
            verificationToken: "a".repeat(64),
            newPassword: "updated-password-123"
        }
    }, invalidTokenResponse);
    assert.equal(invalidTokenResponse.statusCode, 401);

    const resetResponse = createResponse();
    await completePasswordReset({
        body: {
            email: "member@example.com",
            verificationToken: verifyResponse.body.verificationToken,
            newPassword: "updated-password-123"
        }
    }, resetResponse);
    assert.equal(resetResponse.statusCode, 200);
    assert.equal(await bcrypt.compare("updated-password-123", user.passwordHash), true);
    assert.equal(user.passwordChangeVerifiedTokenHash, undefined);

    const replayResponse = createResponse();
    await completePasswordReset({
        body: {
            email: "member@example.com",
            verificationToken: verifyResponse.body.verificationToken,
            newPassword: "another-password-123"
        }
    }, replayResponse);
    assert.equal(replayResponse.statusCode, 401);
    assert.equal(await bcrypt.compare("updated-password-123", user.passwordHash), true);
});

test("password reset codes expire and lock after the final incorrect attempt", async () => {
    let user = {
        _id: "password-reset-user",
        passwordHash: await bcrypt.hash("current-password", 4),
        passwordChangeCodeHash: await bcrypt.hash("482619", 4),
        passwordChangeCodeAttempts: 0,
        passwordChangeCodeExpiresAt: new Date(Date.now() - 1),
        save: async () => {}
    };
    replaceMethod(User, "findOne", () => ({
        select: async () => user
    }));

    const expiredResponse = createResponse();
    await verifyPasswordResetCode({
        body: { email: "member@example.com", code: "482619" }
    }, expiredResponse);
    assert.equal(expiredResponse.statusCode, 410);
    assert.equal(user.passwordChangeCodeHash, undefined);

    user = {
        _id: "password-reset-user",
        passwordHash: await bcrypt.hash("current-password", 4),
        passwordChangeCodeHash: await bcrypt.hash("482619", 4),
        passwordChangeCodeAttempts: 4,
        passwordChangeCodeExpiresAt: new Date(Date.now() + 60_000),
        save: async () => {}
    };
    const lockedResponse = createResponse();
    await verifyPasswordResetCode({
        body: { email: "member@example.com", code: "000000" }
    }, lockedResponse);
    assert.equal(lockedResponse.statusCode, 429);
    assert.equal(user.passwordChangeCodeHash, undefined);
});

test("production sessions use cross-origin secure cookies by default", async () => {
    process.env.NODE_ENV = "production";
    delete process.env.COOKIE_SAME_SITE;
    process.env.JWT_SECRET = "test-jwt-secret-that-is-long-enough-for-auth";
    const passwordHash = await bcrypt.hash("correct-password", 4);
    replaceMethod(User, "findOne", () => ({
        select: async () => ({
            _id: "test-user-id",
            name: "Test Member",
            email: "member@example.com",
            username: "test-member",
            status: "active",
            passwordHash
        })
    }));

    const response = createResponse();
    await signInWithEmail({
        body: { email: "member@example.com", password: "correct-password" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.cookieOptions.sameSite, "none");
    assert.equal(response.cookieOptions.secure, true);
    assert.equal(response.cookieOptions.httpOnly, true);
});
