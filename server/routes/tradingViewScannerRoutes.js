import express from "express";
import { adminAuth, protect } from "../middleware/Auth.js";

const allowedMarkets = new Set(["america", "cfd", "crypto", "forex", "india", "pakistan"]);
const allowedFilterOperations = new Set(["equal", "in_range", "match"]);
const allowedRequestFields = new Set(["columns", "filter", "range", "sort", "symbols"]);
const MAX_SCANNER_REQUEST_BYTES = 32 * 1024;
const MAX_SCANNER_ROWS = 200;

const isStringList = (value, { min = 1, max = 30, maxLength = 80 } = {}) => (
    Array.isArray(value)
    && value.length >= min
    && value.length <= max
    && value.every((item) => typeof item === "string" && item.length > 0 && item.length <= maxLength)
);

export const isValidScannerRequest = (body) => {
    if (!body || typeof body !== "object" || Array.isArray(body)) return false;
    if (Buffer.byteLength(JSON.stringify(body), "utf8") > MAX_SCANNER_REQUEST_BYTES) return false;
    if (Object.keys(body).some((key) => !allowedRequestFields.has(key))) return false;
    if (!isStringList(body.columns)) return false;

    const hasTickers = body.symbols !== undefined;
    if (hasTickers) {
        const { symbols } = body;
        if (!symbols || typeof symbols !== "object" || Array.isArray(symbols)) return false;
        if (!isStringList(symbols.tickers, { max: 100, maxLength: 80 })) return false;
        if (symbols.query !== undefined) {
            const { query } = symbols;
            if (!query || typeof query !== "object" || Array.isArray(query)) return false;
            if (query.types !== undefined && !isStringList(query.types, { min: 0, max: 50 })) return false;
        }
    }

    const hasFilters = body.filter !== undefined;
    if (hasFilters) {
        if (!Array.isArray(body.filter) || body.filter.length < 1 || body.filter.length > 10) return false;
        if (!body.filter.every((filter) => (
            filter
            && typeof filter === "object"
            && typeof filter.left === "string"
            && filter.left.length <= 80
            && allowedFilterOperations.has(filter.operation)
            && typeof filter.right === "string"
            && filter.right.length <= 120
        ))) return false;
    }
    if (!hasTickers && !hasFilters) return false;

    if (body.range !== undefined) {
        if (!Array.isArray(body.range) || body.range.length !== 2) return false;
        const [start, end] = body.range;
        if (
            !Number.isInteger(start)
            || !Number.isInteger(end)
            || start < 0
            || end < start
            || end > MAX_SCANNER_ROWS
        ) return false;
    }

    return true;
};

export const createTradingViewScannerRouter = ({
    fetchImpl = globalThis.fetch,
    authMiddleware = [protect, adminAuth]
} = {}) => {
    const router = express.Router();
    router.use(...authMiddleware);

    router.post("/:market/scan", async (req, res) => {
        const market = req.params.market.toLowerCase();
        if (!allowedMarkets.has(market)) {
            return res.status(400).json({ success: false, message: "Unsupported market scanner." });
        }
        if (!isValidScannerRequest(req.body)) {
            return res.status(400).json({ success: false, message: "Invalid market scanner request." });
        }

        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 10_000);
        try {
            const upstream = await fetchImpl(`https://scanner.tradingview.com/${market}/scan`, {
                method: "POST",
                signal: controller.signal,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(req.body)
            });

            if (!upstream.ok) {
                if (upstream.status === 429 && upstream.headers.get("retry-after")) {
                    res.set("Retry-After", upstream.headers.get("retry-after"));
                }
                return res.status(upstream.status).json({
                    success: false,
                    message: `TradingView scanner request failed with status ${upstream.status}.`
                });
            }

            const responseText = await upstream.text();
            try {
                return res.status(200).json(JSON.parse(responseText));
            } catch {
                return res.status(502).json({
                    success: false,
                    message: "TradingView scanner returned an invalid response."
                });
            }
        } catch (error) {
            if (error?.name === "AbortError") {
                return res.status(504).json({ success: false, message: "TradingView scanner request timed out." });
            }
            console.error("TradingView scanner request failed.", error);
            return res.status(502).json({ success: false, message: "TradingView scanner is temporarily unavailable." });
        } finally {
            clearTimeout(timeoutId);
        }
    });

    return router;
};

export default createTradingViewScannerRouter();
