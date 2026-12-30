import bcrypt from "bcrypt";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import cloudinary from "../config/cloudinary.js";
import EmailVerification from "../model/EmailVerification.js";
import User from "../model/User.js";
import { isValidExnessPartnerCode, isValidExnessPartnerLink } from "../services/exnessPartner.js";
import { syncUserProfileReferences } from "../services/userProfileSync.js";
import {
    assertEmailDeliveryConfigured,
    sendVerificationCode
} from "../services/emailVerification.js";

const ACCOUNT_DELETION_CODE_TTL = 10 * 60 * 1000;
const ACCOUNT_DELETION_RESEND_COOLDOWN = 60 * 1000;
const MAX_ACCOUNT_DELETION_ATTEMPTS = 5;
const PASSWORD_CHANGE_CODE_TTL = 10 * 60 * 1000;
const PASSWORD_CHANGE_RESEND_COOLDOWN = 60 * 1000;
const MAX_PASSWORD_CHANGE_ATTEMPTS = 5;
const PASSWORD_CHANGE_TOKEN_TTL = 5 * 60 * 1000;

const publicUser = (user) => ({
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
    referralRemarks: user.referralRemarks || '',
    exnessPartnerLink: user.exnessPartnerLink || '',
    exnessPartnerCode: user.exnessPartnerCode || '',
    role: user.role,
    responsibility: user.responsibility || '',
    status: user.status,
    createdAt: user.createdAt,
    updatedAt: user.updatedAt
});

const handleControllerError = (res, error, message) => {
    if (error.status) {
        return res.status(error.status).json({ success: false, message: error.message });
    }
    if (error.name === "ValidationError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.name === "CastError") {
        return res.status(400).json({ success: false, message: "Invalid user ID." });
    }
    console.error(message, error);
    return res.status(500).json({ success: false, message });
};

const synchronizeProfileReferences = async (user, previousUser = null) => {
    try {
        await syncUserProfileReferences(user, previousUser);
    } catch (error) {
        console.error("Profile was saved, but linked profile records could not all be synchronized.", error);
        const syncError = new Error(
            "Your profile was saved, but some linked records could not be synchronized. Please retry."
        );
        syncError.status = 503;
        throw syncError;
    }
};

export const getCurrentUser = async (req, res) => {
    if (!req.user) {
        return res.status(200).json({ success: true, user: null });
    }
    return res.status(200).json({ success: true, user: publicUser(req.user) });
};

export const updateCurrentUser = async (req, res) => {
    const allowedFields = ["name", "contact", "country", "username", "psxAccountNumber", "mt5Id"];
    if (["admin", "team_member"].includes(req.user.role)) allowedFields.push("referralRemarks");
    if (req.user.role === "team_member") allowedFields.push("exnessPartnerLink", "exnessPartnerCode");
    const updates = Object.fromEntries(
        allowedFields
            .filter((field) => Object.hasOwn(req.body || {}, field))
            .map((field) => [field, req.body[field]])
    );
    if (!Object.keys(updates).length) {
        return res.status(400).json({ success: false, message: "Provide at least one editable profile field." });
    }
    const fieldLimits = {
        name: 80,
        contact: 40,
        country: 80,
        username: 50,
        psxAccountNumber: 80,
        mt5Id: 80,
        referralRemarks: 250,
        exnessPartnerLink: 2048,
        exnessPartnerCode: 80
    };
    for (const [field, value] of Object.entries(updates)) {
        if (typeof value !== "string" || value.length > fieldLimits[field]) {
            return res.status(400).json({ success: false, message: `Invalid ${field} value.` });
        }
        updates[field] = value.trim();
    }
    if (Object.hasOwn(updates, "exnessPartnerLink") && !isValidExnessPartnerLink(updates.exnessPartnerLink)) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid HTTPS Exness partner link."
        });
    }
    if (Object.hasOwn(updates, "exnessPartnerCode") && !isValidExnessPartnerCode(updates.exnessPartnerCode)) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid Exness partner code using 80 characters or fewer."
        });
    }
    if (updates.contact && !/^\+[1-9]\d{1,14}$/.test(updates.contact)) {
        return res.status(400).json({
            success: false,
            message: "Enter a valid phone number in international E.164 format."
        });
    }
    if (updates.contact && !updates.country) {
        return res.status(400).json({
            success: false,
            message: "Select a country for the phone number."
        });
    }

    try {
        const user = await User.findByIdAndUpdate(req.user._id, updates, {
            new: true,
            runValidators: true
        });
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        await synchronizeProfileReferences(user, req.user);
        return res.status(200).json({ success: true, user: publicUser(user) });
    } catch (error) {
        return handleControllerError(res, error, "Your profile could not be updated.");
    }
};

