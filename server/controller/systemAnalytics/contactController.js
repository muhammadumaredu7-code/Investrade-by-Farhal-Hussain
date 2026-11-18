import ContactContent from "../../model/systemAnalytics/contactModal.js";

const SINGLETON_ID = "site-contact";
const COLLECTIONS = new Set(["supportStats", "contactInfo", "faqs"]);
const ROOT_FIELDS = new Set(["badge", "heading", "subheading", "supportStats", "contactInfo", "faqs"]);
const MAX_LIST_ITEMS = 50;

const isPlainObject = (value) => value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

const sendError = (res, error, operation) => {
    if (error.name === "ValidationError" || error.name === "StrictModeError" || error.name === "CastError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "Contact content was created or updated concurrently. Please retry." });
    }

    console.error(`${operation}:`, error);
    return res.status(500).json({ success: false, message: "The Contact request could not be completed." });
};

const readRootPayload = (req) => {
    const payload = req.body?.contactPage ?? req.body;
    if (!isPlainObject(payload)) return { error: "Request body must be a JSON object." };

    const unknownFields = Object.keys(payload).filter((key) => !ROOT_FIELDS.has(key));
    if (unknownFields.length > 0) {
        return { error: `Unsupported Contact field: ${unknownFields.join(", ")}.` };
    }
    return { payload };
};

const readCollectionPayload = (collection, body, isCreate) => {
    if (!isPlainObject(body)) return { error: "Request body must be a JSON object." };

    const schema = ContactContent.schema.path("contactPage").schema.path(collection).schema;
    const allowedFields = new Set(
        Object.keys(schema.paths).filter((field) => !["_id", "createdAt", "updatedAt"].includes(field))
    );
    const unknownFields = Object.keys(body).filter((field) => !allowedFields.has(field));
    if (unknownFields.length > 0) {
        return { error: `Unsupported ${collection} field: ${unknownFields.join(", ")}.` };
    }
    if (Object.keys(body).length === 0) return { error: "At least one item field is required." };
    if (isCreate && body.id !== undefined && (typeof body.id !== "string" || body.id.trim().length > 100)) {
        return { error: "Item id must be a string of 100 characters or fewer." };
    }
    return { payload: body };
};

const findItemIndex = (items, itemId) => {
    const byId = items.findIndex((item) => item.id === itemId || item._id?.toString() === itemId);
    if (byId !== -1) return byId;
    if (!/^(0|[1-9]\d*)$/.test(itemId)) return -1;
    const index = Number(itemId);
    return index < items.length ? index : -1;
};

const getContact = () => ContactContent.findById(SINGLETON_ID);

const serializeContact = (document) => document.contactPage.toObject({ depopulate: true });

export const getContactContent = async (_req, res) => {
    try {
        const contact = await getContact();
        if (!contact) {
            return res.status(404).json({ success: false, message: "Contact content has not been created yet." });
        }
        return res.status(200).json({ success: true, contactPage: serializeContact(contact) });
    } catch (error) {
        return sendError(res, error, "Unable to load Contact content");
    }
};

export const createContactContent = async (req, res) => {
    const { payload, error } = readRootPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (payload.badge === undefined || payload.heading === undefined || payload.subheading === undefined) {
        return res.status(400).json({
            success: false,
            message: "badge, heading, and subheading are required when creating Contact content."
        });
    }

    try {
        if (await getContact()) {
            return res.status(409).json({ success: false, message: "Contact content already exists. Use PATCH to update it." });
        }
        const contact = await ContactContent.create({
            _id: SINGLETON_ID,
            contactPage: payload
        });
        return res.status(201).json({
            success: true,
            message: "Contact content created successfully.",
            contactPage: serializeContact(contact)
        });
    } catch (error) {
        return sendError(res, error, "Unable to create Contact content");
    }
};

export const replaceContactContent = async (req, res) => {
    const { payload, error } = readRootPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (payload.badge === undefined || payload.heading === undefined || payload.subheading === undefined) {
        return res.status(400).json({
            success: false,
            message: "badge, heading, and subheading are required when replacing Contact content."
        });
    }

    try {
        const contact = await getContact();
        if (!contact) {
            return res.status(404).json({ success: false, message: "Contact content has not been created yet." });
        }
        contact.contactPage.set(payload);
        await contact.save();
        return res.status(200).json({
            success: true,
            message: "Contact content replaced successfully.",
            contactPage: serializeContact(contact)
        });
    } catch (error) {
        return sendError(res, error, "Unable to replace Contact content");
    }
};

