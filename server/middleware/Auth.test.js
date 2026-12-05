import test from "node:test";
import assert from "node:assert/strict";
import { adminAuth, protect } from "./Auth.js";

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

test("protect rejects requests without an Investrade session cookie", async () => {
    const response = createResponse();
    let nextCalled = false;

    await protect({ cookies: {} }, response, () => {
        nextCalled = true;
    });

    assert.equal(response.statusCode, 401);
    assert.equal(response.body.success, false);
    assert.equal(nextCalled, false);
});

test("adminAuth rejects non-admin users", () => {
    const response = createResponse();
    let nextCalled = false;

    adminAuth({ user: { role: "client" } }, response, () => {
        nextCalled = true;
    });

    assert.equal(response.statusCode, 403);
    assert.equal(response.body.success, false);
    assert.equal(nextCalled, false);
});
