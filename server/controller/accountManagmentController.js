import cloudinary from "../config/cloudinary.js";
import AccountManagement from "../model/accountManagment.js";
import {
    createApplicationTrackingCode,
    decryptInvestorPassword,
    encryptInvestorPassword,
    hashApplicationTrackingCode
} from "../services/accountManagementSecurity.js";
import {
    sendAccountManagementClientMessageEmail,
    sendAccountManagementTrackingEmail
} from "../services/emailVerification.js";

const marketNames = {
    forex: "Forex",
    psx: "Pakistan Stock Exchange (PSX)"
};
const statuses = [
    "PENDING",
    "REVIEWING",
    "CREDENTIALS_REQUIRED",
    "CREDENTIALS_SUBMITTED",
    "APPROVED",
    "REJECTED"
];
const clientEditableStatuses = statuses.filter((status) => !["APPROVED", "REJECTED"].includes(status));
const accountSelection = "+signedForm.publicId +signedForm.resourceType +credentialAccountNumber";
const formNumberPattern = /^AM-(FOREX|PSX)-\d{8}-[A-F0-9]{16}$/;
const trackingCodePattern = /^[A-F0-9]{48}$/;
const maxSignedFormBytes = 10 * 1024 * 1024;
const maxStandardAgreementBytes = 20 * 1024 * 1024;
const standardAgreement = {
    publicId: "investrade/account-management/forex/bbyjaizcac1tdxs1n1mc",
    resourceType: "image",
    format: "pdf"
};
const secureCredentialSetupMessage = "Secure credential storage is not configured. Please contact the administrator; do not send your password by email.";

const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const parseBoolean = (value) => value === true || value === "true" || value === "1" || value === 1;

const getFields = (body = {}, existing = null, routeMarketId = null) => {
    const marketId = String(routeMarketId ?? body.marketId ?? body.selectedMarketId ?? existing?.marketId ?? "")
        .trim()
        .toLowerCase();
    const fullName = String(body.fullName ?? existing?.fullName ?? "").trim();
    const email = String(body.email ?? existing?.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? existing?.phone ?? "").trim();
    const accountNumber = String(body.accountNumber ?? existing?.accountNumber ?? "").trim();
    const formNumber = String(body.formNumber ?? existing?.formNumber ?? "").trim().toUpperCase();
    const termsAccepted = body.termsAccepted === undefined
        ? Boolean(existing?.termsAccepted)
        : parseBoolean(body.termsAccepted);

    if (!marketNames[marketId]) throw new Error("marketId must be forex or psx");
    if (fullName.length < 2) throw new Error("A valid fullName is required");
    if (!validateEmail(email)) throw new Error("A valid email is required");
    if (phone.length < 7) throw new Error("A valid phone number is required");
    if (!accountNumber) throw new Error("accountNumber is required");
    if ((!existing && !formNumber)
        || (formNumber && (!formNumberPattern.test(formNumber) || !formNumber.startsWith(`AM-${marketId.toUpperCase()}-`)))) {
        throw new Error("A valid formNumber is required");
    }
    if (!termsAccepted) throw new Error("Terms must be accepted");

    const payload = {
        marketId,
        market: marketNames[marketId],
        formNumber,
        fullName,
        email,
        phone,
        accountNumber,
        termsAccepted
    };

    if (body.status !== undefined) {
        const status = String(body.status).trim().toUpperCase();
        if (!statuses.includes(status)) throw new Error("Invalid account management status");
        if (status.startsWith("CREDENTIALS_") && marketId !== "forex") {
            throw new Error("Invalid account management status for this market");
        }
        payload.status = status;
    } else if (existing) {
        payload.status = existing.status;
    } else {
        payload.status = "PENDING";
    }

    if (body.reviewNote !== undefined) {
        payload.reviewNote = String(body.reviewNote).trim();
    } else if (existing) {
        payload.reviewNote = existing.reviewNote;
    }

    return payload;
};

const uploadSignedForm = (file, marketId) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
        folder: `investrade/account-management/${marketId}`,
        resource_type: "auto",
        type: "authenticated",
        use_filename: false,
        unique_filename: true
    }, (error, result) => {
        if (error) return reject(error);
        if (!result?.public_id || !result.secure_url) {
            return reject(new Error("File upload did not return a secure URL"));
        }
        return resolve({
            url: result.secure_url,
            publicId: result.public_id,
            resourceType: result.resource_type,
            format: result.format || "",
            originalName: file.originalname,
            bytes: file.size
        });
    });
    stream.end(file.buffer);
});

