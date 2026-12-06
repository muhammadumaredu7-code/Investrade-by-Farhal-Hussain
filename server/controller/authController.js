import { OAuth2Client } from "google-auth-library";
import bcrypt from "bcrypt";
import { randomInt, randomUUID } from "node:crypto";
import jwt from "jsonwebtoken";
import EmailVerification from "../model/EmailVerification.js";
import User from "../model/User.js";
import {
    assertEmailDeliveryConfigured,
    sendVerificationCode
} from "../services/emailVerification.js";

const SESSION_COOKIE = "investrade_session";
const SESSION_MAX_AGE = 7 * 24 * 60 * 60 * 1000;
const PASSWORD_HASH_ROUNDS = 12;
const VERIFICATION_CODE_TTL = 10 * 60 * 1000;
const VERIFICATION_RESEND_COOLDOWN = 60 * 1000;
const MAX_VERIFICATION_ATTEMPTS = 5;

const serializeUser = (user) => ({
    _id: user._id,
    id: user._id,
    googleId: user.googleId,
    name: user.name,
    email: user.email,
    image: user.image,
    contact: user.contact,
    country: user.country,
    username: user.username,
    psxAccountNumber: user.psxAccountNumber,
    mt5Id: user.mt5Id,
    role: user.role,
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
});

const createSession = (user, res, status = 200, sessionSecret = getSessionSecret()) => {
    const sessionToken = jwt.sign(
        { sub: user._id },
        sessionSecret,
        { expiresIn: "7d", issuer: "investrade-api", audience: "investrade-client" }
    );
    res.cookie(SESSION_COOKIE, sessionToken, {
        ...cookieOptions(),
        maxAge: SESSION_MAX_AGE
    });
    return res.status(status).json({ success: true, user: serializeUser(user) });
};

const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const getEmailAuthErrorResponse = (res, error, action, failureMessage) => {
    if (error.code === 11000) {
        return res.status(409).json({
            success: false,
            message: "An account with this email already exists. Please sign in instead."
        });
    }
    if (error.name === "MongooseServerSelectionError") {
        console.error(`Email ${action} could not reach MongoDB.`);
        return res.status(503).json({
            success: false,
            message: "The user database is temporarily unavailable. Please try again."
        });
    }
    console.error(`Email ${action} failed:`, { name: error.name, code: error.code });
    return res.status(500).json({
        success: false,
        message: failureMessage
    });
};

const cookieOptions = () => {
    const sameSite = (
        process.env.COOKIE_SAME_SITE
        || (process.env.NODE_ENV === "production" ? "none" : "lax")
    ).toLowerCase();
    return {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production" || sameSite === "none",
        sameSite,
        path: "/"
    };
};

const getGoogleClient = () => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
        const error = new Error("Google authentication is not configured on the server.");
        error.status = 503;
        throw error;
    }
    return new OAuth2Client(clientId);
};

const getSessionSecret = () => {
    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
        const error = new Error("JWT_SECRET must be configured with at least 32 characters.");
        error.status = 503;
        throw error;
    }
    return secret;
};

export const signUpWithEmail = async (req, res) => {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";

    if (name.length < 2 || name.length > 80) {
        return res.status(400).json({ success: false, message: "Enter a name between 2 and 80 characters." });
    }
    if (!isValidEmail(email) || email.length > 254) {
        return res.status(400).json({ success: false, message: "Enter a valid email address." });
    }
    if (password.length < 8 || Buffer.byteLength(password, "utf8") > 72) {
        return res.status(400).json({
            success: false,
            message: "Password must be at least 8 characters and no more than 72 bytes."
        });
    }

    try {
        getSessionSecret();
        assertEmailDeliveryConfigured();
        const existingUser = await User.exists({ email });
        if (existingUser) {
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists. Please sign in instead."
            });
        }

        const existingVerification = await EmailVerification.findOne({ email, purpose: "signup" });
        if (existingVerification && existingVerification.expiresAt > new Date()) {
            return res.status(409).json({
                success: false,
                message: "A verification code is already pending for this email. Enter it or request a new one."
            });
        }
        if (existingVerification) {
            await EmailVerification.deleteOne({ _id: existingVerification._id });
        }

        const code = String(randomInt(100000, 1000000));
        const now = new Date();
        const [passwordHash, codeHash] = await Promise.all([
            bcrypt.hash(password, PASSWORD_HASH_ROUNDS),
            bcrypt.hash(code, PASSWORD_HASH_ROUNDS)
        ]);
        const pendingSignup = await EmailVerification.create({
            name,
            email,
            passwordHash,
            codeHash,
            purpose: "signup",
            attempts: 0,
            lastSentAt: now,
            expiresAt: new Date(now.getTime() + VERIFICATION_CODE_TTL)
        });

        try {
            await sendVerificationCode({ email, name, code });
        } catch (error) {
            try {
                await EmailVerification.deleteOne({ _id: pendingSignup._id });
            } catch (cleanupError) {
                console.error("Could not remove an undelivered pending signup.", {
                    name: cleanupError.name,
                    code: cleanupError.code
                });
            }
            console.error("Verification email delivery failed.", { name: error.name, code: error.code });
            return res.status(503).json({
                success: false,
                message: "The verification email could not be sent. Please try again later."
            });
        }

        return res.status(202).json({
            success: true,
            email,
            message: "A verification code has been sent to your email.",
            expiresInSeconds: VERIFICATION_CODE_TTL / 1000
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        return getEmailAuthErrorResponse(res, error, "sign-up", "Your signup could not be started.");
    }
};

