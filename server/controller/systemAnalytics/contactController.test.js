import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import ContactContent from "../../model/systemAnalytics/contactModal.js";
import { getContactContent } from "./contactController.js";

const originalMethods = new Map();

const replaceMethod = (method, implementation) => {
    if (!originalMethods.has(method)) {
        originalMethods.set(method, Object.getOwnPropertyDescriptor(ContactContent, method));
    }
    ContactContent[method] = implementation;
};

const restoreMethods = () => {
    for (const [method, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(ContactContent, method, descriptor);
        else delete ContactContent[method];
    }
    originalMethods.clear();
};

const makeResponse = () => ({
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

afterEach(restoreMethods);

test("missing Contact content returns an empty successful payload for client defaults", async () => {
    replaceMethod("findById", async () => null);
    const response = makeResponse();

    await getContactContent({}, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, { success: true, contactPage: {} });
});