const clearPasswordChangeCode = (user) => {
    user.passwordChangeCodeHash = undefined;
    user.passwordChangeCodeAttempts = 0;
    user.passwordChangeCodeExpiresAt = undefined;
};

const clearPasswordChangeToken = (user) => {
    user.passwordChangeVerifiedTokenHash = undefined;
    user.passwordChangeVerifiedExpiresAt = undefined;
};

const hashPasswordChangeToken = (token) => createHash("sha256").update(token).digest("hex");

export const requestCurrentUserPasswordCode = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select(
            "+passwordHash +passwordChangeCodeHash +passwordChangeCodeAttempts +passwordChangeCodeLastSentAt +passwordChangeCodeExpiresAt +passwordChangeVerifiedTokenHash +passwordChangeVerifiedExpiresAt"
        );
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        if (user.googleId) {
            return res.status(400).json({
                success: false,
                message: "You signed in with Google. To change or secure your password, use Google Password Manager. Password changes cannot be made from Investrade."
            });
        }
        if (!user.passwordHash) {
            return res.status(400).json({
                success: false,
                message: "You signed in with Google. To change or secure your password, use Google Password Manager. Password changes cannot be made from Investrade."
            });
        }
        if (!user.email) {
            return res.status(400).json({
                success: false,
                message: "A verified email is required to change your password."
            });
        }
        assertEmailDeliveryConfigured();

        if (user.passwordChangeCodeLastSentAt) {
            const waitMilliseconds = PASSWORD_CHANGE_RESEND_COOLDOWN
                - (Date.now() - user.passwordChangeCodeLastSentAt.getTime());
            if (waitMilliseconds > 0) {
                const retryAfterSeconds = Math.ceil(waitMilliseconds / 1000);
                return res.status(429).json({
                    success: false,
                    message: `Please wait ${retryAfterSeconds} seconds before requesting another code.`,
                    retryAfterSeconds
                });
            }
        }

        const code = String(randomInt(100000, 1000000));
        const now = new Date();
        user.passwordChangeCodeHash = await bcrypt.hash(code, 12);
        user.passwordChangeCodeAttempts = 0;
        user.passwordChangeCodeLastSentAt = now;
        user.passwordChangeCodeExpiresAt = new Date(now.getTime() + PASSWORD_CHANGE_CODE_TTL);
        clearPasswordChangeToken(user);
        await user.save();

        try {
            await sendVerificationCode({
                email: user.email,
                name: user.name || "Investrade member",
                code,
                purpose: "password-change"
            });
        } catch (error) {
            clearPasswordChangeCode(user);
            try {
                await user.save();
            } catch (cleanupError) {
                console.error("Could not clear an undelivered password-change code.", {
                    name: cleanupError.name,
                    code: cleanupError.code
                });
            }
            console.error("Password-change verification email failed.", {
                name: error.name,
                code: error.code
            });
            return res.status(503).json({
                success: false,
                message: "The verification email could not be sent. Your password has not been changed.",
                retryAfterSeconds: PASSWORD_CHANGE_RESEND_COOLDOWN / 1000
            });
        }

        return res.status(202).json({
            success: true,
            email: user.email,
            message: "A password-change code has been sent to your registered email.",
            expiresInSeconds: PASSWORD_CHANGE_CODE_TTL / 1000,
            retryAfterSeconds: PASSWORD_CHANGE_RESEND_COOLDOWN / 1000
        });
    } catch (error) {
        return handleControllerError(res, error, "A password-change code could not be sent.");
    }
};

