import { randomUUID } from "node:crypto";
import AccountsOpenContent from "../../model/systemAnalytics/accountsOpenModal.js";
import { matchesFileSignature } from "../../services/fileValidation.js";
import { isAllowedVerificationVideoUrl } from "../../services/verificationVideo.js";

const SINGLETON_ID = "account-opening-page";
const PAGE_FIELDS = new Set([
    "badge",
    "heading",
    "subheading",
    "referralLinks",
    "verificationVideoUrls",
    "psxRegistration",
    "requestFields",
    "markets",
    "occupationOptions"
]);
const COLLECTIONS = new Map([
    ["markets", ["markets"]],
    ["occupationOptions", ["occupationOptions"]],
    ["requestFields", ["requestFields"]],
    ["psxRegistration.formFields", ["psxRegistration", "formFields"]],
    ["psxRegistration.documentUploads", ["psxRegistration", "documentUploads"]]
]);
const ALLOWED_REFERRAL_LINKS = new Set(["exnessIb", "pmexPortal", "psxEAccount"]);
const ALLOWED_VERIFICATION_VIDEO_URLS = new Set(["cdc", "nccpl", "mt5"]);
const ALLOWED_PSX_FIELDS = new Set([
    "documentUploadGuidelines",
    "applicantSectionHeading",
    "nomineeSectionHeading",
    "documentSectionHeading",
    "formFields",
    "documentUploads",
    "bankAccountListImage"
]);
const ALLOWED_MARKET_FIELDS = new Set([
    "id",
    "name",
    "shortName",
    "badge",
    "description",
    "accountType",
    "registrationUrl",
    "videoUrl",
    "transferVideoUrl",
    "partnerCode",
    "minDeposit",
    "executionSpeed",
    "maxLeverage",
    "requirements",
    "benefits"
]);
const ALLOWED_OCCUPATION_FIELDS = new Set(["id", "label", "icon", "eligibleTypes"]);
const ALLOWED_REQUEST_FIELD_FIELDS = new Set([
    "id",
    "key",
    "label",
    "type",
    "placeholder",
    "required",
    "autocomplete"
]);
const ALLOWED_PSX_FORM_FIELDS = new Set([
    "id",
    "key",
    "section",
    "label",
    "type",
    "placeholder",
    "required",
    "visibleFor",
    "options"
]);
const ALLOWED_PSX_UPLOAD_FIELDS = new Set([
    "id",
    "key",
    "label",
    "required",
    "requiredForOccupation",
    "visibleFor"
]);
const NOMINEE_RELATION_OPTIONS = [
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
];
const DEFAULT_NOMINEE_RELATION_FIELD = {
    id: "nomineeRelation",
    key: "nomineeRelation",
    section: "nominee",
    label: "Relationship with Nominee",
    type: "select",
    placeholder: "Select your relationship",
    required: true,
    visibleFor: ["sahulat", "normal"],
    options: NOMINEE_RELATION_OPTIONS
};
const MAX_LIST_ITEMS = 100;
const MAX_TEXT_LENGTH = 10000;
const MAX_BANK_ACCOUNT_IMAGE_LENGTH = 520000;

const isPlainObject = (value) => value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

const sendError = (res, error, operation) => {
    if (["ValidationError", "StrictModeError", "CastError"].includes(error.name)) {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "Account opening content already exists or was changed concurrently." });
    }
    if (error.name === "VersionError") {
        return res.status(409).json({ success: false, message: "Account opening content changed in another request. Reload it and retry." });
    }

    console.error(`${operation}:`, error);
    return res.status(500).json({ success: false, message: "The account opening request could not be completed." });
};

const validateText = (value, field, { required = false, maxLength = MAX_TEXT_LENGTH } = {}) => {
    if (value === undefined && !required) return null;
    if (typeof value !== "string" || (required && !value.trim()) || value.length > maxLength) {
        return `${field} must be ${required ? "a non-empty " : "a "}string of at most ${maxLength} characters.`;
    }
    return null;
};

const validateStringList = (value, field) => {
    if (!Array.isArray(value) || value.length > MAX_LIST_ITEMS) {
        return `${field} must be an array with at most ${MAX_LIST_ITEMS} items.`;
    }
    for (const [index, item] of value.entries()) {
        const error = validateText(item, `${field}[${index}]`, { required: true, maxLength: 1000 });
        if (error) return error;
    }
    return null;
};

