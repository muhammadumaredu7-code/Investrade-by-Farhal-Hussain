import Signal from "../model/Signal.js";

const activeStatuses = ["PENDING", "ACTIVE", "TP HIT"];
const targetKeys = ["tp1", "tp2", "tp3"];
const minimumRefreshIntervalMs = 5_000;
let lastRefreshStartedAt = 0;
let currentRefresh = null;

const extractPrices = (value) => {
    if (typeof value === "number") return Number.isFinite(value) ? [value] : [];
    const matches = String(value || "").match(/\d[\d,]*(?:\.\d+)?/g) || [];
    return matches
        .map((match) => Number(match.replace(/,/g, "")))
        .filter(Number.isFinite);
};

export const parseSignalPrice = (value) => extractPrices(value)[0] ?? null;

const parseEntryRange = (value) => {
    const prices = extractPrices(value).slice(0, 2);
    if (prices.length === 0) return null;
    return {
        low: Math.min(...prices),
        high: Math.max(...prices),
        isRange: prices.length === 2
    };
};

export const resolveTradingViewTicker = (pairValue, marketId = "forex") => {
    const pair = String(pairValue || "").trim().toUpperCase();
    if (!pair) return "";
    if (pair.includes(":")) return pair;

    const normalized = pair.replace(/[^A-Z0-9]/g, "");
    if (/^(XAU|GOLD)/.test(normalized)) {
        return marketId === "pmex" ? "COMEX:GC1!" : "OANDA:XAUUSD";
    }
    if (/^(XAG|SILVER)/.test(normalized)) {
        return marketId === "pmex" ? "COMEX:SI1!" : "OANDA:XAGUSD";
    }
    if (/^(BTC|BITCOIN)/.test(normalized)) return "BITSTAMP:BTCUSD";
    if (/^(ETH|ETHEREUM)/.test(normalized)) return "BITSTAMP:ETHUSD";
    if (/^USTEC/.test(normalized)) return "TVC:USTEC";
    if (/^NASDAQ/.test(normalized) && normalized.length > 6) return "TVC:NDQ";
    if (/^(CRUDEOIL|OIL)$/.test(normalized)) return "NYMEX:CL1!";
    if (/^(NATURALGAS|NGAS)$/.test(normalized)) return "NYMEX:NG1!";
    if (marketId === "psx") return `PSX:${normalized}`;
    if (/^[A-Z]{6}$/.test(normalized)) return `FX:${normalized}`;
    return "";
};

const isBuySignal = (signal) => !/SELL|SHORT/.test(String(signal.type || "").toUpperCase());

export const evaluateSignalAtPrice = (signal, currentPrice) => {
    const status = String(signal.status || "").toUpperCase();
    const configuredTargets = targetKeys
        .map((key) => ({ key, price: parseSignalPrice(signal[key]) }))
        .filter((target) => target.price !== null);
    const storedHits = configuredTargets
        .filter(({ key }) => signal[`${key}Hit`] === true)
        .map(({ key }) => key);
    if (["CLOSED", "SL HIT", "ALL TP HIT"].includes(status)) {
        return {
            status,
            closed: signal.closed === true || status !== "CLOSED",
            entryHit: signal.entryHit === true,
            tp1Hit: signal.tp1Hit === true,
            tp2Hit: signal.tp2Hit === true,
            tp3Hit: signal.tp3Hit === true
        };
    }

    const price = parseSignalPrice(currentPrice);
    const entry = parseEntryRange(signal.entry);
    if (price === null || entry === null) return null;

    const isBuy = isBuySignal(signal);
    const entryReached = signal.entryHit === true || (
        entry.isRange
            ? price >= entry.low && price <= entry.high
            : isBuy ? price >= entry.low : price <= entry.high
    );
    if (!entryReached) {
        return {
            status: "PENDING",
            closed: false,
            entryHit: false,
            tp1Hit: signal.tp1Hit === true,
            tp2Hit: signal.tp2Hit === true,
            tp3Hit: signal.tp3Hit === true
        };
    }

    const stopLoss = parseSignalPrice(signal.sl);
    if (stopLoss !== null && (isBuy ? price <= stopLoss : price >= stopLoss)) {
        return {
            status: "SL HIT",
            closed: true,
            entryHit: true,
            tp1Hit: storedHits.includes("tp1"),
            tp2Hit: storedHits.includes("tp2"),
            tp3Hit: storedHits.includes("tp3")
        };
    }

    const reachedTargets = configuredTargets
        .filter(({ price: targetPrice }) => (isBuy ? price >= targetPrice : price <= targetPrice))
        .map(({ key }) => key);
    const hitTargets = targetKeys.filter((key) => storedHits.includes(key) || reachedTargets.includes(key));
    const allTargetsHit = configuredTargets.length > 0
        && configuredTargets.every(({ key }) => hitTargets.includes(key));

    return {
        status: allTargetsHit ? "ALL TP HIT" : hitTargets.length > 0 ? "TP HIT" : "ACTIVE",
        closed: allTargetsHit,
        entryHit: true,
        tp1Hit: hitTargets.includes("tp1"),
        tp2Hit: hitTargets.includes("tp2"),
        tp3Hit: hitTargets.includes("tp3")
    };
};