export const verifyEmailCode = async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!isValidEmail(email) || !/^\d{6}$/.test(code)) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid email address and 6-digit verification code."
        });
    }

    try {
        const sessionSecret = getSessionSecret();
        const pendingSignup = await EmailVerification.findOne({ email, purpose: "signup" })
            .select("+passwordHash +codeHash");
        if (!pendingSignup) {
            return res.status(404).json({
                success: false,
                message: "No pending signup was found. Please create your account again."
            });
        }
        if (pendingSignup.expiresAt <= new Date()) {
            await EmailVerification.deleteOne({ _id: pendingSignup._id });
            return res.status(410).json({
                success: false,
                message: "Your verification code expired. Please sign up again."
            });
        }
        if (pendingSignup.attempts >= MAX_VERIFICATION_ATTEMPTS) {
            await EmailVerification.deleteOne({ _id: pendingSignup._id });
            return res.status(429).json({
                success: false,
                message: "Too many incorrect codes. Please sign up again."
            });
        }

        const isCodeValid = await bcrypt.compare(code, pendingSignup.codeHash);
        if (!isCodeValid) {
            pendingSignup.attempts += 1;
            if (pendingSignup.attempts >= MAX_VERIFICATION_ATTEMPTS) {
                await EmailVerification.deleteOne({ _id: pendingSignup._id });
                return res.status(429).json({
                    success: false,
                    message: "Too many incorrect codes. Please sign up again."
                });
            }
            await pendingSignup.save();
            return res.status(401).json({
                success: false,
                message: "The verification code is incorrect.",
                attemptsRemaining: MAX_VERIFICATION_ATTEMPTS - pendingSignup.attempts
            });
        }

        if (await User.exists({ email })) {
            await EmailVerification.deleteOne({ _id: pendingSignup._id });
            return res.status(409).json({
                success: false,
                message: "An account with this email already exists. Please sign in instead."
            });
        }

        const user = await User.create({
            _id: randomUUID(),
            name: pendingSignup.name,
            email,
            passwordHash: pendingSignup.passwordHash,
            image: "",
            contact: "",
            country: "",
            role: "client",
            status: "active"
        });
        try {
            await EmailVerification.deleteOne({ _id: pendingSignup._id });
        } catch (cleanupError) {
            console.error("Verified signup record will expire automatically.", {
                name: cleanupError.name,
                code: cleanupError.code
            });
        }
        return createSession(user, res, 201, sessionSecret);
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        return getEmailAuthErrorResponse(res, error, "verification", "Your email could not be verified.");
    }
};

export const resendVerificationCode = async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    if (!isValidEmail(email)) {
        return res.status(400).json({ success: false, message: "Enter a valid email address." });
    }

    try {
        assertEmailDeliveryConfigured();
        const pendingSignup = await EmailVerification.findOne({ email, purpose: "signup" }).select("+passwordHash");
        if (!pendingSignup) {
            return res.status(404).json({
                success: false,
                message: "No pending signup was found. Please sign up again."
            });
        }
        if (pendingSignup.expiresAt <= new Date()) {
            await EmailVerification.deleteOne({ _id: pendingSignup._id });
            return res.status(410).json({
                success: false,
                message: "Your signup expired. Please sign up again."
            });
        }

        const waitMilliseconds = VERIFICATION_RESEND_COOLDOWN
            - (Date.now() - pendingSignup.lastSentAt.getTime());
        if (waitMilliseconds > 0) {
            return res.status(429).json({
                success: false,
                message: `Please wait ${Math.ceil(waitMilliseconds / 1000)} seconds before requesting another code.`
            });
        }

        const code = String(randomInt(100000, 1000000));
        pendingSignup.codeHash = await bcrypt.hash(code, PASSWORD_HASH_ROUNDS);
        pendingSignup.attempts = 0;
        pendingSignup.lastSentAt = new Date();
        pendingSignup.expiresAt = new Date(Date.now() + VERIFICATION_CODE_TTL);
        await pendingSignup.save();

        try {
            await sendVerificationCode({ email, name: pendingSignup.name, code });
        } catch (error) {
            try {
                await EmailVerification.deleteOne({ _id: pendingSignup._id });
            } catch (cleanupError) {
                console.error("Could not remove a pending signup after email delivery failed.", {
                    name: cleanupError.name,
                    code: cleanupError.code
                });
            }
            console.error("Verification email resend failed.", { name: error.name, code: error.code });
            return res.status(503).json({
                success: false,
                message: "The verification email could not be sent. Please start signup again later."
            });
        }

        return res.status(200).json({
            success: true,
            message: "A new verification code has been sent to your email."
        });
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        return getEmailAuthErrorResponse(res, error, "resend", "A new verification code could not be sent.");
    }
};

