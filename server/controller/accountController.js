import { createHash, randomBytes } from "node:crypto";
import cloudinary from "../config/cloudinary.js";
import Account from "../model/Account.js";

const FOREX_COMPLETION_TOKEN_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const marketNames = {
    psx: "Pakistan Stock Exchange (PSX)",
    pmex: "PMEX (Pakistan Mercantile Exchange)",
    forex: "FOREX MARKETS"
};
const accountTypes = {
    psx: ["PSX Saahulat", "PSX Normal / Standard"],
    pmex: ["PMEX trading account"],
    forex: ["Forex trading account"]
};
const statuses = ["PENDING", "REVIEWING", "APPROVED", "REJECTED"];
const occupationOptions = {
    student: "Student",
    unemployed: "Unemployed",
    household: "Household / Homemaker",
    employed: "Salaried Employed",
    businessman: "Business Owner"
};
const documentLabels = {
    applicantNicFront: "Applicant CNIC (Front Side)",
    applicantNicBack: "Applicant CNIC (Back Side)",
    nomineeNicFront: "Nominee CNIC (Front Side)",
    nomineeNicBack: "Nominee CNIC (Back Side)",
    ibanChequeProof: "IBAN Cheque Copy / Maintenance Certificate",
    signatureProof: "Signature Proof (Blank & Plane Paper)",
    incomeProof: "Income / Pocket Money Proof Image",
    bankStatement: "Current 6 Months Bank Statement",
    fbr114Statement: "FBR Form 114 Tax Return Statement",
    depositSlip: "Initial Deposit Slip",
    exnessScreenshot: "Exness Account Screenshot"
};
const requiredPsxDocuments = [
    "applicantNicFront", "applicantNicBack", "nomineeNicFront", "nomineeNicBack",
    "ibanChequeProof", "signatureProof", "depositSlip"
];
const applicantFieldLabels = {
    fullName: "Full name",
    cnic: "CNIC",
    mobileNumber: "Mobile",
    email: "Email",
    ibanNumber: "Bank IBAN",
    occupation: "Occupation"
};
const nomineeFieldLabels = {
    nomineeRelation: "Relationship with nominee",
    nomineeName: "Full name",
    nomineeCnic: "CNIC",
    nomineeDateOfBirth: "Date of birth",
    nomineePhone: "Phone",
    nomineeEmail: "Email"
};
const nomineeRelations = new Set([
    "Father",
    "Mother",
    "Brother",
    "Sister",
    "Spouse",
    "Son",
    "Daughter",
    "Grandfather",
    "Grandmother",
    "Paternal Uncle (Chacha / Taya)",
    "Maternal Uncle (Mamu)",
    "Paternal Aunt (Phuppo)",
    "Maternal Aunt (Khala)",
    "Cousin",
    "Legal Guardian",
    "Friend",
    "Other"
]);

const parseObject = (value, fieldName) => {
    if (value === undefined || value === null || value === "") return {};
    const parsed = typeof value === "string"
        ? (() => {
            try {
                return JSON.parse(value);
            } catch {
                throw new Error(`${fieldName} must contain valid JSON`);
            }
        })()
        : value;
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        throw new Error(`${fieldName} must be a JSON object`);
    }
    return parsed;
};

const parseArray = (value, fieldName) => {
    if (value === undefined || value === null || value === "") return [];
    const parsed = typeof value === "string"
        ? (() => {
            try {
                return JSON.parse(value);
            } catch {
                throw new Error(`${fieldName} must contain valid JSON`);
            }
        })()
        : value;
    if (!Array.isArray(parsed)) throw new Error(`${fieldName} must be a JSON array`);
    return parsed;
};

const normalizeSelectedOccupations = (value) => {
    const selections = parseArray(value, "selectedOccupations");
    const seen = new Set();
    return selections.map((selection) => {
        const id = typeof selection === "string"
            ? selection
            : String(selection?.id || selection?.optionId || "");
        if (!occupationOptions[id]) {
            throw new Error(`Invalid selected occupation: ${id || "empty value"}`);
        }
        if (seen.has(id)) return null;
        seen.add(id);
        return { id, label: occupationOptions[id] };
    }).filter(Boolean);
};

