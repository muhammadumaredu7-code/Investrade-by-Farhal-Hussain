import AboutContent from "../../model/systemAnalytics/aboutModal.js";
import aboutDefaults from "../../config/aboutDefaults.js";

const SINGLETON_ID = "site-about";
const SECTION_NAMES = new Set(["aboutSection", "aboutPage"]);
const COLLECTIONS = {
    aboutSection: new Set(["features"]),
    aboutPage: new Set(["stats", "detailedStory", "values", "timeline"])
};
const MAX_LIST_ITEMS = 50;
const MAX_FEATURES = 30;
const ROOT_FIELDS = new Set(["aboutSection", "aboutPage"]);

const isPlainObject = (value) => value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

const sendError = (res, error, operation) => {
    if (error.name === "ValidationError" || error.name === "StrictModeError" || error.name === "CastError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "About content was created or updated concurrently. Please retry." });
    }

    console.error(`${operation}:`, error);
    return res.status(500).json({ success: false, message: "The About request could not be completed." });
};

const readRootPayload = (req) => {
    const payload = req.body?.aboutData ?? req.body;
    if (!isPlainObject(payload)) return { error: "Request body must be a JSON object." };

    const unknownFields = Object.keys(payload).filter((key) => !ROOT_FIELDS.has(key));
    if (unknownFields.length > 0) {
        return { error: `Unsupported About field: ${unknownFields.join(", ")}.` };
    }
    for (const section of Object.keys(payload)) {
        if (!isPlainObject(payload[section])) {
            return { error: `${section} must be a JSON object.` };
        }
    }
    return { payload };
};

const validateRootSections = (res, payload) => {
    for (const [section, value] of Object.entries(payload)) {
        const schema = AboutContent.schema.path(section).schema;
        const unsupported = Object.keys(value).filter((field) => !schema.path(field));
        if (unsupported.length > 0) {
            res.status(400).json({
                success: false,
                message: `Unsupported ${section} field: ${unsupported.join(", ")}.`
            });
            return false;
        }
    }
    return true;
};

const getCollection = (section, collection) => (
    SECTION_NAMES.has(section) && COLLECTIONS[section].has(collection)
);

const getArraySchema = (section, collection) => (
    AboutContent.schema.path(section).schema.path(collection)
);

const readCollectionPayload = (section, collection, body, isCreate) => {
    if (!isPlainObject(body)) return { error: "Request body must be a JSON object." };

    if (section === "aboutSection") {
        const unknownFields = Object.keys(body).filter((key) => key !== "value");
        if (unknownFields.length > 0) {
            return { error: `Unsupported feature field: ${unknownFields.join(", ")}. Use { "value": "..." }.` };
        }
        if (typeof body.value !== "string" || !body.value.trim() || body.value.trim().length > 240) {
            return { error: "Feature value is required and must be 240 characters or fewer." };
        }
        return { value: body.value.trim() };
    }

    const schema = getArraySchema(section, collection).schema;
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
    const byId = items.findIndex((item) => item?.id === itemId || item?._id?.toString() === itemId);
    if (byId !== -1) return byId;
    if (!/^(0|[1-9]\d*)$/.test(itemId)) return -1;
    const index = Number(itemId);
    return index < items.length ? index : -1;
};

const findAboutContent = () => AboutContent.findById(SINGLETON_ID);

export const seedAboutIfEmpty = async () => {
    if (await findAboutContent()) return;
    await AboutContent.create({ _id: SINGLETON_ID, ...aboutDefaults });
};