const deleteSignedForm = async (signedForm) => {
    if (!signedForm?.publicId || !signedForm?.resourceType) return;
    await cloudinary.uploader.destroy(signedForm.publicId, {
        resource_type: signedForm.resourceType,
        type: "authenticated"
    });
};

const formatRequest = (request) => {
    const result = request.toJSON();
    result.hasSubmittedCredentials = Boolean(request.credentialsSubmittedAt);
    if (request.signedForm?.publicId && request.signedForm?.resourceType) {
        const downloadExpiresAt = Math.floor(Date.now() / 1000) + 24 * 60 * 60;
        result.signedForm = {
            url: cloudinary.utils.private_download_url(
                request.signedForm.publicId,
                request.signedForm.format || "",
                {
                    resource_type: request.signedForm.resourceType,
                    type: "authenticated",
                    expires_at: downloadExpiresAt
                }
            ),
            downloadUrl: cloudinary.utils.private_download_url(
                request.signedForm.publicId,
                request.signedForm.format || "",
                {
                    resource_type: request.signedForm.resourceType,
                    type: "authenticated",
                    attachment: true,
                    expires_at: downloadExpiresAt
                }
            ),
            originalName: request.signedForm.originalName,
            bytes: request.signedForm.bytes,
            format: request.signedForm.format
        };
    }
    return result;
};

const isBadRequest = (error) => (
    error.name === "ValidationError"
    || error.message.startsWith("marketId ")
    || error.message.startsWith("A valid ")
    || error.message.startsWith("accountNumber ")
    || error.message.startsWith("A signed agreement form")
    || error.message.startsWith("A valid MT5 ")
    || error.message.startsWith("Investor password ")
    || error.message.startsWith("A client message ")
    || error.message.startsWith("Credentials must be submitted")
    || error.message.startsWith("Terms ")
    || error.message.startsWith("Invalid account management status")
);

const findRequestById = (requestId) => (
    AccountManagement.findById(requestId).select(accountSelection)
);

