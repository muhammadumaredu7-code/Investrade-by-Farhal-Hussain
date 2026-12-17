import MulticardsContent from "../../model/systemAnalytics/multicardsModal.js";

const SINGLETON_ID = "site-multicards";
const ROOT_FIELDS = new Set(["hero", "services", "freeSignals", "partnerSection"]);
const COLLECTIONS = new Set(["services", "freeSignals.steps", "partnerSection.benefits"]);
const MAX_ITEMS = 20;

const isPlainObject = (value) => value !== null
    && typeof value === "object"
    && !Array.isArray(value)
    && (Object.getPrototypeOf(value) === Object.prototype || Object.getPrototypeOf(value) === null);

const sendError = (res, error, operation) => {
    if (error.name === "ValidationError" || error.name === "StrictModeError" || error.name === "CastError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "Multicards content was changed concurrently. Please retry." });
    }
    console.error(`${operation}:`, error);
    return res.status(500).json({ success: false, message: "The Multicards request could not be completed." });
};

const findDocument = () => MulticardsContent.findById(SINGLETON_ID);

const serialize = (document) => document.multicardsPage.toObject({ depopulate: true });

const readPayload = (req) => {
    const payload = req.body?.multicardsPage ?? req.body;
    if (!isPlainObject(payload)) return { error: "Request body must be a JSON object." };
    const unknownFields = Object.keys(payload).filter((field) => !ROOT_FIELDS.has(field));
    if (unknownFields.length) return { error: `Unsupported Multicards field: ${unknownFields.join(", ")}.` };
    return { payload };
};

const getNestedItems = (page, collection) => {
    if (collection === "services") return page.services;
    if (collection === "freeSignals.steps") return page.freeSignals.steps;
    if (collection === "partnerSection.benefits") return page.partnerSection.benefits;
    return null;
};

const findItemIndex = (items, itemId) => {
    const indexById = items.findIndex((item) => item.id === itemId || item._id?.toString() === itemId);
    if (indexById !== -1) return indexById;
    if (!/^(0|[1-9]\d*)$/.test(itemId)) return -1;
    const numericIndex = Number(itemId);
    return numericIndex < items.length ? numericIndex : -1;
};