const validateBankAccountListImage = (value) => {
    if (value === undefined) return null;
    if (typeof value !== "string" || value.length > MAX_BANK_ACCOUNT_IMAGE_LENGTH) {
        return "psxRegistration.bankAccountListImage must be a supported image or HTTPS URL.";
    }
    if (!value) return null;

    const dataUrlMatch = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(value);
    if (dataUrlMatch) {
        const buffer = Buffer.from(dataUrlMatch[2], "base64");
        if (
            buffer.toString("base64") !== dataUrlMatch[2]
            || !matchesFileSignature({ buffer, mimetype: dataUrlMatch[1] })
        ) {
            return "psxRegistration.bankAccountListImage must contain a valid image.";
        }
        return null;
    }

    try {
        const url = new URL(value);
        if (
            url.protocol === "https:"
            && url.hostname
            && !url.username
            && !url.password
            && value.length <= 2048
        ) return null;
    } catch {
        return "psxRegistration.bankAccountListImage must be a supported image or HTTPS URL.";
    }
    return "psxRegistration.bankAccountListImage must be a supported image or HTTPS URL.";
};

const validateList = (items, field, allowedFields, requiredFields, listPath) => {
    if (!Array.isArray(items) || items.length === 0 || items.length > MAX_LIST_ITEMS) {
        return `${field} must contain between 1 and ${MAX_LIST_ITEMS} items.`;
    }
    const seenIds = new Set();
    const seenKeys = new Set();
    for (const [index, item] of items.entries()) {
        if (!isPlainObject(item)) return `${field}[${index}] must be a JSON object.`;
        const unknownFields = Object.keys(item).filter((key) => !allowedFields.has(key));
        if (unknownFields.length > 0) {
            return `Unsupported ${field}[${index}] field: ${unknownFields.join(", ")}.`;
        }
        for (const key of requiredFields) {
            const error = validateText(item[key], `${field}[${index}].${key}`, { required: true, maxLength: 3000 });
            if (error) return error;
        }
        if (listPath === "psxRegistration.documentUploads" && item.key === "incomeProof" && item.required !== false) {
            return "The PSX incomeProof document must remain optional.";
        }
        if (item.id !== undefined) {
            const error = validateText(item.id, `${field}[${index}].id`, { required: true, maxLength: 100 });
            if (error) return error;
            if (seenIds.has(item.id)) return `${field} contains duplicate id "${item.id}".`;
            seenIds.add(item.id);
        }
        if (typeof item.key === "string") {
            if (seenKeys.has(item.key)) return `${field} contains duplicate key "${item.key}".`;
            seenKeys.add(item.key);
        }
        if (listPath === "markets") {
            for (const key of ["requirements", "benefits"]) {
                if (item[key] !== undefined) {
                    const error = validateStringList(item[key], `${field}[${index}].${key}`);
                    if (error) return error;
                }
            }
            for (const key of ["registrationUrl", "videoUrl", "transferVideoUrl"]) {
                if (item[key] !== undefined && item[key] !== "") {
                    try {
                        if (new URL(item[key]).protocol !== "https:") throw new Error();
                    } catch {
                        return `${field}[${index}].${key} must be a valid HTTPS URL or empty.`;
                    }
                }
            }
        }
        if (listPath === "occupationOptions" && item.eligibleTypes !== undefined) {
            const error = validateStringList(item.eligibleTypes, `${field}[${index}].eligibleTypes`);
            if (error) return error;
        }
        if (["requestFields", "psxRegistration.formFields", "psxRegistration.documentUploads"].includes(listPath)) {
            if (typeof item.required !== "boolean") return `${field}[${index}].required must be a boolean.`;
            if (item.visibleFor !== undefined) {
                const error = validateStringList(item.visibleFor, `${field}[${index}].visibleFor`);
                if (error) return error;
            }
            if (item.options !== undefined) {
                const error = validateStringList(item.options, `${field}[${index}].options`);
                if (error) return error;
            }
        }
    }
    return null;
};