const valueFrom = (source, key) => {
    if (source[key] !== undefined) return source[key];
    const label = applicantFieldLabels[key] || nomineeFieldLabels[key];
    return label ? source[label] : undefined;
};

const makeSection = (responses, keys) => Object.fromEntries(
    keys.map((key) => [applicantFieldLabels[key] || nomineeFieldLabels[key], valueFrom(responses, key)])
        .filter(([, value]) => value !== undefined && value !== "")
);

const getApplicationData = (body, existing = null) => {
    const responses = {
        ...(existing?.formResponses || {}),
        ...parseObject(body.formResponses, "formResponses")
    };
    const providedDetails = parseObject(body.details, "details");
    const applicant = parseObject(
        providedDetails.applicant || body.applicant || existing?.details?.applicant,
        "applicant"
    );
    const nominee = parseObject(
        providedDetails.nominee || body.nominee || existing?.details?.nominee,
        "nominee"
    );
    const normalizedResponses = { ...responses };
    const formKeys = [
        ...Object.keys(applicantFieldLabels),
        ...Object.keys(nomineeFieldLabels)
    ];

    for (const key of formKeys) {
        if (normalizedResponses[key] === undefined) {
            const value = valueFrom(key.startsWith("nominee") ? nominee : applicant, key);
            if (value !== undefined) normalizedResponses[key] = value;
        }
        if (normalizedResponses[key] === undefined && body[key] !== undefined) {
            normalizedResponses[key] = body[key];
        }
    }

    const details = {
        ...(existing?.details || {}),
        ...providedDetails,
        applicant: { ...makeSection(normalizedResponses, Object.keys(applicantFieldLabels)), ...applicant },
        nominee: { ...makeSection(normalizedResponses, Object.keys(nomineeFieldLabels)), ...nominee }
    };
    return {
        details,
        formResponses: normalizedResponses,
        fullName: normalizedResponses.fullName,
        email: normalizedResponses.email,
        phone: normalizedResponses.mobileNumber || normalizedResponses.phone,
        message: normalizedResponses.message,
        occupation: normalizedResponses.occupation
    };
};

const validateEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const validateApplication = ({ marketId, accountType, fullName, email, phone, formResponses, files }) => {
    if (!marketNames[marketId]) throw new Error("marketId must be psx, pmex, or forex");
    if (!accountTypes[marketId].includes(accountType)) {
        throw new Error(`Invalid accountType for ${marketId}`);
    }
    if (!fullName || fullName.length < 2) throw new Error("A valid fullName is required");
    if (!email || !validateEmail(email)) throw new Error("A valid email is required");
    if (!phone || phone.length < 7) throw new Error("A valid phone number is required");

    if (marketId !== "psx") return;
    const requiredFields = [
        "fullName", "cnic", "mobileNumber", "email", "ibanNumber",
        "nomineeRelation", "nomineeName", "nomineeCnic", "nomineeDateOfBirth", "nomineePhone", "nomineeEmail"
    ];
    for (const key of requiredFields) {
        if (!String(formResponses[key] || "").trim()) {
            throw new Error(`Missing required PSX application field: ${key}`);
        }
    }
    if (!nomineeRelations.has(String(formResponses.nomineeRelation || "").trim())) {
        throw new Error("Invalid nomineeRelation. Select a valid nominee relationship");
    }
    if (accountType === "PSX Normal / Standard" && !String(formResponses.occupation || "").trim()) {
        throw new Error("Occupation is required for a PSX Normal / Standard account");
    }

    const requiredDocuments = [...requiredPsxDocuments];
    if (accountType === "PSX Saahulat") requiredDocuments.push("incomeProof");
    if (accountType === "PSX Normal / Standard") {
        requiredDocuments.push("bankStatement");
        if (formResponses.occupation === "Business / Owner") requiredDocuments.push("fbr114Statement");
    }
    for (const key of requiredDocuments) {
        if (!files[key]?.[0]) throw new Error(`Missing required PSX document: ${key}`);
    }
};