const defaultPage = () => ({
    hero: {
        badge: "Investrade Institutional Suite",
        headingStatic: "Dominate The Markets With",
        headingHighlight: "Bull-Grade Precision",
        subtitle: "Instant ECN account activation, high-accuracy VIP sniper signals, autonomous HFT AI bots, and audited PAMM wealth management—built for serious traders."
    },
    services: [
        { id: "account-opening", href: "/account-opening", title: "Account Opening", badge: "0.0 Pips • Instant KYC", subtitle: "Zero-Friction Onboarding", description: "Open an institutional Investrade ECN vault in under 45 seconds with biometric KYC verification and direct Tier-1 liquidity bridges.", highlights: ["0.0 Pip Raw Bullion & FX Spreads", "Instant USDT, Wire & Card Funding", "Segregated Multi-Sig Vault Custody"], cta: "Open Account" },
        { id: "vip-signals", href: "/vip-groups", title: "VIP Signals", badge: "95.4% Win Rate", subtitle: "Institutional Order-Flow", description: "Precision sniper entries, multi-tier take-profit targets, and dynamic stop-loss alerts engineered by Investrade senior market quants.", highlights: ["Instant Telegram & App Push Alerts", "Exact Entry, SL & 3 TP Liquidity Zones", "Gold (XAUUSD), Indices & Major FX"], cta: "View VIP Groups" },
        { id: "ai-trading-bot", href: "/products", title: "AI Trading Bot", badge: "1.4ms Neural Exec", subtitle: "Autonomous HFT Engine", description: "Deploy Investrade’s self-adapting neural algorithm that scans dark-pool liquidity 24/7 with built-in AI drawdown protection.", highlights: ["Sub-Millisecond Cloud Execution", "Dynamic Volatility Drawdown Shield", "24/7 AI Market Liquidity Scan"], cta: "View AI Bots" },
        { id: "account-management", href: "/account-management", title: "Account Management", badge: "22.8% Avg Monthly ROI", subtitle: "Audited Wealth Growth", description: "Access regulated-style PAMM risk orchestration, led by Investrade portfolio strategists with quarterly audited performance reports.", highlights: ["Restricted & Non-Withdrawal Account Access", "Institutional Risk Allocation", "Guaranteed Strategy Transparency"], cta: "Managed Account" }
    ],
    freeSignals: {
        badge: "Zero Monthly Fee • Lifetime Access",
        title: "How to Get",
        titleHighlight: "Free Signals",
        description: "Follow these 3 simple steps to join the Investrade Free & VIP Signal Channel without paying any subscription fee.",
        accountButtonLabel: "Step 1: Open Account",
        contactButtonLabel: "Contact Now",
        steps: [
            { id: "signal-step-1", step: "01", title: "Open Verified Partner Account", desc: "Create your free Investrade ECN trading account using our official partner link in under 45 seconds.", badge: "Free Registration" },
            { id: "signal-step-2", step: "02", title: "Deposit & Submit Trader UID", desc: "Fund your own personal trading wallet ($50+ min) and share your Account UID with our verification desk.", badge: "100% Your Funds" },
            { id: "signal-step-3", step: "03", title: "Unlock Lifetime Free VIP Signals", desc: "Get instant lifetime access to daily XAU/USD, Forex & Indices sniper signals with zero monthly subscription.", badge: "Instant Access" }
        ]
    },
    partnerSection: {
        badge: "Partnership Program",
        title: "Want to join the",
        titleHighlight: "Investrade IB & Dealership Program?",
        description: "Partner with Investrade to introduce clients, build your network and grow a professional trading business with transparent support.",
        buttonLabel: "Apply as a Partner",
        whatsappNumber: "+923001234567",
        whatsappMessage: "Hi! Investrade, I want to join IB & Dealership Programm. Give me complete Guidane about this topic",
        benefits: [
            { id: "partner-benefit-1", title: "Competitive Revenue", desc: "Earn attractive commissions from client trading activity." },
            { id: "partner-benefit-2", title: "Dedicated Support", desc: "Get guidance, onboarding and a professional partnership team." },
            { id: "partner-benefit-3", title: "Grow Together", desc: "Build a long-term partnership with clear and scalable opportunities." }
        ]
    }
});

export const seedMulticardsIfEmpty = async () => {
    if (await findDocument()) return;
    await MulticardsContent.create({ _id: SINGLETON_ID, multicardsPage: defaultPage() });
};

export const getMulticardsContent = async (_req, res) => {
    try {
        const document = await findDocument();
        if (!document) return res.status(404).json({ success: false, message: "Multicards content has not been created yet." });
        return res.status(200).json({ success: true, multicardsPage: serialize(document) });
    } catch (error) {
        return sendError(res, error, "Unable to load Multicards content");
    }
};

export const createMulticardsContent = async (req, res) => {
    const { payload, error } = readPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (Object.keys(payload).length === 0) return res.status(400).json({ success: false, message: "Provide Multicards content." });
    try {
        if (await findDocument()) return res.status(409).json({ success: false, message: "Multicards content already exists. Use PATCH to update it." });
        const document = await MulticardsContent.create({ _id: SINGLETON_ID, multicardsPage: payload });
        return res.status(201).json({ success: true, message: "Multicards content created successfully.", multicardsPage: serialize(document) });
    } catch (error) {
        return sendError(res, error, "Unable to create Multicards content");
    }
};

export const updateMulticardsContent = async (req, res) => {
    const { payload, error } = readPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    if (Object.keys(payload).length === 0) return res.status(400).json({ success: false, message: "Provide at least one Multicards field." });
    try {
        const document = await findDocument();
        if (!document) return res.status(404).json({ success: false, message: "Multicards content has not been created yet." });
        document.multicardsPage.set({ ...document.multicardsPage.toObject(), ...payload });
        await document.save();
        return res.status(200).json({ success: true, message: "Multicards content updated successfully.", multicardsPage: serialize(document) });
    } catch (error) {
        return sendError(res, error, "Unable to update Multicards content");
    }
};