export const signInWithEmail = async (req, res) => {
    const email = typeof req.body?.email === "string" ? req.body.email.trim().toLowerCase() : "";
    const password = typeof req.body?.password === "string" ? req.body.password : "";
    if (!isValidEmail(email) || !password) {
        return res.status(400).json({ success: false, message: "Enter your email and password." });
    }

    try {
        const sessionSecret = getSessionSecret();
        const user = await User.findOne({ email }).select("+passwordHash");
        if (!user?.passwordHash || !(await bcrypt.compare(password, user.passwordHash))) {
            return res.status(401).json({ success: false, message: "Invalid email or password." });
        }
        if (user.status !== "active") {
            return res.status(403).json({ success: false, message: "This account is not active." });
        }
        return createSession(user, res, 200, sessionSecret);
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        return getEmailAuthErrorResponse(res, error, "sign-in", "Sign-in could not be completed.");
    }
};

export const googleSignIn = async (req, res) => {
    const { credential } = req.body || {};
    if (typeof credential !== "string" || !credential.trim()) {
        return res.status(400).json({ success: false, message: "A Google credential is required." });
    }

    try {
        const sessionSecret = getSessionSecret();
        const ticket = await getGoogleClient().verifyIdToken({
            idToken: credential,
            audience: process.env.GOOGLE_CLIENT_ID
        });
        const googleProfile = ticket.getPayload();
        if (!googleProfile?.sub || !googleProfile.email || googleProfile.email_verified !== true) {
            return res.status(401).json({ success: false, message: "Google did not return a verified account." });
        }

        const email = googleProfile.email.toLowerCase();
        let user = await User.findOne({
            $or: [{ googleId: googleProfile.sub }, { email }]
        });

        if (user) {
            user.googleId = googleProfile.sub;
            user.email = email;
            user.name = googleProfile.name || user.name;
            user.image = googleProfile.picture || user.image || "";
            if (user.status !== "active") {
                return res.status(403).json({ success: false, message: "This account is not active." });
            }
            await user.save();
        } else {
            user = await User.create({
                _id: googleProfile.sub,
                googleId: googleProfile.sub,
                name: googleProfile.name || "",
                email,
                image: googleProfile.picture || "",
                contact: "",
                country: "",
                role: "client",
                status: "active"
            });
        }

        return createSession(user, res, 200, sessionSecret);
    } catch (error) {
        if (error.status) {
            return res.status(error.status).json({ success: false, message: error.message });
        }
        if (/^Token used too early/i.test(error.message || "")) {
            console.warn("Google sign-in rejected because the server clock is behind the Google token time.", {
                serverTime: new Date().toISOString(),
                serverEpoch: Math.floor(Date.now() / 1000)
            });
            return res.status(401).json({
                success: false,
                errorCode: "SERVER_CLOCK_SKEW",
                message: "The server clock is out of sync. Sync the system date and time, then try again."
            });
        }
        if (
            error.name === "JsonWebTokenError"
            || error.response?.status === 400
            || error.response?.status === 401
            || /invalid token|token.*expired|token.*audience|signature/i.test(error.message || "")
        ) {
            return res.status(401).json({
                success: false,
                errorCode: "INVALID_GOOGLE_CREDENTIAL",
                message: "Google credential is invalid or expired."
            });
        }
        if (error.code === 11000) {
            console.error("Google account is already linked to another user record.");
            return res.status(409).json({
                success: false,
                message: "This Google account conflicts with an existing user record. Contact support."
            });
        }
        if (error.name === "MongooseServerSelectionError") {
            console.error("Google sign-in could not reach MongoDB.");
            return res.status(503).json({
                success: false,
                message: "The user database is temporarily unavailable. Please try again."
            });
        }
        console.error("Google sign-in failed:", {
            name: error.name,
            code: error.code
        });
        return res.status(500).json({
            success: false,
            message: "Google sign-in could not be completed.",
            ...(process.env.NODE_ENV === "development" && {
                errorCode: error.code || error.name || "UNKNOWN_AUTH_ERROR"
            })
        });
    }
};

export const signOut = (_req, res) => {
    res.clearCookie(SESSION_COOKIE, cookieOptions());
    return res.status(200).json({ success: true });
};
