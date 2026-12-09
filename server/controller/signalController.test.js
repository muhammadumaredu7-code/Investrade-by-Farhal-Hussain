import assert from "node:assert/strict";
import express from "express";
import request from "supertest";
import test from "node:test";
import Signal from "../model/Signal.js";
import { VipSubscription } from "../model/Product.js";
import { getSignalById, listSignals } from "./signalController.js";
import signalRoutes from "../routes/signalRoutes.js";

const createResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    }
});

const replaceMethod = (object, method, replacement) => {
    const original = object[method];
    object[method] = replacement;
    return () => {
        object[method] = original;
    };
};

const mockSubscriptions = (subscriptions) => replaceMethod(VipSubscription, "find", (filter) => ({
    select(fields) {
        assert.equal(fields, "marketId marketName badge");
        this.filter = filter;
        return this;
    },
    async lean() {
        assert.equal(filter.status, "Active");
        assert.deepEqual(filter.userId, "client-1");
        assert.ok(filter.$or.some((condition) => condition.expiryDate === null));
        assert.ok(filter.$or.some((condition) =>
            condition.expiryDate && condition.expiryDate.$gt instanceof Date
        ));
        return subscriptions;
    }
}));

test("signal API requires a signed-in session before returning signal data", async () => {
    const app = express();
    app.use("/api/signals", signalRoutes);
    const response = await request(app).get("/api/signals");
    assert.equal(response.status, 401);
    assert.equal(response.body.success, false);
});

test("client feed only queries markets covered by an active subscription", async () => {
    const restoreSubscriptions = mockSubscriptions([
        { marketId: "forex", marketName: "Forex & Gold" }
    ]);
    let queriedFilter;
    const restoreSignals = replaceMethod(Signal, "find", (filter) => {
        if (Array.isArray(filter.status?.$in)) return [];
        queriedFilter = filter;
        return { sort: async () => [{ id: "signal-1", marketId: "forex" }] };
    });

    try {
        const response = createResponse();
        await listSignals({ user: { _id: "client-1", role: "client" }, query: {} }, response);
        assert.equal(response.statusCode, 200);
        assert.deepEqual(queriedFilter.marketId, { $in: ["forex"] });
        assert.equal(response.body.signals[0].marketId, "forex");
    } finally {
        restoreSignals();
        restoreSubscriptions();
    }
});

test("client without an active market subscription receives no signals", async () => {
    const restoreSubscriptions = mockSubscriptions([]);
    let queriedFilter;
    const restoreSignals = replaceMethod(Signal, "find", (filter) => {
        if (Array.isArray(filter.status?.$in)) return [];
        queriedFilter = filter;
        return { sort: async () => [] };
    });

    try {
        const response = createResponse();
        await listSignals({ user: { _id: "client-1", role: "client" }, query: {} }, response);
        assert.deepEqual(queriedFilter.marketId, { $in: [] });
        assert.deepEqual(response.body.signals, []);
    } finally {
        restoreSignals();
        restoreSubscriptions();
    }
});

test("admin signal feed is not restricted by client subscriptions", async () => {
    const restoreSubscriptions = replaceMethod(VipSubscription, "find", () => {
        throw new Error("Admins should not need a VIP subscription lookup.");
    });
    let queriedFilter;
    const restoreSignals = replaceMethod(Signal, "find", (filter) => {
        if (Array.isArray(filter.status?.$in)) return [];
        queriedFilter = filter;
        return { sort: async () => [{ id: "signal-1", marketId: "forex" }] };
    });

    try {
        const response = createResponse();
        await listSignals({ user: { _id: "admin-1", role: "admin" }, query: {} }, response);
        assert.deepEqual(queriedFilter, {});
        assert.equal(response.body.signals.length, 1);
    } finally {
        restoreSignals();
        restoreSubscriptions();
    }
});

test("signal detail is concealed when its market is not subscribed", async () => {
    const restoreSubscriptions = mockSubscriptions([
        { marketId: "psx-main", marketName: "Pakistan Stock Exchange" }
    ]);
    const restoreSignal = replaceMethod(Signal, "findById", async () => ({
        id: "signal-1",
        marketId: "pmex"
    }));

    try {
        const response = createResponse();
        await getSignalById({
            user: { _id: "client-1", role: "client" },
            params: { signalId: "signal-1" }
        }, response);
        assert.equal(response.statusCode, 404);
        assert.deepEqual(response.body, { success: false, message: "Signal not found" });
    } finally {
        restoreSignal();
        restoreSubscriptions();
    }
});
