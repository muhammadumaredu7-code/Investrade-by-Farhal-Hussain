import { createHash, randomBytes } from "node:crypto";
import { Readable } from "node:stream";
import yazl from "yazl";
import cloudinary from "../config/cloudinary.js";
import Account from "../model/Account.js";
import AccountsOpenContent from "../model/systemAnalytics/accountsOpenModal.js";
import User from "../model/User.js";
import { matchesFileSignature } from "../services/fileValidation.js";
import {
    getConfiguredVerificationVideoUrl,
    isAllowedVerificationVideoUrl
} from "../services/verificationVideo.js";
import {
    isValidExnessPartnerCode,
    isValidExnessPartnerLink
} from "../services/exnessPartner.js";
import { notifyAdmins, notifyClient } from "../services/notifications.js";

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
const statuses = ["PENDING", "REVIEWING", "VERIFICATION_CDC", "VERIFICATION_NCCPL", "APPROVED", "REJECTED"];
const verificationStatuses = new Set(["VERIFICATION_CDC", "VERIFICATION_NCCPL"]);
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
const psxOccupations = new Set([
    "Student / Household",
    "Employee / Salaried",
    "Business / Owner"
]);

const isValidPakistanMobile = (value) => /^(?:03\d{9}|\+?923\d{9}|00923\d{9})$/.test(
    String(value || "").trim().replace(/[\s()-]/g, "")
);