export const verifyCurrentUserPasswordCode = async (req, res) => {
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!/^\d{6}$/.test(code)) {
        return res.status(400).json({
            success: false,
            message: "Enter the 6-digit email verification code."
        });
    }

    try {
        const user = await User.findById(req.user._id)
            .select(
                "+passwordHash +passwordChangeCodeHash +passwordChangeCodeAttempts +passwordChangeCodeLastSentAt +passwordChangeCodeExpiresAt +passwordChangeVerifiedTokenHash +passwordChangeVerifiedExpiresAt"
            );
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        if (user.googleId) {
            return res.status(400).json({
                success: false,
                message: "You signed in with Google. To change or secure your password, use Google Password Manager. Password changes cannot be made from Investrade."
            });
        }
        if (!user.passwordHash) {
            return res.status(400).json({
                success: false,
                message: "You signed in with Google. To change or secure your password, use Google Password Manager. Password changes cannot be made from Investrade."
            });
        }
        if (!user.passwordChangeCodeHash || !user.passwordChangeCodeExpiresAt) {
            return res.status(404).json({
                success: false,
                message: "Request a password-change code before changing your password."
            });
        }
        if (user.passwordChangeCodeExpiresAt <= new Date()) {
            clearPasswordChangeCode(user);
            await user.save();
            return res.status(410).json({
                success: false,
                message: "The password-change code expired. Request a new code."
            });
        }
        if (user.passwordChangeCodeAttempts >= MAX_PASSWORD_CHANGE_ATTEMPTS) {
            clearPasswordChangeCode(user);
            await user.save();
            return res.status(429).json({
                success: false,
                message: "Too many incorrect codes. Request a new password-change code."
            });
        }
        if (!(await bcrypt.compare(code, user.passwordChangeCodeHash))) {
            user.passwordChangeCodeAttempts += 1;
            const attemptsRemaining = MAX_PASSWORD_CHANGE_ATTEMPTS - user.passwordChangeCodeAttempts;
            if (attemptsRemaining === 0) clearPasswordChangeCode(user);
            await user.save();
            if (attemptsRemaining === 0) {
                return res.status(429).json({
                    success: false,
                    message: "Too many incorrect codes. Request a new password-change code."
                });
            }
            return res.status(401).json({
                success: false,
                message: "The password-change code is incorrect.",
                attemptsRemaining
            });
        }

        const verificationToken = randomBytes(32).toString("hex");
        user.passwordChangeVerifiedTokenHash = hashPasswordChangeToken(verificationToken);
        user.passwordChangeVerifiedExpiresAt = new Date(Date.now() + PASSWORD_CHANGE_TOKEN_TTL);
        clearPasswordChangeCode(user);
        await user.save();
        return res.status(200).json({
            success: true,
            message: "Email code verified. You can now set your new password.",
            verificationToken,
            expiresInSeconds: PASSWORD_CHANGE_TOKEN_TTL / 1000
        });
    } catch (error) {
        return handleControllerError(res, error, "The password-change code could not be verified.");
    }
};

