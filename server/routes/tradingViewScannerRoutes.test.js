import assert from "node:assert/strict";
import test from "node:test";
import express from "express";
import request from "supertest";
import { createTradingViewScannerRouter } from "./tradingViewScannerRoutes.js";

const allowRequest = (_req, _res, next) => next();
const validSymbolScan = {
    symbols: { tickers: ["FX:EURUSD"], query: { types: [] } },
    columns: ["close", "description"]
};

const createApp = (fetchImpl) => {
    const app = express();
    app.use(express.json());
    app.use("/api/tradingview-scanner", createTradingViewScannerRouter({
        fetchImpl,
        authMiddleware: [allowRequest]
    }));
    return app;
};

test("forwards valid scanner POST requests to the matching TradingView market", async () => {
    let upstreamRequest;
    const app = createApp(async (url, options) => {
        upstreamRequest = { url, options };
        return {
            ok: true,
            status: 200,
            text: async () => JSON.stringify({ data: [{ s: "FX:EURUSD", d: [1.08] }] })
        };
    });

    const response = await request(app)
        .post("/api/tradingview-scanner/forex/scan")
        .send(validSymbolScan)
        .expect(200);

    assert.equal(upstreamRequest.url, "https://scanner.tradingview.com/forex/scan");
    assert.equal(upstreamRequest.options.method, "POST");
    assert.deepEqual(JSON.parse(upstreamRequest.options.body), validSymbolScan);
    assert.equal(response.body.data[0].s, "FX:EURUSD");
});

test("rejects unsupported markets without contacting TradingView", async () => {
    let wasCalled = false;
    const app = createApp(async () => {
        wasCalled = true;
        throw new Error("The upstream should not be called.");
    });

    await request(app)
        .post("/api/tradingview-scanner/unknown/scan")
        .send(validSymbolScan)
        .expect(400);

    assert.equal(wasCalled, false);
});

test("rejects malformed scanner requests", async () => {
    let wasCalled = false;
    const app = createApp(async () => {
        wasCalled = true;
        throw new Error("The upstream should not be called.");
    });

    await request(app)
        .post("/api/tradingview-scanner/forex/scan")
        .send({ range: null, columns: ["close"] })
        .expect(400);

    assert.equal(wasCalled, false);
});