const uploadDocument = (file, key, marketId) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
        folder: `investrade/accounts/${marketId}`,
        resource_type: "auto",
        type: "authenticated",
        use_filename: false,
        unique_filename: true
    }, (error, result) => {
        if (error) return reject(error);
        return resolve({
            key,
            label: documentLabels[key] || key,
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

const uploadDocuments = async (files, marketId) => {
    const uploaded = [];
    try {
        for (const [key, entries] of Object.entries(files)) {
            for (const file of entries) uploaded.push(await uploadDocument(file, key, marketId));
        }
        return uploaded;
    } catch (error) {
        await cleanupCloudinaryAssets(uploaded);
        throw error;
    }
};

const cleanupCloudinaryAssets = async (documents) => {
    const outcomes = await Promise.allSettled(documents
        .filter((document) => document.publicId && document.resourceType)
        .map((document) => cloudinary.uploader.destroy(document.publicId, {
            resource_type: document.resourceType,
            type: "authenticated"
        })));
    const failures = outcomes.filter((outcome) => outcome.status === "rejected");
    failures.forEach((failure) => console.error("Cloudinary account document cleanup failed:", failure.reason));
    return failures;
};

const accountSelection = "+documents.publicId +documents.resourceType";

const formatAccount = (account) => {
    const result = account.toJSON();
    result.documents = account.documents.map((document) => ({
        key: document.key,
        label: document.label,
        url: cloudinary.url(document.publicId, {
            resource_type: document.resourceType,
            type: "authenticated",
            secure: true,
            sign_url: true,
            format: document.format || undefined
        }),
        format: document.format,
        originalName: document.originalName,
        bytes: document.bytes
    }));
    return result;
};

const hashForexCompletionToken = (token) => createHash("sha256").update(token).digest("hex");

const getForexAccountFromCompletionToken = async (req) => {
    const token = String(req.get("x-forex-completion-token") || "").trim();
    if (!/^[a-f0-9]{64}$/i.test(token)) return null;

    return Account.findOne({
        _id: req.params.accountId,
        marketId: "forex",
        status: "PENDING",
        mt5LoginId: "",
        completionTokenHash: hashForexCompletionToken(token),
        completionTokenExpiresAt: { $gt: new Date() }
    }).select(`${accountSelection} +completionTokenHash +completionTokenExpiresAt`);
};

const getFiles = (req) => req.files || {};

const getRequestFields = (body, existing = null) => {
    const marketId = body.marketId ?? existing?.marketId;
    const accountType = body.accountType ?? existing?.accountType;
    const fullName = String(body.fullName ?? existing?.fullName ?? "").trim();
    const email = String(body.email ?? existing?.email ?? "").trim().toLowerCase();
    const phone = String(body.phone ?? existing?.phone ?? "").trim();
    const occupation = String(body.occupation ?? existing?.occupation ?? "").trim();
    const message = String(body.message ?? existing?.message ?? "").trim();
    const source = String(body.source ?? existing?.source ?? "Account opening page").trim();
    const status = String(body.status ?? existing?.status ?? "PENDING").toUpperCase();
    const applicationData = getApplicationData(body, existing);
    const formResponses = { ...applicationData.formResponses };
    const selectedOccupationInput = body.selectedOccupations
        ?? formResponses.selectedOccupations
        ?? existing?.selectedOccupations?.map((selection) => selection.id)
        ?? [];
    const selectedOccupations = normalizeSelectedOccupations(selectedOccupationInput);
    formResponses.selectedOccupations = selectedOccupations.map((selection) => selection.id);
    if (body.fullName !== undefined) formResponses.fullName = fullName;
    if (body.email !== undefined) formResponses.email = email;
    if (body.phone !== undefined) {
        formResponses[marketId === "psx" ? "mobileNumber" : "phone"] = phone;
    }
    if (body.occupation !== undefined) formResponses.occupation = occupation;
    const details = {
        ...applicationData.details,
        applicant: {
            ...applicationData.details.applicant,
            "Selected occupations": selectedOccupations.map((selection) => selection.label).join(", ")
        }
    };
    for (const [bodyField, responseField] of [
        ["fullName", "fullName"],
        ["email", "email"],
        ["phone", marketId === "psx" ? "mobileNumber" : "phone"],
        ["occupation", "occupation"]
    ]) {
        if (body[bodyField] !== undefined) {
            const label = applicantFieldLabels[responseField] || responseField;
            details.applicant[label] = formResponses[responseField];
        }
    }
    return {
        marketId,
        market: marketNames[marketId],
        accountType,
        fullName: fullName || String(applicationData.fullName || ""),
        email: email || String(applicationData.email || "").toLowerCase(),
        phone: phone || String(applicationData.phone || ""),
        occupation: occupation || String(applicationData.occupation || ""),
        selectedOccupations,
        message: message || String(applicationData.message || ""),
        source,
        status,
        details,
        formResponses
    };
};

const isBadRequest = (error) => (
    error.name === "ValidationError"
    || error.message.startsWith("marketId ")
    || error.message.startsWith("Invalid accountType")
    || error.message.startsWith("A valid ")
    || error.message.startsWith("Missing required")
    || error.message.startsWith("Missing PSX")
    || error.message.startsWith("Invalid nomineeRelation")
    || error.message.startsWith("Occupation is required")
    || error.message.startsWith("selectedOccupations ")
    || error.message.startsWith("Invalid selected occupation")
    || error.message.startsWith("formResponses ")
    || error.message.startsWith("details ")
    || error.message.startsWith("applicant ")
    || error.message.startsWith("nominee ")
);

export const listAccounts = async (req, res) => {
    try {
        const filter = {};
        if (req.query.marketId) {
            if (!marketNames[req.query.marketId]) {
                return res.status(400).json({ success: false, message: "Invalid account marketId" });
            }
            filter.marketId = req.query.marketId;
        }
        if (req.query.status) {
            const status = String(req.query.status).toUpperCase();
            if (!statuses.includes(status)) {
                return res.status(400).json({ success: false, message: "Invalid account request status" });
            }
            filter.status = status;
        }
        if (req.query.search) {
            const escapedSearch = String(req.query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            if (escapedSearch) {
                filter.$or = [
                    { fullName: new RegExp(escapedSearch, "i") },
                    { email: new RegExp(escapedSearch, "i") },
                    { phone: new RegExp(escapedSearch, "i") },
                    { userId: new RegExp(escapedSearch, "i") },
                    { mt5LoginId: new RegExp(escapedSearch, "i") }
                ];
            }
        }

        const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
        const [accounts, total] = await Promise.all([
            Account.find(filter)
                .select(accountSelection)
                .sort({ createdAt: -1 })
                .skip((page - 1) * limit)
                .limit(limit),
            Account.countDocuments(filter)
        ]);
        return res.status(200).json({
            success: true,
            count: accounts.length,
            total,
            page,
            pages: Math.ceil(total / limit),
            accounts: accounts.map(formatAccount)
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getAccountById = async (req, res) => {
    try {
        const account = await Account.findById(req.params.accountId).select(accountSelection);
        if (!account) return res.status(404).json({ success: false, message: "Account request not found" });
        return res.status(200).json({ success: true, account: formatAccount(account) });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account request not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const createAccount = async (req, res) => {
    let uploadedDocuments = [];
    try {
        if (req.body.marketId === "forex") {
            return res.status(400).json({
                success: false,
                message: "Forex requests must be submitted through the authenticated Forex registration flow"
            });
        }
        const payload = getRequestFields(req.body);
        const files = getFiles(req);
        validateApplication({ ...payload, files });
        uploadedDocuments = await uploadDocuments(files, payload.marketId);
        payload.documents = uploadedDocuments;
        payload.details.documents = uploadedDocuments.map((document) => ({
            label: document.label,
            status: "Uploaded"
        }));
        payload.status = "PENDING";

        const account = await Account.create(payload);
        return res.status(201).json({
            success: true,
            message: "Account request submitted successfully",
            account: {
                id: account.id,
                marketId: account.marketId,
                accountType: account.accountType,
                selectedOccupations: account.selectedOccupations,
                status: account.status,
                requestedAt: account.createdAt
            }
        });
    } catch (error) {
        if (uploadedDocuments.length) await cleanupCloudinaryAssets(uploadedDocuments);
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const createForexAccount = async (req, res) => {
    try {
        const fullName = String(req.body.fullName || "").trim();
        const email = String(req.body.email || "").trim().toLowerCase();
        const phone = String(req.body.phone || "").trim();
        const message = String(req.body.message || "").trim();
        const formResponses = parseObject(req.body.formResponses, "formResponses");

        if (fullName.length < 2) throw new Error("A valid fullName is required");
        if (!validateEmail(email)) throw new Error("A valid email is required");
        if (phone.length < 7) throw new Error("A valid phone number is required");

        const completionToken = randomBytes(32).toString("hex");
        const account = await Account.create({
            userId: String(req.user._id),
            marketId: "forex",
            market: marketNames.forex,
            accountType: accountTypes.forex[0],
            fullName,
            email,
            phone,
            message,
            source: "Account opening page",
            status: "PENDING",
            formResponses: { ...formResponses, fullName, email, phone, message },
            completionTokenHash: hashForexCompletionToken(completionToken),
            completionTokenExpiresAt: new Date(Date.now() + FOREX_COMPLETION_TOKEN_TTL_MS)
        });

        return res.status(201).json({
            success: true,
            message: "Forex registration started successfully",
            account: {
                id: account.id,
                marketId: account.marketId,
                status: account.status,
                requestedAt: account.createdAt
            },
            completionToken
        });
    } catch (error) {
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const listMyForexAccounts = async (req, res) => {
    try {
        const accounts = await Account.find({
            userId: String(req.user._id),
            marketId: "forex"
        })
            .select(accountSelection)
            .sort({ createdAt: -1 });
        return res.status(200).json({
            success: true,
            count: accounts.length,
            accounts: accounts.map(formatAccount)
        });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getMyForexAccountById = async (req, res) => {
    try {
        const account = await Account.findOne({
            _id: req.params.accountId,
            userId: String(req.user._id),
            marketId: "forex"
        }).select(accountSelection);
        if (!account) return res.status(404).json({ success: false, message: "Forex account request not found" });
        return res.status(200).json({ success: true, account: formatAccount(account) });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Forex account request not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getForexAccountForCompletion = async (req, res) => {
    try {
        const account = await getForexAccountFromCompletionToken(req);
        if (!account) {
            return res.status(404).json({
                success: false,
                message: "Forex completion link is invalid, expired, or already used"
            });
        }
        return res.status(200).json({ success: true, account: formatAccount(account) });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Forex account request not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const completeForexAccount = async (req, res) => {
    let uploadedScreenshot;
    try {
        const account = await getForexAccountFromCompletionToken(req);
        if (!account) return res.status(404).json({ success: false, message: "Forex account request not found" });

        const mt5LoginId = String(req.body.mt5LoginId || "").trim();
        if (!/^\d{4,24}$/.test(mt5LoginId)) {
            return res.status(400).json({ success: false, message: "A valid MT5 Login ID is required" });
        }
        if (!req.file) {
            return res.status(400).json({ success: false, message: "An Exness account screenshot is required" });
        }

        uploadedScreenshot = await uploadDocument(req.file, "exnessScreenshot", "forex");
        const documents = [
            ...account.documents.filter((document) => document.key !== "exnessScreenshot"),
            uploadedScreenshot
        ];
        const details = {
            ...account.details,
            registration: { "MT5 Login ID": mt5LoginId },
            documents: documents.map((document) => ({
                label: document.label,
                status: "Uploaded"
            }))
        };
        const token = String(req.get("x-forex-completion-token") || "").trim();
        const updatedAccount = await Account.findOneAndUpdate(
            {
                _id: account._id,
                userId: account.userId,
                marketId: "forex",
                status: "PENDING",
                mt5LoginId: "",
                completionTokenHash: hashForexCompletionToken(token),
                completionTokenExpiresAt: { $gt: new Date() }
            },
            {
                $set: {
                    mt5LoginId,
                    documents,
                    details,
                    formResponses: { ...account.formResponses, mt5LoginId },
                    status: "REVIEWING",
                    source: "Forex account registration"
                },
                $unset: {
                    completionTokenHash: 1,
                    completionTokenExpiresAt: 1
                }
            },
            { new: true, runValidators: true }
        ).select(accountSelection);
        if (!updatedAccount) {
            const error = new Error("This Forex completion link has already been used or expired");
            error.status = 409;
            throw error;
        }

        return res.status(200).json({
            success: true,
            message: "Forex account request submitted for review",
            account: formatAccount(updatedAccount)
        });
    } catch (error) {
        if (uploadedScreenshot) await cleanupCloudinaryAssets([uploadedScreenshot]);
        if (error.status === 409) {
            return res.status(409).json({ success: false, message: error.message });
        }
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Forex account request not found" });
        }
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const deleteMyForexAccount = async (req, res) => {
    try {
        const account = await Account.findOne({
            _id: req.params.accountId,
            userId: String(req.user._id),
            marketId: "forex"
        }).select(accountSelection);
        if (!account) return res.status(404).json({ success: false, message: "Forex account request not found" });
        await account.deleteOne();

        const cleanupFailures = await cleanupCloudinaryAssets(account.documents);
        if (cleanupFailures.length) {
            return res.status(502).json({
                success: false,
                message: "Forex request was deleted, but its screenshot could not be removed from storage"
            });
        }
        return res.status(200).json({ success: true, message: "Forex account request deleted successfully" });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Forex account request not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const updateAccount = async (req, res) => {
    let uploadedDocuments = [];
    try {
        const account = await Account.findById(req.params.accountId).select(accountSelection);
        if (!account) return res.status(404).json({ success: false, message: "Account request not found" });
        if (req.body.marketId !== undefined && req.body.marketId !== account.marketId) {
            return res.status(400).json({ success: false, message: "An account request cannot be moved to another market" });
        }

        const payload = getRequestFields(req.body, account);
        const files = getFiles(req);
        if (req.body.status !== undefined && !statuses.includes(payload.status)) {
            return res.status(400).json({ success: false, message: "Invalid account request status" });
        }

        const hasApplicationEdits = Object.keys(req.body).some((key) => (
            ["marketId", "accountType", "fullName", "email", "phone", "occupation", "selectedOccupations", "message", "source", "details", "formResponses"].includes(key)
        )) || Object.keys(files).length > 0;
        if (hasApplicationEdits) validateApplication({ ...payload, files: { ...files, ...Object.fromEntries(account.documents.map((doc) => [doc.key, [{}]])) } });

        uploadedDocuments = await uploadDocuments(files, payload.marketId);
        const replacedKeys = new Set(uploadedDocuments.map((document) => document.key));
        const oldDocuments = account.documents.filter((document) => replacedKeys.has(document.key));
        payload.documents = [
            ...account.documents.filter((document) => !replacedKeys.has(document.key)),
            ...uploadedDocuments
        ];
        payload.details.documents = payload.documents.map((document) => ({
            label: document.label,
            status: "Uploaded"
        }));
        Object.assign(account, payload);
        await account.save();

        const cleanupFailures = await cleanupCloudinaryAssets(oldDocuments);
        if (cleanupFailures.length) {
            return res.status(502).json({
                success: false,
                message: "Account request updated, but one or more replaced documents could not be removed from Cloudinary"
            });
        }
        return res.status(200).json({ success: true, account: formatAccount(account) });
    } catch (error) {
        if (uploadedDocuments.length) await cleanupCloudinaryAssets(uploadedDocuments);
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account request not found" });
        }
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const deleteAccount = async (req, res) => {
    try {
        const account = await Account.findById(req.params.accountId).select(accountSelection);
        if (!account) return res.status(404).json({ success: false, message: "Account request not found" });
        await account.deleteOne();

        const cleanupFailures = await cleanupCloudinaryAssets(account.documents);
        if (cleanupFailures.length) {
            return res.status(502).json({
                success: false,
                message: "Account request was deleted, but one or more documents could not be removed from Cloudinary"
            });
        }
        return res.status(200).json({ success: true, message: "Account request deleted successfully" });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account request not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};