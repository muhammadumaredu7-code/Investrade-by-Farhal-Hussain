import test from "node:test";
import assert from "node:assert/strict";
import jwt from "jsonwebtoken";
import { adminAuth, optionalProtect, protect } from "./Auth.js";
import User from "../model/User.js";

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

test("protect accepts a valid bearer session token", async () => {
    const originalJwtSecret = process.env.JWT_SECRET;
    const originalFindById = User.findById;
    const secret = "test-jwt-secret-that-is-long-enough-for-auth";
    process.env.JWT_SECRET = secret;
    User.findById = async (id) => ({
        _id: id,
        role: "client",
        status: "active"
    });

    const token = jwt.sign(
        { sub: "test-user-id" },
        secret,
        { expiresIn: "1h", issuer: "investrade-api", audience: "investrade-client" }
    );
    const response = createResponse();
    const request = {
        headers: { authorization: `Bearer ${token}` },
        cookies: {}
    };
    let nextCalled = false;
    let authenticatedUser;

    try {
        await protect(request, response, () => {
            nextCalled = true;
            authenticatedUser = request.user;
        });
    } finally {
        User.findById = originalFindById;
        if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalJwtSecret;
    }

    assert.equal(response.statusCode, 200);
    assert.equal(nextCalled, true);
    assert.equal(authenticatedUser?._id, "test-user-id");
});

test("optionalProtect restores the user from a bearer session token", async () => {
    const originalJwtSecret = process.env.JWT_SECRET;
    const originalFindById = User.findById;
    const secret = "test-jwt-secret-that-is-long-enough-for-auth";
    process.env.JWT_SECRET = secret;
    User.findById = async (id) => ({
        _id: id,
        role: "client",
        status: "active"
    });

    const token = jwt.sign(
        { sub: "test-user-id" },
        secret,
        { expiresIn: "1h", issuer: "investrade-api", audience: "investrade-client" }
    );
    const request = {
        headers: { authorization: `Bearer ${token}` },
        cookies: {}
    };
    let nextCalled = false;

    try {
        await optionalProtect(request, createResponse(), () => {
            nextCalled = true;
        });
    } finally {
        User.findById = originalFindById;
        if (originalJwtSecret === undefined) delete process.env.JWT_SECRET;
        else process.env.JWT_SECRET = originalJwtSecret;
    }

    assert.equal(nextCalled, true);
    assert.equal(request.user?._id, "test-user-id");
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