export const scannerMarketForTicker = (ticker) => {
    const prefix = ticker.split(":")[0];
    if (prefix === "PSX") return "pakistan";
    if (prefix === "FX") return "forex";
    if (["BITSTAMP", "BINANCE", "COINBASE"].includes(prefix)) return "crypto";
    if (["OANDA", "COMEX", "NYMEX", "CME", "BLACKBULL", "PEPPERSTONE"].includes(prefix)) return "cfd";
    return "america";
};

const fetchMarketPrices = async (market, tickers) => {
    const body = JSON.stringify({
        symbols: { tickers, query: { types: [] } },
        columns: ["close"]
    });

    for (let attempt = 0; attempt < 2; attempt += 1) {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 12_000);
        try {
            const response = await fetch(`https://scanner.tradingview.com/${market}/scan`, {
                method: "POST",
                signal: controller.signal,
                headers: { "Content-Type": "application/json" },
                body
            });
            if (!response.ok) {
                throw new Error(`TradingView ${market} scan failed (HTTP ${response.status}).`);
            }
            const result = await response.json();
            return new Map((Array.isArray(result?.data) ? result.data : [])
                .filter((row) => row?.s && Array.isArray(row.d))
                .map((row) => [String(row.s).toUpperCase(), parseSignalPrice(row.d[0])]));
        } catch (error) {
            if (attempt === 0 && error instanceof TypeError) {
                await new Promise((resolve) => setTimeout(resolve, 300));
                continue;
            }
            throw error;
        } finally {
            clearTimeout(timeoutId);
        }
    }

    return new Map();
};

const hasOutcomeChanged = (signal, outcome) => (
    signal.status !== outcome.status
    || signal.closed !== outcome.closed
    || signal.entryHit !== outcome.entryHit
    || signal.tp1Hit !== outcome.tp1Hit
    || signal.tp2Hit !== outcome.tp2Hit
    || signal.tp3Hit !== outcome.tp3Hit
);

export const refreshOpenSignals = async () => {
    const signals = await Signal.find({
        status: { $in: activeStatuses },
        closed: { $ne: true }
    });
    const grouped = new Map();
    for (const signal of signals) {
        const ticker = resolveTradingViewTicker(signal.pair, signal.marketId);
        if (!ticker) continue;
        const market = scannerMarketForTicker(ticker);
        if (!grouped.has(market)) grouped.set(market, new Map());
        grouped.get(market).set(ticker, [...(grouped.get(market).get(ticker) || []), signal]);
    }

    await Promise.all([...grouped.entries()].map(async ([market, tickersBySignal]) => {
        const tickers = [...tickersBySignal.keys()];
        try {
            const prices = await fetchMarketPrices(market, tickers);
            for (const [ticker, tickerSignals] of tickersBySignal.entries()) {
                const price = prices.get(ticker);
                if (price === null || price === undefined) continue;
                for (const signal of tickerSignals) {
                    const outcome = evaluateSignalAtPrice(signal, price);
                    if (!outcome || !hasOutcomeChanged(signal, outcome)) continue;
                    const update = await Signal.updateOne({
                        _id: signal._id,
                        pair: signal.pair,
                        entry: signal.entry,
                        tp1: signal.tp1,
                        tp2: signal.tp2,
                        tp3: signal.tp3,
                        sl: signal.sl,
                        status: { $in: activeStatuses }
                    }, { $set: outcome }, { runValidators: true });
                    if (update.matchedCount > 0) Object.assign(signal, outcome);
                }
            }
        } catch (error) {
            console.error(`Unable to refresh live signals from TradingView ${market}.`, error);
        }
    }));
};

export const refreshOpenSignalsIfDue = async () => {
    if (currentRefresh) return currentRefresh;
    if (Date.now() - lastRefreshStartedAt < minimumRefreshIntervalMs) return;

    lastRefreshStartedAt = Date.now();
    currentRefresh = refreshOpenSignals();
    try {
        await currentRefresh;
    } catch (error) {
        lastRefreshStartedAt = 0;
        throw error;
    } finally {
        currentRefresh = null;
    }
};

export const startSignalMonitor = (intervalMs = 5_000) => {
    let isRefreshing = false;
    const run = async () => {
        if (isRefreshing) return;
        isRefreshing = true;
        try {
            await refreshOpenSignalsIfDue();
        } catch (error) {
            console.error("Unable to refresh open signals.", error);
        } finally {
            isRefreshing = false;
        }
    };

    void run();
    const intervalId = setInterval(run, intervalMs);
    intervalId.unref?.();
    return intervalId;
};
