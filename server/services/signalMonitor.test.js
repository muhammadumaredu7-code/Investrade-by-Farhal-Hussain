import assert from "node:assert/strict";
import { test } from "node:test";
import {
    evaluateSignalAtPrice,
    parseSignalPrice,
    resolveTradingViewTicker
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
});

test("entry zones activate only at prices inside the inclusive range", () => {
    assert.equal(evaluateSignalAtPrice(baseSignal, 1.0825).status, "ACTIVE");
    assert.equal(evaluateSignalAtPrice(baseSignal, 1.086).status, "PENDING");
    assert.equal(evaluateSignalAtPrice(baseSignal, 1.079).status, "PENDING");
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
