import cloudinary from "../../config/cloudinary.js";
import FooterContent from "../../model/systemAnalytics/footerModal.js";

const SINGLETON_ID = "site-footer";
const LEGAL_FILES_FOLDER = "investrade/footer/legal-documents";
const MAX_LEGAL_FILE_SIZE = 20 * 1024 * 1024;
const FOOTER_FIELDS = [
    "brandName",
    "aboutTitle",
    "aboutLinkText",
    "aboutLinkHref",
    "usefulLinksTitle",
    "socialLinksTitle",
    "communityGroupsTitle",
    "disclaimerTitle",
    "copyrightSuffix",
    "aboutText",
    "usefulLinks",
    "socialLinks",
    "communityGroups",
    "legalLinks",
    "disclaimer"
];
const COLLECTIONS = new Set(["usefulLinks", "socialLinks", "communityGroups", "legalLinks"]);
const ALLOWED_FILE_TYPES = new Set([
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif"
]);

const isPlainObject = (value) => value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

const readPayload = (req) => {
    const payload = req.body?.footerData ?? req.body;
    if (!isPlainObject(payload)) {
        return { error: "Request body must be a JSON object." };
    }

    const unknownFields = Object.keys(payload).filter((key) => !FOOTER_FIELDS.includes(key));
    if (unknownFields.length > 0) {
        return { error: `Unsupported footer field: ${unknownFields.join(", ")}.` };
    }

    return { payload };
};

const getFooterDocument = async () => (
    await FooterContent.findById(SINGLETON_ID) || new FooterContent({ _id: SINGLETON_ID })
);

const sendError = (res, error, operation) => {
    if (error.name === "ValidationError" || error.name === "StrictModeError" || error.name === "CastError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "Footer content was updated concurrently. Please retry." });
    }

    console.error(`${operation}:`, error);
    return res.status(500).json({ success: false, message: "The footer request could not be completed." });
};

const getCollection = (collection) => {
    if (!COLLECTIONS.has(collection)) return null;
    return collection;
};

const readCollectionPayload = (collection, body) => {
    if (!isPlainObject(body)) return { error: "Request body must be a JSON object." };

    const subSchema = FooterContent.schema.path(collection).schema;
    const allowedFields = new Set(
        Object.keys(subSchema.paths).filter((field) => !["_id", "createdAt", "updatedAt"].includes(field))
    );
    const unknownFields = Object.keys(body).filter((field) => !allowedFields.has(field));
    if (unknownFields.length > 0) {
        return { error: `Unsupported ${collection} field: ${unknownFields.join(", ")}.` };
    }
    if (Object.keys(body).length === 0) {
        return { error: "At least one item field is required." };
    }

    return { payload: body };
};

const findCollectionItemIndex = (items, itemId) => {
    const byId = items.findIndex((item) => item._id?.toString() === itemId);
    if (byId !== -1) return byId;
    if (!/^(0|[1-9]\d*)$/.test(itemId)) return -1;
    const index = Number(itemId);
    return index < items.length ? index : -1;
};

const uploadBuffer = (buffer, resourceType) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream({
        folder: LEGAL_FILES_FOLDER,
        resource_type: resourceType,
        use_filename: true,
        unique_filename: true
    }, (error, result) => {
        if (error) return reject(error);
        if (!result?.secure_url || !result.public_id) {
            return reject(new Error("Cloudinary did not return a usable document URL."));
        }
        return resolve(result);
    });
    stream.end(buffer);
});