export const validateAccountsOpenPage = (page, { requireAll = true } = {}) => {
    if (!isPlainObject(page)) return "accountOpeningPage must be a JSON object.";
    const unknownFields = Object.keys(page).filter((field) => !PAGE_FIELDS.has(field));
    if (unknownFields.length > 0) return `Unsupported account opening field: ${unknownFields.join(", ")}.`;

    for (const field of ["badge", "heading", "subheading"]) {
        const error = validateText(page[field], field, { required: requireAll, maxLength: 1000 });
        if (error) return error;
    }

    if (page.referralLinks !== undefined) {
        if (!isPlainObject(page.referralLinks)) return "referralLinks must be a JSON object.";
        const unknownLinks = Object.keys(page.referralLinks).filter((key) => !ALLOWED_REFERRAL_LINKS.has(key));
        if (unknownLinks.length > 0) return `Unsupported referralLinks field: ${unknownLinks.join(", ")}.`;
        for (const [key, value] of Object.entries(page.referralLinks)) {
            const error = validateText(value, `referralLinks.${key}`, { maxLength: 2048 });
            if (error) return error;
            if (value && !/^https:\/\//i.test(value)) return `referralLinks.${key} must use HTTPS.`;
        }
    }

    if (page.verificationVideoUrls !== undefined) {
        if (!isPlainObject(page.verificationVideoUrls)) {
            return "verificationVideoUrls must be a JSON object.";
        }
        const unknownUrls = Object.keys(page.verificationVideoUrls)
            .filter((key) => !ALLOWED_VERIFICATION_VIDEO_URLS.has(key));
        if (unknownUrls.length > 0) {
            return `Unsupported verificationVideoUrls field: ${unknownUrls.join(", ")}.`;
        }
        for (const [key, value] of Object.entries(page.verificationVideoUrls)) {
            if (typeof value !== "string" || value.length > 2048 || !isAllowedVerificationVideoUrl(value)) {
                return `verificationVideoUrls.${key} must be a valid HTTPS YouTube or Google Drive URL.`;
            }
        }
    }

    if (page.markets !== undefined) {
        const error = validateList(page.markets, "markets", ALLOWED_MARKET_FIELDS, ["id", "name", "description"], "markets");
        if (error) return error;
    } else if (requireAll) return "markets is required.";

    if (page.occupationOptions !== undefined) {
        const error = validateList(page.occupationOptions, "occupationOptions", ALLOWED_OCCUPATION_FIELDS, ["id", "label"], "occupationOptions");
        if (error) return error;
    } else if (requireAll) return "occupationOptions is required.";

    if (page.requestFields !== undefined) {
        const error = validateList(page.requestFields, "requestFields", ALLOWED_REQUEST_FIELD_FIELDS, ["id", "key", "label", "type"], "requestFields");
        if (error) return error;
    } else if (requireAll) return "requestFields is required.";

    if (page.psxRegistration !== undefined) {
        if (!isPlainObject(page.psxRegistration)) return "psxRegistration must be a JSON object.";
        const unknownFields = Object.keys(page.psxRegistration).filter((field) => !ALLOWED_PSX_FIELDS.has(field));
        if (unknownFields.length > 0) return `Unsupported psxRegistration field: ${unknownFields.join(", ")}.`;
        for (const field of ["documentUploadGuidelines", "applicantSectionHeading", "nomineeSectionHeading", "documentSectionHeading"]) {
            if (page.psxRegistration[field] !== undefined) {
                const error = validateText(page.psxRegistration[field], `psxRegistration.${field}`, { required: requireAll, maxLength: 5000 });
                if (error) return error;
            } else if (requireAll) return `psxRegistration.${field} is required.`;
        }
        const bankAccountImageError = validateBankAccountListImage(page.psxRegistration.bankAccountListImage);
        if (bankAccountImageError) return bankAccountImageError;
        const { formFields, documentUploads } = page.psxRegistration;
        if (formFields !== undefined) {
            const error = validateList(formFields, "psxRegistration.formFields", ALLOWED_PSX_FORM_FIELDS, ["id", "key", "section", "label", "type"], "psxRegistration.formFields");
            if (error) return error;
            const nomineeRelation = formFields.find((field) => field.key === "nomineeRelation");
            if (!nomineeRelation) {
                return "psxRegistration.formFields must include the required nomineeRelation dropdown.";
            }
            if (
                nomineeRelation.id !== "nomineeRelation"
                || nomineeRelation.section !== "nominee"
                || nomineeRelation.type !== "select"
                || nomineeRelation.required !== true
                || JSON.stringify(nomineeRelation.visibleFor) !== JSON.stringify(["sahulat", "normal"])
                || JSON.stringify(nomineeRelation.options) !== JSON.stringify(NOMINEE_RELATION_OPTIONS)
            ) {
                return "The nomineeRelation field must remain a required dropdown with the supported relationship options for both account types.";
            }
        } else if (requireAll) return "psxRegistration.formFields is required.";
        if (documentUploads !== undefined) {
            const error = validateList(documentUploads, "psxRegistration.documentUploads", ALLOWED_PSX_UPLOAD_FIELDS, ["id", "key", "label"], "psxRegistration.documentUploads");
            if (error) return error;
        } else if (requireAll) return "psxRegistration.documentUploads is required.";
    } else if (requireAll) return "psxRegistration is required.";

    return null;
};

export const ensureNomineeRelationField = (page) => {
    if (!isPlainObject(page) || !isPlainObject(page.psxRegistration)) return page;
    const formFields = Array.isArray(page.psxRegistration.formFields)
        ? page.psxRegistration.formFields.map((field) => (
            field?.key === "nomineephone"
                ? { ...field, id: "nomineePhone", key: "nomineePhone" }
                : field
        ))
        : [];
    const existingIndex = formFields.findIndex((field) => field?.key === "nomineeRelation");
    if (existingIndex === -1) {
        const nomineeNameIndex = formFields.findIndex((field) => field?.key === "nomineeName");
        formFields.splice(nomineeNameIndex === -1 ? formFields.length : nomineeNameIndex, 0, DEFAULT_NOMINEE_RELATION_FIELD);
    } else {
        const existing = isPlainObject(formFields[existingIndex]) ? formFields[existingIndex] : {};
        formFields[existingIndex] = {
            ...DEFAULT_NOMINEE_RELATION_FIELD,
            id: "nomineeRelation",
            label: existing.label || DEFAULT_NOMINEE_RELATION_FIELD.label,
            placeholder: existing.placeholder || DEFAULT_NOMINEE_RELATION_FIELD.placeholder
        };
    }
    const psxRegistration = { ...page.psxRegistration, formFields };
    if (Array.isArray(psxRegistration.documentUploads)) {
        psxRegistration.documentUploads = psxRegistration.documentUploads.map((upload) => (
            upload?.key === "incomeProof" ? { ...upload, required: false } : upload
        ));
    }
    return {
        ...page,
        psxRegistration
    };
};

const readPagePayload = (req) => {
    const payload = req.body?.accountOpeningPage ?? req.body;
    if (!isPlainObject(payload)) return { error: "Request body must be an accountOpeningPage JSON object." };
    return { payload };
};

const readItemPayload = (req) => {
    const payload = req.body?.item ?? req.body;
    if (!isPlainObject(payload)) return { error: "Request body must be a JSON object." };
    return { payload };
};

const getCollectionPath = (collection) => COLLECTIONS.get(collection);

const getCollectionItems = (page, path) => path.reduce((value, key) => value?.[key], page);

const setCollectionItems = (page, path, items) => {
    let parent = page;
    for (const key of path.slice(0, -1)) parent = parent[key];
    parent[path[path.length - 1]] = items;
};

const findItemIndex = (items, itemId) => {
    const indexById = items.findIndex((item) => item.id === itemId);
    if (indexById !== -1) return indexById;
    if (!/^(0|[1-9]\d*)$/.test(itemId)) return -1;
    const index = Number(itemId);
    return index < items.length ? index : -1;
};

const getDocument = () => AccountsOpenContent.findById(SINGLETON_ID);

export const getAccountsOpenContent = async (_req, res) => {
    try {
        const document = await getDocument();
        if (!document) return res.status(204).end();
        const normalizedPage = ensureNomineeRelationField(document.accountOpeningPage);
        if (JSON.stringify(normalizedPage) !== JSON.stringify(document.accountOpeningPage)) {
            document.accountOpeningPage = normalizedPage;
            document.markModified("accountOpeningPage");
            await document.save();
        }
        return res.status(200).json({ success: true, accountOpeningPage: document.accountOpeningPage });
    } catch (error) {
        return sendError(res, error, "Unable to load account opening content");
    }
};

export const createAccountsOpenContent = async (req, res) => {
    const { payload, error } = readPagePayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    const normalizedPage = ensureNomineeRelationField(payload);
    const validationError = validateAccountsOpenPage(normalizedPage);
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    try {
        const document = await AccountsOpenContent.create({ _id: SINGLETON_ID, accountOpeningPage: normalizedPage });
        return res.status(201).json({
            success: true,
            message: "Account opening content created successfully.",
            accountOpeningPage: document.accountOpeningPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to create account opening content");
    }
};

export const replaceAccountsOpenContent = async (req, res) => {
    const { payload, error } = readPagePayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    const normalizedPage = ensureNomineeRelationField(payload);
    const validationError = validateAccountsOpenPage(normalizedPage);
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    try {
        const document = await getDocument();
        if (!document) return res.status(404).json({ success: false, message: "Account opening content has not been created yet." });
        document.accountOpeningPage = normalizedPage;
        document.markModified("accountOpeningPage");
        await document.save();
        return res.status(200).json({
            success: true,
            message: "Account opening content replaced successfully.",
            accountOpeningPage: document.accountOpeningPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to replace account opening content");
    }
};

export const updateAccountsOpenContent = async (req, res) => {
    const { payload, error } = readPagePayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (Object.keys(payload).length === 0) return res.status(400).json({ success: false, message: "Provide at least one account opening field to update." });

    try {
        const document = await getDocument();
        if (!document) return res.status(404).json({ success: false, message: "Account opening content has not been created yet." });
        const nextPage = ensureNomineeRelationField({
            ...document.accountOpeningPage,
            ...payload,
            ...(payload.referralLinks && {
                referralLinks: { ...document.accountOpeningPage.referralLinks, ...payload.referralLinks }
            }),
            ...(payload.verificationVideoUrls && {
                verificationVideoUrls: {
                    ...document.accountOpeningPage.verificationVideoUrls,
                    ...payload.verificationVideoUrls
                }
            }),
            ...(payload.psxRegistration && {
                psxRegistration: { ...document.accountOpeningPage.psxRegistration, ...payload.psxRegistration }
            })
        });
        const validationError = validateAccountsOpenPage(nextPage);
        if (validationError) return res.status(400).json({ success: false, message: validationError });
        document.accountOpeningPage = nextPage;
        document.markModified("accountOpeningPage");
        await document.save();
        return res.status(200).json({
            success: true,
            message: "Account opening content updated successfully.",
            accountOpeningPage: document.accountOpeningPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to update account opening content");
    }
};

export const deleteAccountsOpenContent = async (_req, res) => {
    try {
        const document = await AccountsOpenContent.findByIdAndDelete(SINGLETON_ID);
        if (!document) return res.status(404).json({ success: false, message: "Account opening content has not been created yet." });
        return res.status(200).json({
            success: true,
            message: "Account opening content deleted successfully.",
            accountOpeningPage: document.accountOpeningPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to delete account opening content");
    }
};

const getRequestedCollection = (req) => (
    req.params.section === "psxRegistration"
        ? `psxRegistration.${req.params.collection}`
        : req.params.collection
);

export const getAccountsOpenCollection = async (req, res) => {
    const collection = getRequestedCollection(req);
    const path = getCollectionPath(collection);
    if (!path) return res.status(404).json({ success: false, message: "Unknown account opening collection." });
    try {
        const document = await getDocument();
        if (!document) return res.status(404).json({ success: false, message: "Account opening content has not been created yet." });
        const normalizedPage = ensureNomineeRelationField(document.accountOpeningPage);
        if (JSON.stringify(normalizedPage) !== JSON.stringify(document.accountOpeningPage)) {
            document.accountOpeningPage = normalizedPage;
            document.markModified("accountOpeningPage");
            await document.save();
        }
        const items = getCollectionItems(document.accountOpeningPage, path);
        if (!Array.isArray(items)) return res.status(404).json({ success: false, message: "Account opening collection has not been configured." });
        return res.status(200).json({ success: true, collection, items });
    } catch (error) {
        return sendError(res, error, "Unable to load account opening collection");
    }
};

export const addAccountsOpenCollectionItem = async (req, res) => {
    const collection = getRequestedCollection(req);
    const path = getCollectionPath(collection);
    if (!path) return res.status(404).json({ success: false, message: "Unknown account opening collection." });
    const { payload, error } = readItemPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });

    try {
        const document = await getDocument();
        if (!document) return res.status(404).json({ success: false, message: "Account opening content has not been created yet." });
        const page = ensureNomineeRelationField(structuredClone(document.accountOpeningPage));
        const items = getCollectionItems(page, path);
        const item = { ...payload, id: typeof payload.id === "string" && payload.id.trim() ? payload.id.trim() : randomUUID() };
        const nextItems = [item, ...items];
        setCollectionItems(page, path, nextItems);
        const validationError = validateAccountsOpenPage(page);
        if (validationError) return res.status(400).json({ success: false, message: validationError });
        document.accountOpeningPage = page;
        document.markModified("accountOpeningPage");
        await document.save();
        return res.status(201).json({ success: true, message: "Account opening item created successfully.", item, items: nextItems });
    } catch (error) {
        return sendError(res, error, "Unable to create account opening item");
    }
};

export const updateAccountsOpenCollectionItem = async (req, res) => {
    const collection = getRequestedCollection(req);
    const path = getCollectionPath(collection);
    if (!path) return res.status(404).json({ success: false, message: "Unknown account opening collection." });
    const { payload, error } = readItemPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (Object.keys(payload).length === 0) return res.status(400).json({ success: false, message: "Provide at least one item field to update." });
    if (payload.id !== undefined) return res.status(400).json({ success: false, message: "Item IDs cannot be changed." });

    try {
        const document = await getDocument();
        if (!document) return res.status(404).json({ success: false, message: "Account opening content has not been created yet." });
        const page = ensureNomineeRelationField(structuredClone(document.accountOpeningPage));
        const items = getCollectionItems(page, path);
        const index = findItemIndex(items, req.params.itemId);
        if (index === -1) return res.status(404).json({ success: false, message: "Account opening item not found." });
        const nextItems = [...items];
        nextItems[index] = { ...nextItems[index], ...payload };
        setCollectionItems(page, path, nextItems);
        const validationError = validateAccountsOpenPage(page);
        if (validationError) return res.status(400).json({ success: false, message: validationError });
        document.accountOpeningPage = page;
        document.markModified("accountOpeningPage");
        await document.save();
        return res.status(200).json({ success: true, message: "Account opening item updated successfully.", item: nextItems[index], items: nextItems });
    } catch (error) {
        return sendError(res, error, "Unable to update account opening item");
    }
};

export const deleteAccountsOpenCollectionItem = async (req, res) => {
    const collection = getRequestedCollection(req);
    const path = getCollectionPath(collection);
    if (!path) return res.status(404).json({ success: false, message: "Unknown account opening collection." });

    try {
        const document = await getDocument();
        if (!document) return res.status(404).json({ success: false, message: "Account opening content has not been created yet." });
        const page = ensureNomineeRelationField(structuredClone(document.accountOpeningPage));
        const items = getCollectionItems(page, path);
        const index = findItemIndex(items, req.params.itemId);
        if (index === -1) return res.status(404).json({ success: false, message: "Account opening item not found." });
        if (path.join(".") === "psxRegistration.formFields" && items[index].key === "nomineeRelation") {
            return res.status(400).json({ success: false, message: "The required nominee relationship field cannot be deleted." });
        }
        if (items.length <= 1) return res.status(400).json({ success: false, message: "At least one item must remain in this collection." });
        const [deletedItem] = items.splice(index, 1);
        setCollectionItems(page, path, items);
        document.accountOpeningPage = page;
        document.markModified("accountOpeningPage");
        await document.save();
        return res.status(200).json({ success: true, message: "Account opening item deleted successfully.", item: deletedItem, items });
    } catch (error) {
        return sendError(res, error, "Unable to delete account opening item");
    }
};