const isValidPakistanIban = (value) => {
    const iban = String(value || "").replace(/\s/g, "").toUpperCase();
    if (!/^PK\d{2}[A-Z]{4}\d{16}$/.test(iban)) return false;
    const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`;
    let remainder = 0;
    for (const character of rearranged) {
        const digits = /[A-Z]/.test(character)
            ? String(character.charCodeAt(0) - 55)
            : character;
        for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
    }
    return remainder === 1;
};

const isValidDateOfBirth = (value) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(value || ""))) return false;
    const date = new Date(`${value}T00:00:00.000Z`);
    return !Number.isNaN(date.getTime())
        && date.toISOString().slice(0, 10) === value
        && date <= new Date(new Date().toISOString().slice(0, 10));
};

const validatePsxResponses = (formResponses) => {
    const fieldMaximumLengths = {
        fullName: 120,
        cnic: 15,
        mobileNumber: 18,
        email: 254,
        ibanNumber: 34,
        occupation: 80,
        nomineeRelation: 80,
        nomineeName: 120,
        nomineeCnic: 15,
        nomineeDateOfBirth: 10,
        nomineePhone: 18,
        nomineeEmail: 254
    };
    for (const [key, value] of Object.entries(formResponses)) {
        if (key === "selectedOccupations" && Array.isArray(value)) {
            if (value.length > 100 || value.some((occupation) => typeof occupation !== "string" || occupation.length > 100)) {
                throw new Error("selectedOccupations must contain at most 100 valid options");
            }
            continue;
        }
        if (
            typeof value !== "string"
            || value.length > (fieldMaximumLengths[key] || (key === "message" ? 5000 : 2000))
            || /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value)
        ) {
            throw new Error(`Invalid PSX application information: ${key}`);
        }
    }

    const cnicPattern = /^(?:\d{13}|\d{5}-\d{7}-\d)$/;
    if (!cnicPattern.test(formResponses.cnic || "")) {
        throw new Error("Enter a valid 13-digit applicant CNIC");
    }
    if (!isValidPakistanMobile(formResponses.mobileNumber)) {
        throw new Error("Enter a valid Pakistani applicant mobile number");
    }
    if (String(formResponses.email || "").length > 254 || !validateEmail(formResponses.email || "")) {
        throw new Error("Enter a valid applicant email address");
    }
    if (!isValidPakistanIban(formResponses.ibanNumber)) {
        throw new Error("Enter a valid Pakistani bank IBAN");
    }
    if (!cnicPattern.test(formResponses.nomineeCnic || "")) {
        throw new Error("Enter a valid 13-digit nominee CNIC");
    }
    if (!isValidPakistanMobile(formResponses.nomineePhone)) {
        throw new Error("Enter a valid Pakistani nominee mobile number");
    }
    if (String(formResponses.nomineeEmail || "").length > 254 || !validateEmail(formResponses.nomineeEmail || "")) {
        throw new Error("Enter a valid nominee email address");
    }
    if (!isValidDateOfBirth(formResponses.nomineeDateOfBirth)) {
        throw new Error("Enter a valid nominee date of birth that is not in the future");
    }
    if (formResponses.occupation && !psxOccupations.has(formResponses.occupation)) {
        throw new Error("Select a valid PSX occupation");
    }
};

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

const getDefaultVerificationVideoUrl = async (status) => {
    if (!verificationStatuses.has(status)) return "";
    const config = await AccountsOpenContent.findById("account-opening-page")
        .select("accountOpeningPage.verificationVideoUrls");
    return getConfiguredVerificationVideoUrl(config?.accountOpeningPage, status);
};

const validateReviewUpdate = (status, clientMessage, verificationVideoUrl) => {
    if (!statuses.includes(status)) throw new Error("Invalid account request status");
    if (clientMessage.length > 5000) throw new Error("Client message must be 5000 characters or fewer");
    if (verificationVideoUrl.length > 2048 || !isAllowedVerificationVideoUrl(verificationVideoUrl)) {
        throw new Error("Use a valid HTTPS YouTube or Google Drive video URL");
    }
    if (verificationStatuses.has(status) && !verificationVideoUrl) {
        throw new Error("A CDC/NCCPL verification video URL is required for this status");
    }
};

const validateApplication = ({ marketId, accountType, fullName, email, phone, formResponses, files }) => {
    if (!marketNames[marketId]) throw new Error("marketId must be psx, pmex, or forex");
    if (!accountTypes[marketId].includes(accountType)) {
        throw new Error(`Invalid accountType for ${marketId}`);
    }
    if (!fullName || fullName.length < 2) throw new Error("A valid fullName is required");
    if (!email || !validateEmail(email)) throw new Error("A valid email is required");
    if (!phone || phone.length < 7) throw new Error("A valid phone number is required");

    if (marketId !== "psx") return;
    if (fullName.length > 120 || !isValidPakistanMobile(phone)) {
        throw new Error("Enter a valid name and Pakistani mobile number");
    }
    if (!formResponses.nomineePhone && formResponses.nomineephone) {
        formResponses.nomineePhone = formResponses.nomineephone;
    }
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
    validatePsxResponses(formResponses);
    if (accountType === "PSX Normal / Standard" && !String(formResponses.occupation || "").trim()) {
        throw new Error("Occupation is required for a PSX Normal / Standard account");
    }

    const requiredDocuments = [...requiredPsxDocuments];
    if (accountType === "PSX Normal / Standard") {
        requiredDocuments.push("bankStatement");
        if (formResponses.occupation === "Business / Owner") requiredDocuments.push("fbr114Statement");
    }
    for (const key of requiredDocuments) {
        if (!files[key]?.[0]) throw new Error(`Missing required PSX document: ${key}`);
    }
};

const uploadDocument = (file, key, marketId) => new Promise((resolve, reject) => {
    if (!matchesFileSignature(file)) {
        reject(new Error(`Invalid document file: ${file.originalname || key}. Upload an unmodified JPG, PNG, WebP, GIF, or PDF.`));
        return;
    }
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
            format: document.format || undefined,
            urlAnalytics: false
        }),
        downloadUrl: cloudinary.utils.private_download_url(document.publicId, document.format || undefined, {
            resource_type: document.resourceType,
            type: "authenticated",
            attachment: getDocumentDownloadFilename(document),
            expires_at: Math.floor(Date.now() / 1000) + 24 * 60 * 60
        }),
        resourceType: document.resourceType,
        downloadFilename: getDocumentDownloadFilename(document),
        format: document.format,
        originalName: document.originalName,
        bytes: document.bytes
    }));
    return result;
};

const getDocumentDownloadFilename = (document) => {
    const extension = String(document.format || document.originalName.split(".").pop() || "bin")
        .toLowerCase()
        .replace(/[^a-z0-9]/g, "") || "bin";
    const name = String(document.label || document.key)
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/gi, "-")
        .replace(/^-|-$/g, "") || "account-document";
    return `${name}.${extension}`;
};

const getDocumentArchiveFilenames = (document, marketId) => {
    const originalFilename = getDocumentDownloadFilename(document);
    if (marketId !== "psx" || document.key !== "applicantNicBack") return [originalFilename];
    const extension = originalFilename.slice(originalFilename.lastIndexOf(".") + 1);
    return [
        originalFilename,
        `Mailing_Address_Proof.${extension}`,
        `Permenant_Address_Proof.${extension}`
    ];
};

const getSafeDownloadStem = (value) => String(value || "account-application")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 100) || "account-application";

const downloadAccountDocuments = async (req, res, findAccount) => {
    const remoteDocuments = [];
    try {
        const account = await findAccount();
        if (!account) return res.status(404).json({ success: false, message: "Account request not found" });
        if (!account.documents.length) {
            return res.status(404).json({ success: false, message: "This account request has no uploaded documents" });
        }

        for (const document of account.documents) {
            if (!document.publicId || !document.resourceType) {
                throw new Error(`Cloudinary details are missing for ${document.label || document.key}`);
            }
            const downloadUrl = cloudinary.utils.private_download_url(
                document.publicId,
                document.format || undefined,
                {
                    resource_type: document.resourceType,
                    type: "authenticated",
                    attachment: getDocumentDownloadFilename(document),
                    expires_at: Math.floor(Date.now() / 1000) + 60 * 60
                }
            );
            const response = await fetch(downloadUrl);
            if (!response.ok || !response.body) {
                throw new Error(`Cloudinary download failed for ${document.label || document.key} (HTTP ${response.status})`);
            }
            remoteDocuments.push({ document, body: response.body, archiveBodies: [response.body] });
        }

        const archive = new yazl.ZipFile();
        archive.on("error", (error) => {
            console.error("Account document archive failed:", error);
            if (res.headersSent) res.destroy(error);
            else res.status(502).json({ success: false, message: "The account documents could not be bundled." });
        });
        res.status(200);
        res.setHeader("Content-Type", "application/zip");
        res.setHeader(
            "Content-Disposition",
            `attachment; filename="${getSafeDownloadStem(`${account.marketId}-${account.fullName}`)}-documents.zip"`
        );
        archive.outputStream.pipe(res);
        for (const remoteDocument of remoteDocuments) {
            const { document, body } = remoteDocument;
            const filenames = getDocumentArchiveFilenames(document, account.marketId);
            if (filenames.length === 1) {
                archive.addReadStream(Readable.fromWeb(body), filenames[0]);
                continue;
            }

            const [originalBody, duplicateBodies] = body.tee();
            const [mailingAddressBody, permanentAddressBody] = duplicateBodies.tee();
            const archiveBodies = [originalBody, mailingAddressBody, permanentAddressBody];
            remoteDocument.archiveBodies = archiveBodies;
            archiveBodies.forEach((archiveBody, index) => {
                archive.addReadStream(Readable.fromWeb(archiveBody), filenames[index]);
            });
        }
        archive.end();
    } catch (error) {
        const cleanupResults = await Promise.allSettled(
            remoteDocuments.flatMap(({ archiveBodies }) => archiveBodies.map((body) => body.cancel()))
        );
        cleanupResults
            .filter((result) => result.status === "rejected")
            .forEach((result) => console.error("Unable to cancel a Cloudinary download stream:", result.reason));
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account request not found" });
        }
        console.error("Unable to create account document archive:", error);
        if (res.headersSent) return res.destroy(error);
        return res.status(502).json({ success: false, message: "The account documents could not be downloaded." });
    }
};

export const downloadAllAccountDocuments = async (req, res) => (
    downloadAccountDocuments(
        req,
        res,
        () => Account.findById(req.params.accountId).select(accountSelection)
    )
);

export const downloadMyReferralAccountDocuments = async (req, res) => (
    downloadAccountDocuments(
        req,
        res,
        () => Account.findOne({
            _id: req.params.accountId,
            referralUserId: String(req.user._id)
        }).select(accountSelection)
    )
);

export const updateMyReferralAccountReview = async (req, res) => {
    try {
        const supportedFields = new Set(["status", "clientMessage", "verificationVideoUrl"]);
        const unsupportedFields = Object.keys(req.body || {}).filter((field) => !supportedFields.has(field));
        if (unsupportedFields.length) {
            return res.status(400).json({
                success: false,
                message: "Only application status, client message, and verification video URL can be updated."
            });
        }

        const account = await Account.findOne({
            _id: req.params.accountId,
            referralUserId: String(req.user._id)
        }).select(accountSelection);
        if (!account) return res.status(404).json({ success: false, message: "Account request not found" });

        const status = req.body.status === undefined
            ? account.status
            : String(req.body.status).trim().toUpperCase();
        const clientMessage = String(req.body.clientMessage ?? account.clientMessage ?? "").trim();
        const configuredVideoUrl = req.body.verificationVideoUrl
            ? ""
            : await getDefaultVerificationVideoUrl(status);
        const verificationVideoUrl = String(
            req.body.verificationVideoUrl || configuredVideoUrl || account.verificationVideoUrl || ""
        ).trim();
        validateReviewUpdate(status, clientMessage, verificationVideoUrl);

        const previousStatus = account.status;
        const previousClientMessage = account.clientMessage;
        account.status = status;
        account.clientMessage = clientMessage;
        account.verificationVideoUrl = verificationVideoUrl;
        await account.save();
        if (status !== previousStatus || clientMessage !== previousClientMessage) {
            void notifyClient({
                email: account.email,
                type: "account-application-status",
                title: "Account application updated",
                message: clientMessage || `Your account application status is now ${status.toLowerCase().replaceAll("_", " ")}.`,
                href: "/dashboard"
            });
        }

        return res.status(200).json({
            success: true,
            message: "Application status and client update saved.",
            account: formatAccount(account)
        });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account request not found" });
        }
        if (isBadRequest(error)) {
            return res.status(400).json({ success: false, message: error.message });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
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
    const referralRemarks = String(body.referralRemarks ?? existing?.referralRemarks ?? "").trim();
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
        referralUserId: existing?.referralUserId || "",
        referralRemarks,
        status,
        details,
        formResponses
    };
};

const resolveReferralAttribution = async (body) => {
    const referrerId = String(body.referrerId || "").trim();
    const referralRemarks = typeof body.referralRemarks === "string" ? body.referralRemarks.trim() : "";
    if (!referrerId && !referralRemarks) {
        return {
            referralUserId: "",
            referralRemarks: "",
            isTeamMember: false,
            exnessPartnerLink: "",
            exnessPartnerCode: ""
        };
    }
    if (!referrerId || !referralRemarks || referralRemarks.length > 250) {
        throw new Error("The referral link is invalid or incomplete.");
    }

    const referrer = await User.findById(referrerId)
        .select("_id role referralRemarks exnessPartnerLink exnessPartnerCode");
    if (!referrer || !["admin", "team_member"].includes(referrer.role)
        || !referrer.referralRemarks || referrer.referralRemarks !== referralRemarks) {
        throw new Error("The referral link is invalid or has expired.");
    }
    return {
        referralUserId: String(referrer._id),
        referralRemarks: referrer.referralRemarks,
        isTeamMember: referrer.role === "team_member",
        exnessPartnerLink: referrer.role === "team_member" ? String(referrer.exnessPartnerLink || "").trim() : "",
        exnessPartnerCode: referrer.role === "team_member" ? String(referrer.exnessPartnerCode || "").trim() : ""
    };
};

const isBadRequest = (error) => (
    error.name === "ValidationError"
    || error.message.startsWith("marketId ")
    || error.message.startsWith("Invalid accountType")
    || error.message.startsWith("The referral link")
    || error.message.startsWith("This Team Member")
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
    || error.message.startsWith("Invalid account request status")
    || error.message.startsWith("Client message ")
    || error.message.startsWith("Use a valid HTTPS")
    || error.message.startsWith("A CDC/NCCPL")
    || error.message.startsWith("Invalid document file")
    || error.message.startsWith("Invalid PSX application information")
    || error.message.startsWith("Enter a valid")
    || error.message.startsWith("Select a valid PSX occupation")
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

export const listMyAccounts = async (req, res) => {
    try {
        const accounts = await Account.find({ userId: String(req.user._id) })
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

export const listMyReferralAccounts = async (req, res) => {
    try {
        const accounts = await Account.find({ referralUserId: String(req.user._id) })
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
        const referral = await resolveReferralAttribution(req.body);
        payload.referralUserId = referral.referralUserId;
        payload.referralRemarks = referral.referralRemarks;
        uploadedDocuments = await uploadDocuments(files, payload.marketId);
        payload.documents = uploadedDocuments;
        payload.userId = String(req.user._id);
        payload.details.documents = uploadedDocuments.map((document) => ({
            label: document.label,
            status: "Uploaded"
        }));
        payload.status = "PENDING";

        const account = await Account.create(payload);
        void notifyAdmins({
            type: "account-application",
            title: "New account application",
            message: `${account.fullName} applied for ${account.market} (${account.accountType}).`,
            href: "/admin/account-requests"
        });
        void notifyClient({
            email: account.email,
            type: "account-application",
            title: "Account application received",
            message: `Your ${account.market} account application was received and is pending review.`,
            href: "/dashboard"
        });
        return res.status(201).json({
            success: true,
            message: "Account request submitted successfully",
            account: {
                id: account.id,
                marketId: account.marketId,
                accountType: account.accountType,
                referralRemarks: account.referralRemarks,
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

export const createAdminAccount = async (req, res) => {
    try {
        const payload = getRequestFields(req.body);
        if (!marketNames[payload.marketId]) {
            return res.status(400).json({ success: false, message: "Select a valid account market." });
        }
        if (!accountTypes[payload.marketId].includes(payload.accountType)) {
            return res.status(400).json({ success: false, message: "Select a valid account type for this market." });
        }
        if (!payload.fullName || payload.fullName.length < 2) {
            return res.status(400).json({ success: false, message: "A valid full name is required." });
        }
        if (!validateEmail(payload.email)) {
            return res.status(400).json({ success: false, message: "A valid email is required." });
        }
        if (!payload.phone || payload.phone.length < 7) {
            return res.status(400).json({ success: false, message: "A valid phone number is required." });
        }
        if (!statuses.includes(payload.status)) {
            return res.status(400).json({ success: false, message: "Select a valid account request status." });
        }
        const clientMessage = String(req.body.clientMessage || "").trim();
        const verificationVideoUrl = String(req.body.verificationVideoUrl || "").trim();
        validateReviewUpdate(payload.status, clientMessage, verificationVideoUrl);

        payload.userId = "";
        payload.documents = [];
        payload.details.documents = [];
        payload.clientMessage = clientMessage;
        payload.verificationVideoUrl = verificationVideoUrl;
        const account = await Account.create(payload);
        void notifyClient({
            email: account.email,
            type: "account-application",
            title: "Account application created",
            message: `An administrator created your ${account.market} account application. Current status: ${account.status.toLowerCase()}.`,
            href: "/dashboard"
        });
        return res.status(201).json({
            success: true,
            message: "Account request created successfully.",
            account: formatAccount(account)
        });
    } catch (error) {
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message || "Account request could not be created."
        });
    }
};

export const createForexAccount = async (req, res) => {
    try {
        const referral = await resolveReferralAttribution(req.body);
        const fullName = String(req.body.fullName || "").trim();
        const email = String(req.body.email || "").trim().toLowerCase();
        const phone = String(req.body.phone || "").trim();
        const message = String(req.body.message || "").trim();
        const formResponses = parseObject(req.body.formResponses, "formResponses");

        if (fullName.length < 2) throw new Error("A valid fullName is required");
        if (!validateEmail(email)) throw new Error("A valid email is required");
        if (phone.length < 7) throw new Error("A valid phone number is required");
        if (referral.isTeamMember && (
            !isValidExnessPartnerLink(referral.exnessPartnerLink)
            || !referral.exnessPartnerLink
            || !isValidExnessPartnerCode(referral.exnessPartnerCode)
            || !referral.exnessPartnerCode
        )) {
            throw new Error("This Team Member has not completed their Exness partner details. Please contact them before continuing.");
        }

        const completionToken = randomBytes(32).toString("hex");
        const account = await Account.create({
            userId: String(req.user._id),
            marketId: "forex",
            market: marketNames.forex,
            accountType: accountTypes.forex[0],
            fullName,
            email,
            phone,
            referralUserId: referral.referralUserId,
            referralRemarks: referral.referralRemarks,
            message,
            source: "Account opening page",
            status: "PENDING",
            formResponses: {
                ...formResponses,
                fullName,
                email,
                phone,
                message,
                ...(referral.isTeamMember ? {
                    exnessPartnerLink: referral.exnessPartnerLink,
                    exnessPartnerCode: referral.exnessPartnerCode
                } : {})
            },
            completionTokenHash: hashForexCompletionToken(completionToken),
            completionTokenExpiresAt: new Date(Date.now() + FOREX_COMPLETION_TOKEN_TTL_MS)
        });
        void notifyAdmins({
            type: "account-application",
            title: "New Forex application",
            message: `${account.fullName} started a Forex account application.`,
            href: "/admin/account-requests"
        });
        void notifyClient({
            email: account.email,
            type: "account-application",
            title: "Forex application started",
            message: "Your Forex account registration has started. Continue from your dashboard to complete the remaining steps.",
            href: "/dashboard"
        });

        return res.status(201).json({
            success: true,
            message: "Forex registration started successfully",
            account: {
                id: account.id,
                marketId: account.marketId,
                status: account.status,
                referralRemarks: account.referralRemarks,
                requestedAt: account.createdAt
            },
            ...(referral.isTeamMember ? { registrationUrl: referral.exnessPartnerLink } : {}),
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

export const updateMyAccount = async (req, res) => {
    let uploadedDocuments = [];
    try {
        if (req.body.status !== undefined || req.body.userId !== undefined || req.body.clientMessage !== undefined || req.body.verificationVideoUrl !== undefined) {
            return res.status(400).json({ success: false, message: "Only application details and documents can be edited by the applicant." });
        }

        const account = await Account.findOne({
            _id: req.params.accountId,
            userId: String(req.user._id)
        }).select(accountSelection);
        if (!account) return res.status(404).json({ success: false, message: "Account application not found" });

        const submittedResponses = req.body.formResponses === undefined
            ? account.formResponses
            : {
                ...account.formResponses,
                ...parseObject(req.body.formResponses, "formResponses")
            };
        const editableBody = {
            marketId: account.marketId,
            accountType: account.accountType,
            fullName: req.body.fullName,
            email: req.body.email,
            phone: req.body.phone,
            occupation: req.body.occupation,
            message: req.body.message,
            formResponses: submittedResponses,
            details: account.marketId === "psx"
                ? {
                    applicant: makeSection(submittedResponses, Object.keys(applicantFieldLabels)),
                    nominee: makeSection(submittedResponses, Object.keys(nomineeFieldLabels))
                }
                : account.details
        };
        const payload = getRequestFields(editableBody, account);
        const files = getFiles(req);
        const hasApplicationEdits = Object.keys(req.body).some((key) => (
            ["fullName", "email", "phone", "occupation", "message", "formResponses", "details"].includes(key)
        )) || Object.keys(files).length > 0;
        if (!hasApplicationEdits) {
            return res.status(400).json({ success: false, message: "Provide application details or a document to update." });
        }

        validateApplication({
            ...payload,
            files: { ...files, ...Object.fromEntries(account.documents.map((document) => [document.key, [{}]])) }
        });
        uploadedDocuments = await uploadDocuments(files, account.marketId);
        const replacedKeys = new Set(uploadedDocuments.map((document) => document.key));
        const previousDocuments = account.documents.filter((document) => replacedKeys.has(document.key));
        payload.documents = [
            ...account.documents.filter((document) => !replacedKeys.has(document.key)),
            ...uploadedDocuments
        ];
        payload.details.documents = payload.documents.map((document) => ({
            label: document.label,
            status: "Uploaded"
        }));
        Object.assign(account, payload);
        if (["APPROVED", "REJECTED"].includes(account.status)) {
            account.status = "PENDING";
            account.clientMessage = "";
            account.verificationVideoUrl = "";
        }
        await account.save();

        const cleanupFailures = await cleanupCloudinaryAssets(previousDocuments);
        if (cleanupFailures.length) {
            return res.status(502).json({
                success: false,
                message: "Application was updated, but one or more replaced documents could not be removed from storage"
            });
        }
        return res.status(200).json({
            success: true,
            message: "Account application updated successfully",
            account: formatAccount(account)
        });
    } catch (error) {
        if (uploadedDocuments.length) await cleanupCloudinaryAssets(uploadedDocuments);
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account application not found" });
        }
        return res.status(isBadRequest(error) ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const deleteMyAccount = async (req, res) => {
    try {
        const account = await Account.findOne({
            _id: req.params.accountId,
            userId: String(req.user._id)
        }).select(accountSelection);
        if (!account) return res.status(404).json({ success: false, message: "Account application not found" });
        await account.deleteOne();

        const cleanupFailures = await cleanupCloudinaryAssets(account.documents);
        if (cleanupFailures.length) {
            return res.status(502).json({
                success: false,
                message: "Application was deleted, but one or more uploaded documents could not be removed from storage"
            });
        }
        return res.status(200).json({ success: true, message: "Account application deleted successfully" });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Account application not found" });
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

        const previousStatus = account.status;
        const previousClientMessage = account.clientMessage;
        const payload = getRequestFields(req.body, account);
        const files = getFiles(req);
        if (req.body.status !== undefined && !statuses.includes(payload.status)) {
            return res.status(400).json({ success: false, message: "Invalid account request status" });
        }
        const clientMessage = String(req.body.clientMessage ?? account.clientMessage ?? "").trim();
        const nextStatus = req.body.status === undefined ? account.status : payload.status;
        const configuredVideoUrl = req.body.verificationVideoUrl
            ? ""
            : await getDefaultVerificationVideoUrl(nextStatus);
        const verificationVideoUrl = String(
            req.body.verificationVideoUrl || configuredVideoUrl || account.verificationVideoUrl || ""
        ).trim();
        validateReviewUpdate(nextStatus, clientMessage, verificationVideoUrl);

        const hasApplicationEdits = Object.keys(req.body).some((key) => (
            ["marketId", "accountType", "fullName", "email", "phone", "occupation", "selectedOccupations", "message", "source", "details", "formResponses", "referralRemarks"].includes(key)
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
        Object.assign(account, payload, {
            clientMessage,
            verificationVideoUrl
        });
        await account.save();
        if (account.status !== previousStatus || account.clientMessage !== previousClientMessage) {
            void notifyClient({
                email: account.email,
                type: "account-application-status",
                title: "Account application updated",
                message: account.clientMessage
                    || `Your account application status is now ${account.status.toLowerCase().replaceAll("_", " ")}.`,
                href: "/dashboard"
            });
        }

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
        if (!account) {
            return res.status(200).json({
                success: true,
                alreadyDeleted: true,
                message: "Account request was already deleted"
            });
        }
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