const matchesFileSignature = (file) => {
    const { buffer, mimetype } = file;
    if (mimetype === "application/pdf") return buffer.subarray(0, 5).toString() === "%PDF-";
    if (mimetype === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (mimetype === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (mimetype === "image/gif") {
        const signature = buffer.subarray(0, 6).toString();
        return signature === "GIF87a" || signature === "GIF89a";
    }
    if (mimetype === "image/webp") {
        return buffer.subarray(0, 4).toString() === "RIFF"
            && buffer.subarray(8, 12).toString() === "WEBP";
    }
    return false;
};

const getLegalFileResourceType = (file) => (
    file.mimetype === "application/pdf" ? "raw" : "image"
);

const validateLegalLinkInput = (req, res, requireFile) => {
    const body = req.body || {};
    const unsupportedFields = Object.keys(body).filter((field) => field !== "label");
    if (unsupportedFields.length > 0) {
        res.status(400).json({
            success: false,
            message: `Unsupported legal-link field: ${unsupportedFields.join(", ")}. Upload the document as the "file" form-data field.`
        });
        return false;
    }

    if (
        (requireFile && body.label === undefined)
        || (body.label !== undefined && (typeof body.label !== "string" || !body.label.trim() || body.label.trim().length > 120))
    ) {
        res.status(400).json({ success: false, message: "Legal document label is required and must be 120 characters or fewer." });
        return false;
    }
    if (requireFile && !req.file) {
        res.status(400).json({ success: false, message: "Upload a PDF or image using the \"file\" form-data field." });
        return false;
    }
    if (!requireFile && body.label === undefined && !req.file) {
        res.status(400).json({ success: false, message: "Provide a label or upload a replacement document." });
        return false;
    }
    if (req.file && (!ALLOWED_FILE_TYPES.has(req.file.mimetype) || !matchesFileSignature(req.file))) {
        res.status(400).json({ success: false, message: "The document content does not match an allowed PDF or image type." });
        return false;
    }
    if (req.file && req.file.size > MAX_LEGAL_FILE_SIZE) {
        res.status(413).json({ success: false, message: "Legal documents cannot exceed 20 MB." });
        return false;
    }
    return true;
};

const deleteCloudinaryFile = async (fileId, resourceType) => {
    if (!fileId || !resourceType) return;
    const result = await cloudinary.uploader.destroy(fileId, { resource_type: resourceType });
    if (!["ok", "not found"].includes(result.result)) {
        throw new Error(`Cloudinary returned "${result.result}" while deleting a footer document.`);
    }
};

export const getFooter = async (_req, res) => {
    try {
        const footer = await getFooterDocument();
        return res.status(200).json({ success: true, footer });
    } catch (error) {
        return sendError(res, error, "Unable to load footer content");
    }
};

export const replaceFooter = async (req, res) => {
    try {
        const { payload, error } = readPayload(req);
        if (error) return res.status(400).json({ success: false, message: error });

        const replacement = new FooterContent({ _id: SINGLETON_ID, ...payload }).toObject();
        delete replacement._id;
        delete replacement.createdAt;
        delete replacement.updatedAt;
        const footer = await FooterContent.findOneAndUpdate(
            { _id: SINGLETON_ID },
            { $set: replacement },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        return res.status(200).json({ success: true, footer });
    } catch (error) {
        return sendError(res, error, "Unable to replace footer content");
    }
};

export const updateFooter = async (req, res) => {
    try {
        const { payload, error } = readPayload(req);
        if (error) return res.status(400).json({ success: false, message: error });
        if (Object.keys(payload).length === 0) {
            return res.status(400).json({ success: false, message: "At least one footer field is required." });
        }

        const footer = await FooterContent.findOneAndUpdate(
            { _id: SINGLETON_ID },
            { $set: payload },
            { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
        );
        return res.status(200).json({ success: true, footer });
    } catch (error) {
        return sendError(res, error, "Unable to update footer content");
    }
};

export const getFooterCollection = async (req, res) => {
    const collection = getCollection(req.params.collection);
    if (!collection) {
        return res.status(404).json({ success: false, message: "Footer collection not found." });
    }

    try {
        const footer = await getFooterDocument();
        const items = footer[collection];
        return res.status(200).json({ success: true, collection, count: items.length, items });
    } catch (error) {
        return sendError(res, error, "Unable to load footer collection");
    }
};

export const addFooterCollectionItem = async (req, res) => {
    const collection = getCollection(req.params.collection);
    if (!collection) {
        return res.status(404).json({ success: false, message: "Footer collection not found." });
    }
    if (collection === "legalLinks") {
        return res.status(415).json({
            success: false,
            message: "Legal links require multipart/form-data with a label and uploaded file."
        });
    }
    const { payload, error } = readCollectionPayload(collection, req.body);
    if (error) return res.status(400).json({ success: false, message: error });

    try {
        const footer = await getFooterDocument();
        const item = footer[collection].create(payload);
        await item.validate();
        footer[collection].push(item);
        await footer.save();
        return res.status(201).json({ success: true, item: footer[collection].at(-1), footer });
    } catch (error) {
        return sendError(res, error, "Unable to add footer collection item");
    }
};

export const updateFooterCollectionItem = async (req, res) => {
    const collection = getCollection(req.params.collection);
    if (!collection) {
        return res.status(404).json({ success: false, message: "Footer collection not found." });
    }
    if (collection === "legalLinks") {
        return res.status(415).json({
            success: false,
            message: "Legal links require multipart/form-data with a label and uploaded file."
        });
    }
    const { payload, error } = readCollectionPayload(collection, req.body);
    if (error) return res.status(400).json({ success: false, message: error });

    try {
        const footer = await getFooterDocument();
        const index = findCollectionItemIndex(footer[collection], req.params.itemId);
        if (index === -1) {
            return res.status(404).json({ success: false, message: "Footer item not found." });
        }

        const item = footer[collection][index];
        item.set(payload);
        await item.validate();
        await footer.save();
        return res.status(200).json({ success: true, item, footer });
    } catch (error) {
        return sendError(res, error, "Unable to update footer collection item");
    }
};

export const deleteFooterCollectionItem = async (req, res) => {
    const collection = getCollection(req.params.collection);
    if (!collection) {
        return res.status(404).json({ success: false, message: "Footer collection not found." });
    }
    if (collection === "legalLinks") {
        return res.status(415).json({
            success: false,
            message: "Delete legal links using the legal-link endpoint so its uploaded file is also removed."
        });
    }

    try {
        const footer = await getFooterDocument();
        const index = findCollectionItemIndex(footer[collection], req.params.itemId);
        if (index === -1) {
            return res.status(404).json({ success: false, message: "Footer item not found." });
        }

        footer[collection].splice(index, 1);
        await footer.save();
        return res.status(200).json({ success: true, message: "Footer item deleted.", footer });
    } catch (error) {
        return sendError(res, error, "Unable to delete footer collection item");
    }
};

export const addFooterLegalLink = async (req, res) => {
    if (!validateLegalLinkInput(req, res, true)) return;

    let uploadedFile;
    try {
        const resourceType = getLegalFileResourceType(req.file);
        uploadedFile = await uploadBuffer(req.file.buffer, resourceType);
        const footer = await getFooterDocument();
        footer.legalLinks.push({
            label: req.body.label.trim(),
            fileId: uploadedFile.public_id,
            fileName: req.file.originalname,
            fileType: req.file.mimetype,
            fileSize: req.file.size,
            fileUrl: uploadedFile.secure_url,
            resourceType
        });
        await footer.save();
        const item = footer.legalLinks.at(-1);
        return res.status(201).json({ success: true, item, footer });
    } catch (error) {
        if (uploadedFile?.public_id) {
            try {
                await deleteCloudinaryFile(uploadedFile.public_id, getLegalFileResourceType(req.file));
            } catch (cleanupError) {
                console.error("Unable to clean up an unlinked footer document:", cleanupError);
            }
        }
        return sendError(res, error, "Unable to add footer legal link");
    }
};

export const updateFooterLegalLink = async (req, res) => {
    if (!validateLegalLinkInput(req, res, false)) return;

    let uploadedFile;
    try {
        const footer = await getFooterDocument();
        const index = findCollectionItemIndex(footer.legalLinks, req.params.itemId);
        if (index === -1) {
            return res.status(404).json({ success: false, message: "Footer legal link not found." });
        }

        const item = footer.legalLinks[index];
        const previousFile = {
            fileId: item.fileId,
            resourceType: item.resourceType
        };
        if (req.body.label !== undefined) item.label = req.body.label.trim();
        if (req.file) {
            const resourceType = getLegalFileResourceType(req.file);
            uploadedFile = await uploadBuffer(req.file.buffer, resourceType);
            item.fileId = uploadedFile.public_id;
            item.fileName = req.file.originalname;
            item.fileType = req.file.mimetype;
            item.fileSize = req.file.size;
            item.fileUrl = uploadedFile.secure_url;
            item.resourceType = resourceType;
        }
        await footer.save();

        if (uploadedFile && previousFile.fileId) {
            try {
                await deleteCloudinaryFile(previousFile.fileId, previousFile.resourceType);
            } catch (cleanupError) {
                console.error("Footer document was replaced, but the previous file could not be removed:", cleanupError);
            }
        }
        return res.status(200).json({ success: true, item, footer });
    } catch (error) {
        if (uploadedFile?.public_id) {
            try {
                await deleteCloudinaryFile(uploadedFile.public_id, getLegalFileResourceType(req.file));
            } catch (cleanupError) {
                console.error("Unable to clean up an unlinked footer document:", cleanupError);
            }
        }
        return sendError(res, error, "Unable to update footer legal link");
    }
};

export const deleteFooterLegalLink = async (req, res) => {
    try {
        const footer = await getFooterDocument();
        const index = findCollectionItemIndex(footer.legalLinks, req.params.itemId);
        if (index === -1) {
            return res.status(404).json({ success: false, message: "Footer legal link not found." });
        }

        const [item] = footer.legalLinks.splice(index, 1);
        await footer.save();
        try {
            await deleteCloudinaryFile(item.fileId, item.resourceType);
        } catch (cleanupError) {
            console.error("Footer legal link was deleted, but its file could not be removed:", cleanupError);
            return res.status(502).json({
                success: false,
                message: "Footer legal link was deleted, but its uploaded document could not be removed."
            });
        }
        return res.status(200).json({ success: true, message: "Footer legal link deleted." });
    } catch (error) {
        return sendError(res, error, "Unable to delete footer legal link");
    }
};