export const updateContactContent = async (req, res) => {
    const { payload, error } = readRootPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (Object.keys(payload).length === 0) {
        return res.status(400).json({ success: false, message: "Provide at least one Contact field to update." });
    }

    try {
        const contact = await getContact();
        if (!contact) {
            return res.status(404).json({ success: false, message: "Contact content has not been created yet." });
        }
        contact.contactPage.set({ ...contact.contactPage.toObject(), ...payload });
        await contact.save();
        return res.status(200).json({
            success: true,
            message: "Contact content updated successfully.",
            contactPage: serializeContact(contact)
        });
    } catch (error) {
        return sendError(res, error, "Unable to update Contact content");
    }
};

export const deleteContactContent = async (_req, res) => {
    try {
        const result = await ContactContent.deleteOne({ _id: SINGLETON_ID });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: "Contact content has not been created yet." });
        }
        return res.status(200).json({ success: true, message: "Contact content deleted successfully." });
    } catch (error) {
        return sendError(res, error, "Unable to delete Contact content");
    }
};

export const getContactCollection = async (req, res) => {
    const { collection } = req.params;
    if (!COLLECTIONS.has(collection)) {
        return res.status(404).json({ success: false, message: "Contact collection not found." });
    }

    try {
        const contact = await getContact();
        if (!contact) {
            return res.status(404).json({ success: false, message: "Contact content has not been created yet." });
        }
        const items = contact.contactPage[collection];
        return res.status(200).json({ success: true, collection, count: items.length, items });
    } catch (error) {
        return sendError(res, error, "Unable to load Contact collection");
    }
};

export const addContactCollectionItem = async (req, res) => {
    const { collection } = req.params;
    if (!COLLECTIONS.has(collection)) {
        return res.status(404).json({ success: false, message: "Contact collection not found." });
    }
    const { payload, error } = readCollectionPayload(collection, req.body, true);
    if (error) return res.status(400).json({ success: false, message: error });

    try {
        const contact = await getContact();
        if (!contact) {
            return res.status(404).json({ success: false, message: "Create Contact content before adding list items." });
        }
        const items = contact.contactPage[collection];
        if (items.length >= MAX_LIST_ITEMS) {
            return res.status(409).json({ success: false, message: `Contact lists are limited to ${MAX_LIST_ITEMS} items.` });
        }
        const item = items.create(payload);
        await item.validate();
        items.push(item);
        await contact.save();
        return res.status(201).json({
            success: true,
            item: items.at(-1),
            contactPage: serializeContact(contact)
        });
    } catch (error) {
        return sendError(res, error, "Unable to add Contact collection item");
    }
};

export const updateContactCollectionItem = async (req, res) => {
    const { collection, itemId } = req.params;
    if (!COLLECTIONS.has(collection)) {
        return res.status(404).json({ success: false, message: "Contact collection not found." });
    }
    const { payload, error } = readCollectionPayload(collection, req.body, false);
    if (error) return res.status(400).json({ success: false, message: error });

    try {
        const contact = await getContact();
        if (!contact) {
            return res.status(404).json({ success: false, message: "Contact content has not been created yet." });
        }
        const items = contact.contactPage[collection];
        const index = findItemIndex(items, itemId);
        if (index === -1) return res.status(404).json({ success: false, message: "Contact item not found." });

        items[index].set(payload);
        await items[index].validate();
        await contact.save();
        return res.status(200).json({
            success: true,
            item: items[index],
            contactPage: serializeContact(contact)
        });
    } catch (error) {
        return sendError(res, error, "Unable to update Contact collection item");
    }
};

export const deleteContactCollectionItem = async (req, res) => {
    const { collection, itemId } = req.params;
    if (!COLLECTIONS.has(collection)) {
        return res.status(404).json({ success: false, message: "Contact collection not found." });
    }

    try {
        const contact = await getContact();
        if (!contact) {
            return res.status(404).json({ success: false, message: "Contact content has not been created yet." });
        }
        const items = contact.contactPage[collection];
        const index = findItemIndex(items, itemId);
        if (index === -1) return res.status(404).json({ success: false, message: "Contact item not found." });

        items.splice(index, 1);
        await contact.save();
        return res.status(200).json({
            success: true,
            message: "Contact item deleted successfully.",
            contactPage: serializeContact(contact)
        });
    } catch (error) {
        return sendError(res, error, "Unable to delete Contact collection item");
    }
};