export const replaceMulticardsContent = async (req, res) => {
    const { payload, error } = readPayload(req);
    if (error) return res.status(400).json({ success: false, message: error });
    try {
        const document = await findDocument();
        if (!document) return res.status(404).json({ success: false, message: "Multicards content has not been created yet." });
        document.multicardsPage = payload;
        await document.save();
        return res.status(200).json({ success: true, message: "Multicards content replaced successfully.", multicardsPage: serialize(document) });
    } catch (error) {
        return sendError(res, error, "Unable to replace Multicards content");
    }
};

export const deleteMulticardsContent = async (_req, res) => {
    try {
        const result = await MulticardsContent.deleteOne({ _id: SINGLETON_ID });
        if (!result.deletedCount) return res.status(404).json({ success: false, message: "Multicards content has not been created yet." });
        return res.status(200).json({ success: true, message: "Multicards content deleted successfully." });
    } catch (error) {
        return sendError(res, error, "Unable to delete Multicards content");
    }
};

export const getMulticardsCollection = async (req, res) => {
    if (!COLLECTIONS.has(req.params.collection)) return res.status(404).json({ success: false, message: "Multicards collection not found." });
    try {
        const document = await findDocument();
        if (!document) return res.status(404).json({ success: false, message: "Multicards content has not been created yet." });
        const items = getNestedItems(document.multicardsPage, req.params.collection);
        return res.status(200).json({ success: true, collection: req.params.collection, count: items.length, items });
    } catch (error) {
        return sendError(res, error, "Unable to load Multicards collection");
    }
};

export const addMulticardsCollectionItem = async (req, res) => {
    const { collection } = req.params;
    if (!COLLECTIONS.has(collection)) return res.status(404).json({ success: false, message: "Multicards collection not found." });
    if (!isPlainObject(req.body) || Object.keys(req.body).length === 0) return res.status(400).json({ success: false, message: "Provide at least one item field." });
    try {
        const document = await findDocument();
        if (!document) return res.status(404).json({ success: false, message: "Multicards content has not been created yet." });
        const items = getNestedItems(document.multicardsPage, collection);
        if (items.length >= MAX_ITEMS) return res.status(409).json({ success: false, message: `Multicards lists support at most ${MAX_ITEMS} items.` });
        items.push(req.body);
        await document.save();
        return res.status(201).json({ success: true, item: items.at(-1), multicardsPage: serialize(document) });
    } catch (error) {
        return sendError(res, error, "Unable to add Multicards collection item");
    }
};

export const updateMulticardsCollectionItem = async (req, res) => {
    const { collection, itemId } = req.params;
    if (!COLLECTIONS.has(collection)) return res.status(404).json({ success: false, message: "Multicards collection not found." });
    if (!isPlainObject(req.body) || Object.keys(req.body).length === 0) return res.status(400).json({ success: false, message: "Provide at least one item field." });
    try {
        const document = await findDocument();
        if (!document) return res.status(404).json({ success: false, message: "Multicards content has not been created yet." });
        const items = getNestedItems(document.multicardsPage, collection);
        const index = findItemIndex(items, itemId);
        if (index === -1) return res.status(404).json({ success: false, message: "Multicards item not found." });
        items[index].set(req.body);
        await document.save();
        return res.status(200).json({ success: true, item: items[index], multicardsPage: serialize(document) });
    } catch (error) {
        return sendError(res, error, "Unable to update Multicards collection item");
    }
};

export const deleteMulticardsCollectionItem = async (req, res) => {
    const { collection, itemId } = req.params;
    if (!COLLECTIONS.has(collection)) return res.status(404).json({ success: false, message: "Multicards collection not found." });
    try {
        const document = await findDocument();
        if (!document) return res.status(404).json({ success: false, message: "Multicards content has not been created yet." });
        const items = getNestedItems(document.multicardsPage, collection);
        const index = findItemIndex(items, itemId);
        if (index === -1) return res.status(404).json({ success: false, message: "Multicards item not found." });
        items.splice(index, 1);
        await document.save();
        return res.status(200).json({ success: true, message: "Multicards item deleted successfully.", multicardsPage: serialize(document) });
    } catch (error) {
        return sendError(res, error, "Unable to delete Multicards collection item");
    }
};