export const changeCurrentUserPassword = async (req, res) => {
    const verificationToken = typeof req.body?.verificationToken === "string"
        ? req.body.verificationToken.trim()
        : "";
    const newPassword = typeof req.body?.newPassword === "string" ? req.body.newPassword : "";
    if (!/^[a-f0-9]{64}$/i.test(verificationToken)
        || newPassword.length < 8 || Buffer.byteLength(newPassword, "utf8") > 72) {
        return res.status(400).json({
            success: false,
            message: "Verify your email code first, then enter a new password of at least 8 characters and no more than 72 bytes."
        });
    }

    try {
        const user = await User.findById(req.user._id)
            .select("+passwordHash +passwordChangeVerifiedTokenHash +passwordChangeVerifiedExpiresAt");
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        if (user.googleId) {
            return res.status(400).json({
                success: false,
                message: "You signed in with Google. To change or secure your password, use Google Password Manager. Password changes cannot be made from Investrade."
            });
        }
        if (!user.passwordHash) {
            return res.status(400).json({
                success: false,
                message: "You signed in with Google. To change or secure your password, use Google Password Manager. Password changes cannot be made from Investrade."
            });
        }
        if (!user.passwordChangeVerifiedTokenHash || !user.passwordChangeVerifiedExpiresAt) {
            return res.status(404).json({
                success: false,
                message: "Verify your email code before setting a new password."
            });
        }
        if (user.passwordChangeVerifiedExpiresAt <= new Date()) {
            clearPasswordChangeToken(user);
            await user.save();
            return res.status(410).json({
                success: false,
                message: "Password verification expired. Request and verify a new email code."
            });
        }

        const storedTokenHash = Buffer.from(user.passwordChangeVerifiedTokenHash, "hex");
        const submittedTokenHash = Buffer.from(hashPasswordChangeToken(verificationToken), "hex");
        if (storedTokenHash.length !== submittedTokenHash.length
            || !timingSafeEqual(storedTokenHash, submittedTokenHash)) {
            return res.status(401).json({
                success: false,
                message: "Password verification is invalid. Verify your email code again."
            });
        }
        if (await bcrypt.compare(newPassword, user.passwordHash)) {
            return res.status(400).json({
                success: false,
                message: "Your new password must be different from your current password."
            });
        }

        user.passwordHash = await bcrypt.hash(newPassword, 12);
        clearPasswordChangeCode(user);
        clearPasswordChangeToken(user);
        await user.save();
        return res.status(200).json({ success: true, message: "Password changed successfully." });
    } catch (error) {
        return handleControllerError(res, error, "Your password could not be changed.");
    }
};

const isSupportedImage = (file) => {
    if (!file?.buffer) return false;
    if (file.mimetype === "image/png") {
        return file.buffer.length >= 8
            && file.buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    }
    if (file.mimetype === "image/jpeg") {
        return file.buffer.length >= 3
            && file.buffer[0] === 0xff
            && file.buffer[1] === 0xd8
            && file.buffer[2] === 0xff;
    }
    if (file.mimetype === "image/webp") {
        return file.buffer.length >= 12
            && file.buffer.toString("ascii", 0, 4) === "RIFF"
            && file.buffer.toString("ascii", 8, 12) === "WEBP";
    }
    return false;
};

const uploadProfileImage = (buffer) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
        folder: "investrade/profile-images",
        resource_type: "image",
        transformation: [{ width: 1200, height: 1200, crop: "limit", quality: "auto:best", fetch_format: "auto" }]
    }, (error, result) => {
        if (error) return reject(error);
        if (!result?.secure_url || !result.public_id) {
            return reject(new Error("Cloudinary did not return a valid profile image."));
        }
        return resolve(result);
    });
    stream.end(buffer);
});

const deleteProfileImageAsset = async (publicId) => {
    if (!publicId) return null;
    return cloudinary.uploader.destroy(publicId, { resource_type: "image" });
};

export const uploadCurrentUserImage = async (req, res) => {
    if (!isSupportedImage(req.file)) {
        return res.status(400).json({
            success: false,
            message: "Upload a valid PNG, JPG, or WebP profile image."
        });
    }

    try {
        const user = await User.findById(req.user._id).select("+imagePublicId");
        if (!user) return res.status(404).json({ success: false, message: "User not found." });

        const previousUser = {
            _id: user._id,
            name: user.name,
            username: user.username,
            email: user.email,
            image: user.image
        };
        const previousPublicId = user.imagePublicId;
        let uploaded;
        try {
            uploaded = await uploadProfileImage(req.file.buffer);
            user.image = uploaded.secure_url;
            user.imagePublicId = uploaded.public_id;
            await user.save();
        } catch (error) {
            if (uploaded?.public_id) {
                try {
                    await deleteProfileImageAsset(uploaded.public_id);
                } catch (cleanupError) {
                    console.error("Could not remove an unlinked profile image from Cloudinary.", {
                        name: cleanupError.name,
                        code: cleanupError.code
                    });
                }
            }
            throw error;
        }
        await synchronizeProfileReferences(user, previousUser);

        let warning;
        if (previousPublicId && previousPublicId !== uploaded.public_id) {
            try {
                const deletion = await deleteProfileImageAsset(previousPublicId);
                if (deletion?.result && !["ok", "not found"].includes(deletion.result)) {
                    warning = "Your new photo was saved, but the previous Cloudinary image could not be removed.";
                }
            } catch (error) {
                console.error("Could not remove the previous profile image from Cloudinary.", {
                    name: error.name,
                    code: error.code
                });
                warning = "Your new photo was saved, but the previous Cloudinary image could not be removed.";
            }
        }

        return res.status(200).json({
            success: true,
            user: publicUser(user),
            ...(warning && { warning })
        });
    } catch (error) {
        return handleControllerError(res, error, "Profile photo could not be uploaded.");
    }
};