export const getAboutContent = async (_req, res) => {
    try {
        const about = await findAboutContent();
        if (!about) return res.status(404).json({ success: false, message: "About content has not been created yet." });
        return res.status(200).json({
            success: true,
            aboutSection: about.aboutSection,
            aboutPage: about.aboutPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to load About content");
    }
};

export const createAboutContent = async (req, res) => {
    const { payload, error } = readRootPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (!payload.aboutSection || !payload.aboutPage) {
        return res.status(400).json({
            success: false,
            message: "Both aboutSection and aboutPage are required when creating About content."
        });
    }
    if (!validateRootSections(res, payload)) return;

    try {
        if (await findAboutContent()) {
            return res.status(409).json({ success: false, message: "About content already exists. Use PATCH to update it." });
        }
        const about = await AboutContent.create({ _id: SINGLETON_ID, ...payload });
        return res.status(201).json({
            success: true,
            message: "About content created successfully.",
            aboutSection: about.aboutSection,
            aboutPage: about.aboutPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to create About content");
    }
};

export const replaceAboutContent = async (req, res) => {
    const { payload, error } = readRootPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (!payload.aboutSection || !payload.aboutPage) {
        return res.status(400).json({
            success: false,
            message: "Both aboutSection and aboutPage are required when replacing About content."
        });
    }
    if (!validateRootSections(res, payload)) return;

    try {
        const about = await findAboutContent();
        if (!about) return res.status(404).json({ success: false, message: "About content has not been created yet." });
        about.set(payload);
        await about.save();
        return res.status(200).json({
            success: true,
            message: "About content replaced successfully.",
            aboutSection: about.aboutSection,
            aboutPage: about.aboutPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to replace About content");
    }
};

export const updateAboutContent = async (req, res) => {
    const { payload, error } = readRootPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (Object.keys(payload).length === 0) {
        return res.status(400).json({ success: false, message: "Provide at least one About section to update." });
    }
    if (!validateRootSections(res, payload)) return;

    try {
        const about = await findAboutContent();
        if (!about) return res.status(404).json({ success: false, message: "About content has not been created yet." });
        for (const [section, value] of Object.entries(payload)) {
            const nextSection = { ...about[section].toObject(), ...value };
            if (section === "aboutPage" && isPlainObject(value.hero)) {
                nextSection.hero = { ...about.aboutPage.hero.toObject(), ...value.hero };
            }
            about.set(section, nextSection);
        }
        await about.save();
        return res.status(200).json({
            success: true,
            message: "About content updated successfully.",
            aboutSection: about.aboutSection,
            aboutPage: about.aboutPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to update About content");
    }
};

export const deleteAboutContent = async (_req, res) => {
    try {
        const result = await AboutContent.deleteOne({ _id: SINGLETON_ID });
        if (result.deletedCount === 0) {
            return res.status(404).json({ success: false, message: "About content has not been created yet." });
        }
        return res.status(200).json({ success: true, message: "About content deleted successfully." });
    } catch (error) {
        return sendError(res, error, "Unable to delete About content");
    }
};

export const getAboutCollection = async (req, res) => {
    const { section, collection } = req.params;
    if (!getCollection(section, collection)) {
        return res.status(404).json({ success: false, message: "About collection not found." });
    }

    try {
        const about = await findAboutContent();
        if (!about) return res.status(404).json({ success: false, message: "About content has not been created yet." });
        const items = about[section][collection];
        return res.status(200).json({ success: true, section, collection, count: items.length, items });
    } catch (error) {
        return sendError(res, error, "Unable to load About collection");
    }
};

export const addAboutCollectionItem = async (req, res) => {
    const { section, collection } = req.params;
    if (!getCollection(section, collection)) {
        return res.status(404).json({ success: false, message: "About collection not found." });
    }
    const result = readCollectionPayload(section, collection, req.body, true);
    if (result.error) return res.status(400).json({ success: false, message: result.error });

    try {
        const about = await findAboutContent();
        if (!about) return res.status(404).json({ success: false, message: "Create About content before adding list items." });
        const items = about[section][collection];
        const limit = section === "aboutSection" ? MAX_FEATURES : MAX_LIST_ITEMS;
        if (items.length >= limit) {
            return res.status(409).json({ success: false, message: `This About list is limited to ${limit} items.` });
        }

        if (section === "aboutSection") {
            items.push(result.value);
        } else {
            const item = items.create(result.payload);
            await item.validate();
            items.push(item);
        }
        await about.save();
        return res.status(201).json({
            success: true,
            item: items.at(-1),
            section,
            collection,
            aboutSection: about.aboutSection,
            aboutPage: about.aboutPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to add About collection item");
    }
};

export const updateAboutCollectionItem = async (req, res) => {
    const { section, collection, itemId } = req.params;
    if (!getCollection(section, collection)) {
        return res.status(404).json({ success: false, message: "About collection not found." });
    }
    const result = readCollectionPayload(section, collection, req.body, false);
    if (result.error) return res.status(400).json({ success: false, message: result.error });

    try {
        const about = await findAboutContent();
        if (!about) return res.status(404).json({ success: false, message: "About content has not been created yet." });
        const items = about[section][collection];
        const index = findItemIndex(items, itemId);
        if (index === -1) return res.status(404).json({ success: false, message: "About item not found." });

        if (section === "aboutSection") {
            items[index] = result.value;
        } else {
            items[index].set(result.payload);
            await items[index].validate();
        }
        await about.save();
        return res.status(200).json({
            success: true,
            item: items[index],
            section,
            collection,
            aboutSection: about.aboutSection,
            aboutPage: about.aboutPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to update About collection item");
    }
};

export const deleteAboutCollectionItem = async (req, res) => {
    const { section, collection, itemId } = req.params;
    if (!getCollection(section, collection)) {
        return res.status(404).json({ success: false, message: "About collection not found." });
    }

    try {
        const about = await findAboutContent();
        if (!about) return res.status(404).json({ success: false, message: "About content has not been created yet." });
        const items = about[section][collection];
        const index = findItemIndex(items, itemId);
        if (index === -1) return res.status(404).json({ success: false, message: "About item not found." });

        items.splice(index, 1);
        await about.save();
        return res.status(200).json({
            success: true,
            message: "About item deleted successfully.",
            section,
            collection,
            aboutSection: about.aboutSection,
            aboutPage: about.aboutPage
        });
    } catch (error) {
        return sendError(res, error, "Unable to delete About collection item");
    }
};