import assert from "node:assert/strict";
import test from "node:test";
import request from "supertest";
import mongoose from "mongoose";

process.env.VERCEL = "1";
const { app, default: handler } = await import("./server.js");

test("favicon requests do not initialize the database", async () => {
    let ended = false;
    const response = {
        statusCode: 200,
        end() {
            ended = true;
        }
    };

    await handler({ url: "/favicon.ico?v=1" }, response);

    assert.equal(response.statusCode, 204);
    assert.equal(ended, true);
});

test("root health check remains available when the database is unavailable", async () => {
    const originalConnect = mongoose.connect;
    mongoose.connect = async () => {
        throw new Error("Database unavailable");
    };

    try {
        const response = await request(handler).get("/");

        assert.equal(response.statusCode, 200);
        assert.equal(response.text, "API is working");
    } finally {
        mongoose.connect = originalConnect;
    }
});

test("serves the USD/PKR rate at the canonical backend endpoint", async () => {
    const originalFetch = globalThis.fetch;
    globalThis.fetch = async () => ({
        ok: true,
        json: async () => ({
            result: "success",
            rates: { PKR: 281.25 },
            time_last_update_utc: new Date(Date.now() - 60_000).toUTCString(),
            time_next_update_utc: new Date(Date.now() + 60 * 60_000).toUTCString()
        })
    });

    try {
        const response = await request(app).get("/api/exchange-rates/usd-pkr");
        assert.equal(response.statusCode, 200);
        assert.equal(response.body.success, true);
        assert.equal(response.body.exchangeRate.rate, 281.25);
    } finally {
        globalThis.fetch = originalFetch;
    }
});