export const deleteCurrentUserImage = async (req, res) => {
    try {
        const user = await User.findById(req.user._id).select("+imagePublicId");
        if (!user) return res.status(404).json({ success: false, message: "User not found." });

        const previousUser = {
            _id: user._id,
            name: user.name,
            username: user.username,
            email: user.email,
            image: user.image
        };
        const previousPublicId = user.imagePublicId;
        user.image = "";
        user.imagePublicId = "";
        await user.save();
        await synchronizeProfileReferences(user, previousUser);

        let warning;
        if (previousPublicId) {
            try {
                const deletion = await deleteProfileImageAsset(previousPublicId);
                if (deletion?.result && !["ok", "not found"].includes(deletion.result)) {
                    warning = "Your profile photo was removed, but its Cloudinary file could not be deleted.";
                }
            } catch (error) {
                console.error("Could not delete the profile image from Cloudinary.", {
                    name: error.name,
                    code: error.code
                });
                warning = "Your profile photo was removed, but its Cloudinary file could not be deleted.";
            }
        }

        return res.status(200).json({
            success: true,
            user: publicUser(user),
            ...(warning && { warning })
        });
    } catch (error) {
        return handleControllerError(res, error, "Profile photo could not be removed.");
    }
};

export const requestAccountDeletionCode = async (req, res) => {
    try {
        assertEmailDeliveryConfigured();
        const user = await User.findById(req.user._id);
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        if (!user.email) {
            return res.status(400).json({
                success: false,
                message: "A verified email is required before this account can be deleted."
            });
        }

        let pendingVerification = await EmailVerification.findOne({ email: user.email });
        if (pendingVerification && pendingVerification.purpose !== "account-deletion") {
            return res.status(409).json({
                success: false,
                message: "Another email verification is pending for this address. Please finish it first."
            });
        }
        if (pendingVerification && pendingVerification.userId !== user._id) {
            return res.status(409).json({
                success: false,
                message: "A verification request already exists for this email."
            });
        }
        if (pendingVerification?.expiresAt <= new Date()) {
            await EmailVerification.deleteOne({ _id: pendingVerification._id });
            pendingVerification = null;
        }
        if (pendingVerification) {
            const waitMilliseconds = ACCOUNT_DELETION_RESEND_COOLDOWN
                - (Date.now() - pendingVerification.lastSentAt.getTime());
            if (waitMilliseconds > 0) {
                return res.status(429).json({
                    success: false,
                    message: `Please wait ${Math.ceil(waitMilliseconds / 1000)} seconds before requesting another code.`,
                    retryAfterSeconds: Math.ceil(waitMilliseconds / 1000)
                });
            }
        }

        const code = String(randomInt(100000, 1000000));
        const now = new Date();
        const codeHash = await bcrypt.hash(code, 12);
        if (!pendingVerification) {
            pendingVerification = await EmailVerification.create({
                email: user.email,
                name: user.name || "Investrade member",
                purpose: "account-deletion",
                userId: user._id,
                codeHash,
                attempts: 0,
                lastSentAt: now,
                expiresAt: new Date(now.getTime() + ACCOUNT_DELETION_CODE_TTL)
            });
        } else {
            pendingVerification.codeHash = codeHash;
            pendingVerification.attempts = 0;
            pendingVerification.lastSentAt = now;
            pendingVerification.expiresAt = new Date(now.getTime() + ACCOUNT_DELETION_CODE_TTL);
            await pendingVerification.save();
        }

        try {
            await sendVerificationCode({
                email: user.email,
                name: user.name || "Investrade member",
                code,
                purpose: "account-deletion"
            });
        } catch (error) {
            try {
                await EmailVerification.deleteOne({ _id: pendingVerification._id });
            } catch (cleanupError) {
                console.error("Could not remove an undelivered account-deletion verification.", {
                    name: cleanupError.name,
                    code: cleanupError.code
                });
            }
            console.error("Account-deletion verification email failed.", {
                name: error.name,
                code: error.code,
                command: error.command,
                responseCode: error.responseCode
            });
            return res.status(503).json({
                success: false,
                message: "The confirmation email could not be sent. Your account has not been changed."
            });
        }

        return res.status(202).json({
            success: true,
            email: user.email,
            message: "A confirmation code has been sent to your registered email.",
            expiresInSeconds: ACCOUNT_DELETION_CODE_TTL / 1000,
            retryAfterSeconds: ACCOUNT_DELETION_RESEND_COOLDOWN / 1000
        });
    } catch (error) {
        return handleControllerError(res, error, "Account deletion could not be started.");
    }
};

