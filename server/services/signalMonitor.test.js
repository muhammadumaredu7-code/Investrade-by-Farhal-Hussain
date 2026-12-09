import assert from "node:assert/strict";
import { test } from "node:test";
import Signal from "../model/Signal.js";
import {
    evaluateSignalAtPrice,
    parseSignalPrice,
    refreshOpenSignals,
    resolveTradingViewTicker,
    scannerMarketForTicker
} from "./signalMonitor.js";

const baseSignal = {
    marketId: "forex",
    type: "BUY / LONG",
    entry: "1.0850 - 1.0800",
    tp1: "1.0900",
    tp2: "1.0950",
    tp3: "1.1000",
    sl: "1.0750",
    status: "PENDING",
    entryHit: false,
    tp1Hit: false,
    tp2Hit: false,
    tp3Hit: false,
    closed: false
};

test("parses currencies and entry zones for monitored signals", () => {
    assert.equal(parseSignalPrice("$2,720.50"), 2720.5);
    assert.equal(resolveTradingViewTicker("EUR/USD", "forex"), "FX:EURUSD");
    assert.equal(resolveTradingViewTicker("Gold", "forex"), "OANDA:XAUUSD");
    assert.equal(resolveTradingViewTicker("Gold", "pmex"), "COMEX:GC1!");
    assert.equal(scannerMarketForTicker("BLACKBULL:XAUUSD"), "cfd");
    assert.equal(scannerMarketForTicker("PEPPERSTONE:XAUUSD"), "cfd");
});

test("entry zones activate only at prices inside the inclusive range", () => {
    assert.equal(evaluateSignalAtPrice(baseSignal, 1.0825).status, "ACTIVE");
    assert.equal(evaluateSignalAtPrice(baseSignal, 1.086).status, "PENDING");
    assert.equal(evaluateSignalAtPrice(baseSignal, 1.079).status, "PENDING");
    assert.equal(evaluateSignalAtPrice(baseSignal, 1.074).status, "PENDING");
});

test("each target remains hit cumulatively and all targets close the signal", () => {
    const firstTarget = evaluateSignalAtPrice({ ...baseSignal, entryHit: true }, 1.091);
    assert.equal(firstTarget.status, "TP HIT");
    assert.equal(firstTarget.tp1Hit, true);
    assert.equal(firstTarget.tp2Hit, false);

    const secondTarget = evaluateSignalAtPrice({
        ...baseSignal,
        entryHit: true,
        status: "TP HIT",
        tp1Hit: true
    }, 1.096);
    assert.equal(secondTarget.status, "TP HIT");
    assert.equal(secondTarget.tp1Hit, true);
    assert.equal(secondTarget.tp2Hit, true);
    assert.equal(secondTarget.tp3Hit, false);

    const finalTarget = evaluateSignalAtPrice({
        ...baseSignal,
        entryHit: true,
        status: "TP HIT",
        tp1Hit: true,
        tp2Hit: true
    }, 1.101);
    assert.equal(finalTarget.status, "ALL TP HIT");
    assert.equal(finalTarget.closed, true);
    assert.equal(finalTarget.tp3Hit, true);
});

test("stop loss closes an entered signal while preserving earlier target hits", () => {
    const outcome = evaluateSignalAtPrice({
        ...baseSignal,
        entryHit: true,
        status: "TP HIT",
        tp1Hit: true
    }, 1.074);
    assert.equal(outcome.status, "SL HIT");
    assert.equal(outcome.closed, true);
    assert.equal(outcome.tp1Hit, true);
    assert.equal(outcome.tp2Hit, false);
});

test("sell signals evaluate their entry, targets, and stop loss in reverse", () => {
    const sellSignal = {
        ...baseSignal,
        type: "SELL / SHORT",
        entry: "1.0850",
        sl: "1.0900",
        tp1: "1.0800",
        tp2: "1.0750",
        tp3: "1.0700"
    };
    assert.equal(evaluateSignalAtPrice(sellSignal, 1.084).status, "ACTIVE");
    assert.equal(evaluateSignalAtPrice({ ...sellSignal, entryHit: true }, 1.079).status, "TP HIT");
    assert.equal(evaluateSignalAtPrice({ ...sellSignal, entryHit: true }, 1.091).status, "SL HIT");
});

test("live market transitions are persisted for the shared admin and client feed", async () => {
    const signal = {
        _id: "signal-1",
        marketId: "forex",
        pair: "Gold",
        type: "BUY / LONG",
        entry: "3781 - 3785",
        tp1: "3790",
        tp2: "3795",
        tp3: "3798",
        sl: "3770",
        status: "PENDING",
        entryHit: false,
        tp1Hit: false,
        tp2Hit: false,
        tp3Hit: false,
        closed: false
    };
    const updates = [];
    const originalFind = Signal.find;
    const originalUpdateOne = Signal.updateOne;
    const originalFetch = globalThis.fetch;
    let currentPrice = 3783;

    Signal.find = async () => [signal];
    Signal.updateOne = async (_filter, update) => {
        updates.push(update.$set);
        return { matchedCount: 1 };
    };
    globalThis.fetch = async (url, options) => {
        assert.match(url, /\/cfd\/scan$/);
        assert.equal(JSON.parse(options.body).symbols.tickers[0], "OANDA:XAUUSD");
        return {
            ok: true,
            json: async () => ({ data: [{ s: "OANDA:XAUUSD", d: [currentPrice] }] })
        };
    };

    try {
        await refreshOpenSignals();
        assert.equal(updates.at(-1).status, "ACTIVE");
        assert.equal(updates.at(-1).entryHit, true);

        currentPrice = 3790;
        await refreshOpenSignals();
        assert.equal(updates.at(-1).status, "TP HIT");
        assert.equal(updates.at(-1).tp1Hit, true);

        currentPrice = 3795;
        await refreshOpenSignals();
        assert.equal(updates.at(-1).tp2Hit, true);

        currentPrice = 3798;
        await refreshOpenSignals();
        assert.equal(updates.at(-1).status, "ALL TP HIT");
        assert.equal(updates.at(-1).closed, true);
        assert.equal(updates.at(-1).tp3Hit, true);
    } finally {
        Signal.find = originalFind;
        Signal.updateOne = originalUpdateOne;
        globalThis.fetch = originalFetch;
    }
});

test("retries a transient TradingView network failure once", async () => {
    const signal = {
        _id: "signal-retry",
        marketId: "forex",
        pair: "Gold",
        type: "BUY / LONG",
        entry: "3781 - 3785",
        tp1: "3790",
        tp2: "3795",
        tp3: "3798",
        sl: "3770",
        status: "PENDING",
        entryHit: false,
        tp1Hit: false,
        tp2Hit: false,
        tp3Hit: false,
        closed: false
    };
    const originalFind = Signal.find;
    const originalUpdateOne = Signal.updateOne;
    const originalFetch = globalThis.fetch;
    let attempts = 0;

    Signal.find = async () => [signal];
    Signal.updateOne = async (_filter, update) => {
        Object.assign(signal, update.$set);
        return { matchedCount: 1 };
    };
    globalThis.fetch = async () => {
        attempts += 1;
        if (attempts === 1) throw new TypeError("fetch failed");
        return {
            ok: true,
            json: async () => ({ data: [{ s: "OANDA:XAUUSD", d: [3783] }] })
        };
    };

    try {
        await refreshOpenSignals();
        assert.equal(attempts, 2);
        assert.equal(signal.status, "ACTIVE");
    } finally {
        Signal.find = originalFind;
        Signal.updateOne = originalUpdateOne;
        globalThis.fetch = originalFetch;
    }
});