export const createAccountManagement = async (req, res) => {
    let uploadedForm;
    try {
        const payload = getFields(req.body, null, req.params.marketId);
        if (!req.file) throw new Error("A signed agreement form is required");
        const trackingCode = createApplicationTrackingCode();
        uploadedForm = await uploadSignedForm(req.file, payload.marketId);

        const request = await AccountManagement.create({
            ...payload,
            trackingTokenHash: hashApplicationTrackingCode(trackingCode),
            signedForm: uploadedForm,
            status: "PENDING",
            reviewNote: ""
        });
        let trackingEmailSent = true;
        try {
            await sendAccountManagementTrackingEmail({
                email: request.email,
                name: request.fullName,
                trackingCode
            });
        } catch (emailError) {
            trackingEmailSent = false;
            console.error("Account management tracking email delivery failed:", emailError.message);
        }
        return res.status(201).json({
            success: true,
            message: "Account management request submitted successfully",
            trackingEmailSent,
            request: {
                id: request.id,
                marketId: request.marketId,
                formNumber: request.formNumber,
                status: request.status,
                requestedAt: request.createdAt
            },
            trackingCode
        });
    } catch (error) {
        if (uploadedForm) {
            try {
                await deleteSignedForm(uploadedForm);
            } catch (cleanupError) {
                console.error("Account management upload cleanup failed:", cleanupError.message);
            }
        }
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

const findTrackedRequest = async (body = {}, includeSignedForm = false) => {
    const email = String(body.trackingEmail ?? body.email ?? "").trim().toLowerCase();
    const trackingCode = String(body.trackingCode ?? "").trim().toUpperCase();
    if (!validateEmail(email) || !trackingCodePattern.test(trackingCode)) return null;
    const query = AccountManagement.findOne({
        email,
        trackingTokenHash: hashApplicationTrackingCode(trackingCode)
    });
    return includeSignedForm
        ? query.select("+signedForm.publicId +signedForm.resourceType")
        : query;
};

const formatTrackedRequest = (request) => ({
    marketId: request.marketId,
    market: request.market,
    fullName: request.fullName,
    email: request.email,
    phone: request.phone,
    accountNumber: request.accountNumber,
    formNumber: request.formNumber,
    signedFormName: request.signedForm?.originalName || "",
    status: request.status,
    reviewNote: request.reviewNote,
    requestedAt: request.createdAt,
    credentialsSubmittedAt: request.credentialsSubmittedAt
});

export const trackAccountManagementRequest = async (req, res) => {
    try {
        const request = await findTrackedRequest(req.body);
        if (!request) {
            return res.status(404).json({
                success: false,
                message: "We couldn't find an application with that email and tracking code."
            });
        }
        return res.status(200).json({ success: true, request: formatTrackedRequest(request) });
    } catch (error) {
        console.error("Unable to track account management request:", error.message);
        return res.status(500).json({
            success: false,
            message: "Application tracking is temporarily unavailable."
        });
    }
};

export const updateTrackedAccountManagementRequest = async (req, res) => {
    let uploadedForm;
    try {
        const request = await findTrackedRequest(req.body, true);
        if (!request) {
            return res.status(404).json({
                success: false,
                message: "We couldn't find an application with that email and tracking code."
            });
        }
        if (!clientEditableStatuses.includes(request.status)) {
            return res.status(409).json({
                success: false,
                message: "This application can no longer be edited. Please contact support if you need help."
            });
        }
        if (!req.file) throw new Error("A signed agreement form is required when editing your request");
        if (req.file.mimetype === "application/pdf"
            && !req.file.buffer.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
            throw new Error("A valid signed agreement PDF is required");
        }

        const payload = getFields({
            fullName: req.body.fullName,
            email: req.body.email,
            phone: req.body.phone,
            accountNumber: req.body.accountNumber,
            marketId: request.marketId,
            formNumber: request.formNumber || req.body.formNumber,
            termsAccepted: true
        }, request, request.marketId);
        const previousForm = request.signedForm;
        uploadedForm = await uploadSignedForm(req.file, request.marketId);

        const changes = {
            ...payload,
            signedForm: uploadedForm,
            status: "PENDING",
            reviewNote: "",
            credentialAccountNumber: "",
            investorPasswordCiphertext: "",
            investorPasswordIv: "",
            investorPasswordAuthTag: "",
            credentialsSubmittedAt: null
        };
        const updateResult = await AccountManagement.updateOne(
            { _id: request._id, status: { $in: clientEditableStatuses } },
            { $set: changes },
            { runValidators: true }
        );
        if (updateResult.matchedCount === 0) {
            const stateChangedError = new Error("This application can no longer be edited. Please contact support if you need help.");
            stateChangedError.code = "ACCOUNT_MANAGEMENT_REQUEST_FINALIZED";
            throw stateChangedError;
        }
        Object.assign(request, changes);
        uploadedForm = null;

        try {
            await deleteSignedForm(previousForm);
        } catch (cleanupError) {
            console.error("Previous client account management form cleanup failed:", cleanupError.message);
            return res.status(500).json({
                success: false,
                message: "Request updated, but the previous signed form could not be deleted"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Your account management request was updated and returned to review.",
            request: formatTrackedRequest(request)
        });
    } catch (error) {
        if (uploadedForm) {
            try {
                await deleteSignedForm(uploadedForm);
            } catch (cleanupError) {
                console.error("Client account management replacement upload cleanup failed:", cleanupError.message);
            }
        }
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        if (error.code === "ACCOUNT_MANAGEMENT_REQUEST_FINALIZED") {
            return res.status(409).json({ success: false, message: error.message });
        }
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const deleteTrackedAccountManagementRequest = async (req, res) => {
    try {
        const request = await findTrackedRequest(req.body, true);
        if (!request) {
            return res.status(404).json({
                success: false,
                message: "We couldn't find an application with that email and tracking code."
            });
        }
        if (!clientEditableStatuses.includes(request.status)) {
            return res.status(409).json({
                success: false,
                message: "This application can no longer be deleted. Please contact support if you need help."
            });
        }

        const deletion = await AccountManagement.deleteOne({
            _id: request._id,
            status: { $in: clientEditableStatuses }
        });
        if (deletion.deletedCount === 0) {
            return res.status(409).json({
                success: false,
                message: "This application can no longer be deleted. Please contact support if you need help."
            });
        }

        const signedForm = request.signedForm;
        try {
            await deleteSignedForm(signedForm);
        } catch (cleanupError) {
            console.error("Deleted client account management form cleanup failed:", cleanupError.message);
            return res.status(500).json({
                success: false,
                message: "Request deleted, but its signed form could not be deleted"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Your account management request was deleted."
        });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        console.error("Unable to delete tracked account management request:", error.message);
        return res.status(500).json({
            success: false,
            message: "Your account management request could not be deleted."
        });
    }
};

export const submitAccountManagementCredentials = async (req, res) => {
    try {
        const request = await findTrackedRequest(req.body);
        if (!request) {
            return res.status(404).json({
                success: false,
                message: "We couldn't find an application with that email and tracking code."
            });
        }
        if (request.marketId !== "forex" || request.status !== "CREDENTIALS_REQUIRED") {
            return res.status(409).json({
                success: false,
                message: "Credentials are not currently being requested for this application."
            });
        }

        const mt5LoginId = String(req.body.mt5LoginId ?? "").trim();
        const investorPassword = String(req.body.investorPassword ?? "");
        if (!mt5LoginId || mt5LoginId.length > 64) {
            throw new Error("A valid MT5 account ID is required");
        }
        if (!investorPassword || investorPassword.length > 256) {
            throw new Error("Investor password must be between 1 and 256 characters");
        }

        const encryptedPassword = encryptInvestorPassword(investorPassword);
        request.credentialAccountNumber = mt5LoginId;
        request.investorPasswordCiphertext = encryptedPassword.ciphertext;
        request.investorPasswordIv = encryptedPassword.iv;
        request.investorPasswordAuthTag = encryptedPassword.authTag;
        request.credentialsSubmittedAt = new Date();
        request.status = "CREDENTIALS_SUBMITTED";
        request.reviewNote = "";
        await request.save();

        return res.status(200).json({
            success: true,
            message: "Read-only credentials submitted securely.",
            request: formatTrackedRequest(request)
        });
    } catch (error) {
        if (error.code === "ACCOUNT_CREDENTIALS_ENCRYPTION_KEY_INVALID") {
            return res.status(503).json({ success: false, message: secureCredentialSetupMessage });
        }
        if (isBadRequest(error)) {
            return res.status(400).json({ success: false, message: error.message });
        }
        console.error("Unable to save account management credentials:", error.message);
        return res.status(500).json({
            success: false,
            message: "The read-only credentials could not be saved securely."
        });
    }
};

export const listAccountManagementRequests = async (req, res) => {
    try {
        const filter = {};
        if (req.query.marketId) {
            const marketId = String(req.query.marketId).trim().toLowerCase();
            if (!marketNames[marketId]) {
                return res.status(400).json({ success: false, message: "Invalid account management marketId" });
            }
            filter.marketId = marketId;
        }
        if (req.query.status) {
            const status = String(req.query.status).trim().toUpperCase();
            if (!statuses.includes(status)) {
                return res.status(400).json({ success: false, message: "Invalid account management status" });
            }
            filter.status = status;
        }
        if (req.query.search) {
            const search = String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            if (search) {
                filter.$or = [
                    { fullName: new RegExp(search, "i") },
                    { email: new RegExp(search, "i") },
                    { phone: new RegExp(search, "i") },
                    { accountNumber: new RegExp(search, "i") },
                    { formNumber: new RegExp(search, "i") }
                ];
            }
        }

        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
        const [requests, total] = await Promise.all([
            AccountManagement.find(filter)
                .select(accountSelection)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            AccountManagement.countDocuments(filter)
        ]);
        return res.status(200).json({
            success: true,
            count: requests.length,
            total,
            page,
            pages: Math.ceil(total / limit),
            requests: requests.map(formatRequest)
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getAccountManagementRequest = async (req, res) => {
    try {
        const request = await findRequestById(req.params.requestId);
        if (!request) {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        return res.status(200).json({ success: true, request: formatRequest(request) });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getAccountManagementSignedForm = async (req, res) => {
    try {
        const request = await findRequestById(req.params.requestId);
        if (!request) {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        if (!request.signedForm?.publicId || !request.signedForm?.resourceType) {
            return res.status(404).json({ success: false, message: "Signed agreement is not available" });
        }

        const downloadUrl = cloudinary.utils.private_download_url(
            request.signedForm.publicId,
            request.signedForm.format || "",
            {
                resource_type: request.signedForm.resourceType,
                type: "authenticated",
                attachment: req.query.download === "1",
                expires_at: Math.floor(Date.now() / 1000) + 60 * 60
            }
        );
        const fileResponse = await fetch(downloadUrl);
        if (!fileResponse.ok || !fileResponse.body) {
            console.error("Cloudinary rejected a signed account management form download:", fileResponse.status);
            return res.status(502).json({ success: false, message: "The signed agreement could not be retrieved. Please retry or contact support." });
        }

        const contentLength = Number(fileResponse.headers.get("content-length"));
        if (Number.isFinite(contentLength) && contentLength > maxSignedFormBytes) {
            return res.status(502).json({ success: false, message: "The signed agreement exceeds the allowed file size." });
        }

        const fileBytes = Buffer.from(await fileResponse.arrayBuffer());
        const contentType = fileResponse.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
        if (fileBytes.length > maxSignedFormBytes
            || (contentType !== "application/pdf" && !contentType?.startsWith("image/"))
            || (contentType === "application/pdf" && !fileBytes.subarray(0, 5).equals(Buffer.from("%PDF-")))) {
            console.error("Cloudinary returned an invalid account management form file.", {
                contentType,
                byteLength: fileBytes.length
            });
            return res.status(502).json({ success: false, message: "The signed agreement file is invalid or unavailable. Please contact support." });
        }

        const requestedDownload = req.query.download === "1";
        const extension = String(request.signedForm.format || (contentType === "application/pdf" ? "pdf" : "img"))
            .replace(/[^a-z0-9]/gi, "")
            .slice(0, 8)
            .toLowerCase() || "file";
        res.setHeader("Content-Type", contentType);
        res.setHeader(
            "Content-Disposition",
            `${requestedDownload ? "attachment" : "inline"}; filename="account-management-agreement.${extension}"`
        );
        res.setHeader("Content-Length", fileBytes.length);
        res.setHeader("Cache-Control", "private, no-store, max-age=0");
        res.setHeader("X-Content-Type-Options", "nosniff");
        return res.status(200).send(fileBytes);
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        console.error("Unable to deliver signed account management form:", error.message);
        return res.status(502).json({ success: false, message: "The signed agreement could not be retrieved. Please retry or contact support." });
    }
};

export const getAccountManagementCredentials = async (req, res) => {
    try {
        const request = await AccountManagement.findById(req.params.requestId)
            .select(`${accountSelection} +investorPasswordCiphertext +investorPasswordIv +investorPasswordAuthTag`);
        if (!request) {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        if (!request.credentialsSubmittedAt
            || !request.investorPasswordCiphertext
            || !request.investorPasswordIv
            || !request.investorPasswordAuthTag) {
            return res.status(404).json({ success: false, message: "No credentials are available for this request" });
        }

        return res.status(200).json({
            success: true,
            credentials: {
                mt5LoginId: request.credentialAccountNumber,
                investorPassword: decryptInvestorPassword({
                    ciphertext: request.investorPasswordCiphertext,
                    iv: request.investorPasswordIv,
                    authTag: request.investorPasswordAuthTag
                }),
                submittedAt: request.credentialsSubmittedAt
            }
        });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        if (error.code === "ACCOUNT_CREDENTIALS_ENCRYPTION_KEY_INVALID") {
            return res.status(503).json({ success: false, message: secureCredentialSetupMessage });
        }
        console.error("Unable to retrieve account management credentials:", error.message);
        return res.status(500).json({
            success: false,
            message: "Read-only credentials could not be retrieved."
        });
    }
};

export const updateAccountManagementRequest = async (req, res) => {
    let uploadedForm;
    try {
        const request = await findRequestById(req.params.requestId);
        if (!request) {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }

        const previousForm = request.signedForm;
        const payload = getFields(req.body, request);
        if (payload.status === "CREDENTIALS_SUBMITTED" && !request.credentialsSubmittedAt) {
            throw new Error("Credentials must be submitted by the client before this status is selected");
        }
        const notifyClient = req.body.notifyClient === true;
        if (notifyClient && !payload.reviewNote) {
            throw new Error("A client message is required");
        }
        if (req.file) uploadedForm = await uploadSignedForm(req.file, payload.marketId);

        Object.assign(request, payload);
        if (payload.status === "CREDENTIALS_REQUIRED") {
            request.credentialAccountNumber = "";
            request.investorPasswordCiphertext = "";
            request.investorPasswordIv = "";
            request.investorPasswordAuthTag = "";
            request.credentialsSubmittedAt = null;
        }
        if (uploadedForm) request.signedForm = uploadedForm;
        await request.save();

        if (uploadedForm) {
            try {
                await deleteSignedForm(previousForm);
            } catch (cleanupError) {
                console.error("Previous account management form cleanup failed:", cleanupError.message);
                return res.status(500).json({
                    success: false,
                    message: "Request updated, but the previous signed form could not be deleted"
                });
            }
        }

        let notificationSent;
        if (notifyClient) {
            try {
                await sendAccountManagementClientMessageEmail({
                    email: request.email,
                    name: request.fullName,
                    status: request.status,
                    message: payload.reviewNote
                });
                notificationSent = true;
            } catch (emailError) {
                notificationSent = false;
                console.error("Account management client message email delivery failed:", emailError.message);
            }
        }

        return res.status(200).json({
            success: true,
            message: notificationSent === false
                ? "Request updated, but the client email could not be delivered"
                : "Account management request updated successfully",
            notificationSent,
            request: formatRequest(request)
        });
    } catch (error) {
        if (uploadedForm) {
            try {
                await deleteSignedForm(uploadedForm);
            } catch (cleanupError) {
                console.error("Account management replacement upload cleanup failed:", cleanupError.message);
            }
        }
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const getStandardAccountManagementAgreement = async (_req, res) => {
    try {
        const downloadUrl = cloudinary.utils.private_download_url(
            standardAgreement.publicId,
            standardAgreement.format,
            {
                resource_type: standardAgreement.resourceType,
                type: "authenticated",
                expires_at: Math.floor(Date.now() / 1000) + 60 * 60
            }
        );
        const fileResponse = await fetch(downloadUrl);
        if (!fileResponse.ok || !fileResponse.body) {
            console.error("Cloudinary rejected the standard account management agreement download:", fileResponse.status);
            return res.status(502).json({
                success: false,
                message: "The standard agreement could not be retrieved. Please retry or contact support."
            });
        }

        const contentLength = Number(fileResponse.headers.get("content-length"));
        if (Number.isFinite(contentLength) && contentLength > maxStandardAgreementBytes) {
            return res.status(502).json({ success: false, message: "The standard agreement exceeds the allowed file size." });
        }

        const fileBytes = Buffer.from(await fileResponse.arrayBuffer());
        const contentType = fileResponse.headers.get("content-type")?.split(";")[0].trim().toLowerCase();
        if (fileBytes.length > maxStandardAgreementBytes
            || contentType !== "application/pdf"
            || !fileBytes.subarray(0, 5).equals(Buffer.from("%PDF-"))) {
            console.error("Cloudinary returned an invalid standard account management agreement.", {
                contentType,
                byteLength: fileBytes.length
            });
            return res.status(502).json({
                success: false,
                message: "The standard agreement file is invalid or unavailable. Please contact support."
            });
        }

        res.setHeader("Content-Type", "application/pdf");
        res.setHeader("Content-Disposition", 'inline; filename="forex-account-management-agreement.pdf"');
        res.setHeader("Content-Length", fileBytes.length);
        res.setHeader("X-Content-Type-Options", "nosniff");
        res.setHeader("Cache-Control", "private, max-age=3600");
        return res.status(200).send(fileBytes);
    } catch (error) {
        console.error("Unable to retrieve the standard account management agreement:", error);
        return res.status(502).json({
            success: false,
            message: "The standard agreement could not be retrieved. Please retry or contact support."
        });
    }
};

export const deleteAccountManagementRequest = async (req, res) => {
    try {
        const request = await findRequestById(req.params.requestId);
        if (!request) {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }

        await request.deleteOne();
        try {
            await deleteSignedForm(request.signedForm);
        } catch (cleanupError) {
            console.error("Deleted account management form cleanup failed:", cleanupError.message);
            return res.status(500).json({
                success: false,
                message: "Request deleted, but its signed form could not be deleted"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Account management request deleted successfully"
        });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account management request not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};