export const deleteCurrentUser = async (req, res) => {
    const code = typeof req.body?.code === "string" ? req.body.code.trim() : "";
    if (!/^\d{6}$/.test(code)) {
        return res.status(400).json({
            success: false,
            message: "Enter the 6-digit email confirmation code to delete your account."
        });
    }

    try {
        const user = await User.findById(req.user._id).select("+imagePublicId");
        if (!user) return res.status(404).json({ success: false, message: "User not found." });

        const pendingVerification = await EmailVerification.findOne({
            email: user.email,
            purpose: "account-deletion",
            userId: user._id
        }).select("+codeHash");
        if (!pendingVerification) {
            return res.status(404).json({
                success: false,
                message: "Request an account-deletion code before confirming deletion."
            });
        }
        if (pendingVerification.expiresAt <= new Date()) {
            await EmailVerification.deleteOne({ _id: pendingVerification._id });
            return res.status(410).json({
                success: false,
                message: "The confirmation code expired. Request a new code."
            });
        }
        if (pendingVerification.attempts >= MAX_ACCOUNT_DELETION_ATTEMPTS) {
            await EmailVerification.deleteOne({ _id: pendingVerification._id });
            return res.status(429).json({
                success: false,
                message: "Too many incorrect codes. Request a new confirmation code."
            });
        }
        if (!(await bcrypt.compare(code, pendingVerification.codeHash))) {
            pendingVerification.attempts += 1;
            if (pendingVerification.attempts >= MAX_ACCOUNT_DELETION_ATTEMPTS) {
                await EmailVerification.deleteOne({ _id: pendingVerification._id });
                return res.status(429).json({
                    success: false,
                    message: "Too many incorrect codes. Request a new confirmation code."
                });
            }
            await pendingVerification.save();
            return res.status(401).json({
                success: false,
                message: "The confirmation code is incorrect.",
                attemptsRemaining: MAX_ACCOUNT_DELETION_ATTEMPTS - pendingVerification.attempts
            });
        }

        const deletedUser = await User.findByIdAndDelete(user._id);
        if (!deletedUser) return res.status(404).json({ success: false, message: "User not found." });
        res.clearCookie("investrade_session", {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production" || (process.env.COOKIE_SAME_SITE || "").toLowerCase() === "none",
            sameSite: (process.env.COOKIE_SAME_SITE || "lax").toLowerCase(),
            path: "/"
        });

        let warning;
        try {
            await EmailVerification.deleteOne({ _id: pendingVerification._id });
        } catch (error) {
            console.error("Deleted account's verification record will expire automatically.", {
                name: error.name,
                code: error.code
            });
            warning = "Your account was deleted, but a temporary verification record will expire automatically.";
        }
        if (user.imagePublicId) {
            try {
                const deletion = await deleteProfileImageAsset(user.imagePublicId);
                if (deletion?.result && !["ok", "not found"].includes(deletion.result)) {
                    warning = "Your account was deleted, but its profile image could not be removed from Cloudinary.";
                }
            } catch (error) {
                console.error("Account was deleted, but the profile image cleanup failed.", {
                    name: error.name,
                    code: error.code
                });
                warning = "Your account was deleted, but its profile image could not be removed from Cloudinary.";
            }
        }

        return res.status(200).json({
            success: true,
            message: "Your account has been permanently deleted.",
            ...(warning && { warning })
        });
    } catch (error) {
        return handleControllerError(res, error, "Your account could not be deleted.");
    }
};

export const listUsers = async (_req, res) => {
    try {
        const users = await User.find().sort({ createdAt: -1 }).lean();
        return res.status(200).json({ success: true, users: users.map(publicUser) });
    } catch (error) {
        return handleControllerError(res, error, "Users could not be loaded.");
    }
};

export const listPublicTeamMembers = async (_req, res) => {
    try {
        const users = await User.find({
            role: "team_member",
            status: "active",
            name: { $type: "string", $ne: "" },
            responsibility: { $type: "string", $ne: "" }
        })
            .select("_id name image responsibility")
            .sort({ name: 1, _id: 1 })
            .lean();

        const members = users.map((user) => ({
            id: String(user._id),
            name: user.name,
            image: user.image || "",
            responsibility: user.responsibility
        }));
        return res.status(200).json({ success: true, members });
    } catch (error) {
        return handleControllerError(res, error, "Team members could not be loaded.");
    }
};

export const getUserById = async (req, res) => {
    try {
        const user = await User.findById(req.params.userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        return res.status(200).json({ success: true, user: publicUser(user) });
    } catch (error) {
        return handleControllerError(res, error, "User could not be loaded.");
    }
};

export const getForexReferralDetails = async (req, res) => {
    const referralRemarks = typeof req.query.referral === "string" ? req.query.referral.trim() : "";
    if (!referralRemarks || referralRemarks.length > 250) {
        return res.status(400).json({ success: false, message: "The Forex referral link is incomplete." });
    }

    try {
        const user = await User.findById(req.params.userId)
            .select("_id role referralRemarks exnessPartnerLink exnessPartnerCode");
        if (!user || !["admin", "team_member"].includes(user.role) || user.referralRemarks !== referralRemarks) {
            return res.status(404).json({ success: false, message: "The Forex referral link is invalid or has expired." });
        }
        return res.status(200).json({
            success: true,
            referral: {
                isTeamMember: user.role === "team_member",
                exnessPartnerLink: user.role === "team_member" ? user.exnessPartnerLink || "" : "",
                exnessPartnerCode: user.role === "team_member" ? user.exnessPartnerCode || "" : ""
            }
        });
    } catch (error) {
        return handleControllerError(res, error, "The Forex referral details could not be loaded.");
    }
};

export const updateUserById = async (req, res) => {
    const allowedFields = [
        "name", "contact", "country", "username", "psxAccountNumber", "mt5Id", "referralRemarks",
        "role", "responsibility", "status"
    ];
    const updates = Object.fromEntries(
        allowedFields
            .filter((field) => Object.hasOwn(req.body || {}, field))
            .map((field) => [field, req.body[field]])
    );
    if (!Object.keys(updates).length) {
        return res.status(400).json({ success: false, message: "Provide at least one editable user field." });
    }
    if (Object.hasOwn(updates, "role")) {
        if (updates.role === "team_member") {
            if (typeof updates.responsibility !== "string" || !updates.responsibility.trim()) {
                return res.status(400).json({
                    success: false,
                    message: "Provide the team member's responsibility."
                });
            }
            updates.responsibility = updates.responsibility.trim();
            if (updates.responsibility.length > 500) {
                return res.status(400).json({
                    success: false,
                    message: "Team member responsibility must be 500 characters or fewer."
                });
            }
        } else if (!Object.hasOwn(updates, "responsibility")) {
            updates.responsibility = "";
        }
    }

    try {
        const user = await User.findByIdAndUpdate(req.params.userId, updates, {
            new: true,
            runValidators: true
        });
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        await synchronizeProfileReferences(user);
        return res.status(200).json({ success: true, user: publicUser(user) });
    } catch (error) {
        return handleControllerError(res, error, "User could not be updated.");
    }
};

export const deleteUserById = async (req, res) => {
    try {
        const user = await User.findByIdAndDelete(req.params.userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found." });
        return res.status(200).json({ success: true, message: "User has been deleted." });
    } catch (error) {
        return handleControllerError(res, error, "User could not be deleted.");
    }
};