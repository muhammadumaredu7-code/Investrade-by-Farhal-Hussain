import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { afterEach, test } from "node:test";
import cloudinary from "../config/cloudinary.js";
import AccountManagement from "../model/accountManagment.js";
import {
    decryptInvestorPassword,
    hashApplicationTrackingCode
} from "../services/accountManagementSecurity.js";
import {
    createAccountManagement,
    deleteTrackedAccountManagementRequest,
    getAccountManagementRequest,
    getAccountManagementSignedForm,
    getStandardAccountManagementAgreement,
    submitAccountManagementCredentials,
    trackAccountManagementRequest,
    updateTrackedAccountManagementRequest,
    updateAccountManagementRequest
} from "./accountManagmentController.js";

const originalMethods = new Map();
const originalEncryptionKey = process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY;
const originalFetch = globalThis.fetch;

const replaceMethod = (target, method, implementation) => {
    const key = `${target === AccountManagement ? "AccountManagement" : "Cloudinary"}:${method}`;
    if (!originalMethods.has(key)) {
        originalMethods.set(key, {
            target,
            method,
            descriptor: Object.getOwnPropertyDescriptor(target, method)
        });
    }
    target[method] = implementation;
};

const restoreMethods = () => {
    for (const { target, method, descriptor } of originalMethods.values()) {
        if (descriptor) Object.defineProperty(target, method, descriptor);
        else delete target[method];
    }
    originalMethods.clear();
};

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
    },
    setHeader(name, value) {
        this.headers = { ...this.headers, [name.toLowerCase()]: value };
        return this;
    },
    send(body) {
        this.body = body;
        return this;
    }
});

afterEach(() => {
    restoreMethods();
    globalThis.fetch = originalFetch;
    if (originalEncryptionKey === undefined) {
        delete process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY;
    } else {
        process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY = originalEncryptionKey;
    }
});

test("admin agreement endpoint proxies valid PDF bytes with safe inline/download headers", async () => {
    const pdfBytes = Buffer.from("%PDF-1.7\nagreement contents\n%%EOF");
    const request = {
        signedForm: {
            publicId: "investrade/account-management/forex/agreement",
            resourceType: "image",
            format: "pdf"
        }
    };
    replaceMethod(AccountManagement, "findById", () => ({
        select: async () => request
    }));
    let downloadOptions;
    replaceMethod(cloudinary.utils, "private_download_url", (_publicId, _format, options) => {
        downloadOptions = options;
        return "https://cloudinary.example/signed-download";
    });

    globalThis.fetch = async (url) => {
        assert.equal(url, "https://cloudinary.example/signed-download");
        return {
            ok: true,
            body: {},
            headers: { get: (name) => name === "content-type" ? "application/pdf" : String(pdfBytes.length) },
            arrayBuffer: async () => pdfBytes
        };
    };

    const response = createResponse();
    await getAccountManagementSignedForm({
        params: { requestId: "request-1" },
        query: { download: "1" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, pdfBytes);
    assert.equal(response.headers["content-type"], "application/pdf");
    assert.match(response.headers["content-disposition"], /^attachment;/);
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal(downloadOptions.type, "authenticated");
    assert.equal(downloadOptions.attachment, true);
    assert.ok(downloadOptions.expires_at > Math.floor(Date.now() / 1000));
});

test("standard agreement endpoint proxies a valid authenticated Cloudinary PDF", async () => {
    const pdfBytes = Buffer.from("%PDF-1.7\nstandard agreement\n%%EOF");
    let downloadOptions;
    replaceMethod(cloudinary.utils, "private_download_url", (publicId, format, options) => {
        assert.equal(publicId, "investrade/account-management/forex/bbyjaizcac1tdxs1n1mc");
        assert.equal(format, "pdf");
        downloadOptions = options;
        return "https://cloudinary.example/standard-agreement";
    });
    globalThis.fetch = async (url) => {
        assert.equal(url, "https://cloudinary.example/standard-agreement");
        return {
            ok: true,
            body: {},
            headers: { get: (name) => name === "content-type" ? "application/pdf" : String(pdfBytes.length) },
            arrayBuffer: async () => pdfBytes
        };
    };

    const response = createResponse();
    await getStandardAccountManagementAgreement({}, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body, pdfBytes);
    assert.equal(response.headers["content-type"], "application/pdf");
    assert.match(response.headers["content-disposition"], /^inline;/);
    assert.equal(response.headers["x-content-type-options"], "nosniff");
    assert.equal(downloadOptions.type, "authenticated");
    assert.ok(downloadOptions.expires_at > Math.floor(Date.now() / 1000));
});

test("standard agreement endpoint rejects invalid Cloudinary PDF content", async () => {
    replaceMethod(cloudinary.utils, "private_download_url", () => "https://cloudinary.example/invalid-agreement");
    globalThis.fetch = async () => ({
        ok: true,
        body: {},
        headers: { get: (name) => name === "content-type" ? "application/pdf" : "4" },
        arrayBuffer: async () => Buffer.from("oops")
    });

    const response = createResponse();
    await getStandardAccountManagementAgreement({}, response);

    assert.equal(response.statusCode, 502);
    assert.equal(response.body.success, false);
    assert.match(response.body.message, /invalid or unavailable/i);
});

test("client agreement upload stores its signed Cloudinary URL in the database", async () => {
    let savedRequest;
    replaceMethod(cloudinary.uploader, "upload_stream", (_options, callback) => ({
        end: () => callback(null, {
            public_id: "investrade/account-management/forex/agreement",
            resource_type: "image",
            secure_url: "https://res.cloudinary.com/example/image/authenticated/agreement.pdf",
            format: "pdf"
        })
    }));
    replaceMethod(AccountManagement, "create", async (payload) => {
        savedRequest = payload;
        return { id: "request-1", email: payload.email, fullName: payload.fullName };
    });

    const response = createResponse();
    await createAccountManagement({
        params: { marketId: "forex" },
        body: {
            fullName: "Client Name",
            email: "client@example.com",
            phone: "+923001234567",
            accountNumber: "123456",
            formNumber: "AM-FOREX-20261205-ABCDEF0123456789",
            termsAccepted: "true"
        },
        file: {
            buffer: Buffer.from("agreement"),
            originalname: "agreement.pdf",
            size: 9
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(
        savedRequest.signedForm.url,
        "https://res.cloudinary.com/example/image/authenticated/agreement.pdf"
    );
});

test("admin agreement details return direct Cloudinary open and download links", async () => {
    const request = {
        signedForm: {
            url: "https://res.cloudinary.com/example/image/authenticated/signed/agreement.pdf",
            publicId: "investrade/account-management/forex/agreement",
            resourceType: "image",
            format: "pdf",
            originalName: "agreement.pdf",
            bytes: 42
        },
        credentialsSubmittedAt: null,
        toJSON: () => ({ id: "request-1", signedForm: { originalName: "agreement.pdf" } })
    };
    replaceMethod(AccountManagement, "findById", () => ({
        select: async () => request
    }));
    const generatedLinks = [];
    replaceMethod(cloudinary.utils, "private_download_url", (_publicId, _format, options) => {
        generatedLinks.push(options);
        return options.attachment
            ? "https://api.cloudinary.com/example/private-download"
            : "https://api.cloudinary.com/example/private-preview";
    });

    const response = createResponse();
    await getAccountManagementRequest({ params: { requestId: "request-1" } }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(
        response.body.request.signedForm.url,
        "https://api.cloudinary.com/example/private-preview"
    );
    assert.equal(response.body.request.signedForm.downloadUrl, "https://api.cloudinary.com/example/private-download");
    assert.equal(generatedLinks[0].attachment, undefined);
    assert.equal(generatedLinks[1].attachment, true);
    assert.equal(generatedLinks[0].type, "authenticated");
    assert.ok(generatedLinks[0].expires_at > Math.floor(Date.now() / 1000));
    assert.equal(generatedLinks[0].expires_at, generatedLinks[1].expires_at);
});

test("legacy agreements without a stored Cloudinary URL get direct Cloudinary links", async () => {
    const request = {
        signedForm: {
            publicId: "investrade/account-management/psx/legacy-agreement",
            resourceType: "image",
            format: "pdf",
            originalName: "legacy.pdf",
            bytes: 42
        },
        toJSON: () => ({ id: "request-2", signedForm: { originalName: "legacy.pdf" } })
    };
    replaceMethod(AccountManagement, "findById", () => ({
        select: async () => request
    }));
    replaceMethod(cloudinary.utils, "private_download_url", (_publicId, _format, options) => (
        options.attachment
            ? "https://api.cloudinary.com/example/legacy-download"
            : "https://api.cloudinary.com/example/legacy-preview"
    ));

    const response = createResponse();
    await getAccountManagementRequest({ params: { requestId: "request-2" } }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(
        response.body.request.signedForm.url,
        "https://api.cloudinary.com/example/legacy-preview"
    );
    assert.equal(response.body.request.signedForm.downloadUrl, "https://api.cloudinary.com/example/legacy-download");
});

test("admin agreement endpoint rejects invalid PDF content instead of opening a blank response", async () => {
    replaceMethod(AccountManagement, "findById", () => ({
        select: async () => ({
            signedForm: { publicId: "agreement", resourceType: "image", format: "pdf" }
        })
    }));
    replaceMethod(cloudinary.utils, "private_download_url", () => "https://cloudinary.example/signed-download");
    globalThis.fetch = async () => ({
        ok: true,
        body: {},
        headers: { get: (name) => name === "content-type" ? "application/pdf" : "11" },
        arrayBuffer: async () => Buffer.from("not a pdf!!")
    });

    const response = createResponse();
    await getAccountManagementSignedForm({
        params: { requestId: "request-1" },
        query: {}
    }, response);

    assert.equal(response.statusCode, 502);
    assert.equal(response.body.success, false);
    assert.match(response.body.message, /file is invalid or unavailable/);
});

test("application tracking returns editable details without exposing tracking secrets", async () => {
    const trackingCode = "ABCDEF0123456789".repeat(3);
    let lookup;
    replaceMethod(AccountManagement, "findOne", async (query) => {
        lookup = query;
        return {
            marketId: "forex",
            market: "Forex",
            fullName: "Client Name",
            email: "client@example.com",
            phone: "+923001234567",
            formNumber: "AM-FOREX-20260101-ABCDEF0123456789",
            signedForm: { originalName: "signed-agreement.pdf" },
            status: "REVIEWING",
            reviewNote: "Please wait for review.",
            createdAt: new Date("2026-01-01T00:00:00.000Z"),
            credentialsSubmittedAt: null,
            trackingTokenHash: "private-hash",
            accountNumber: "private-account"
        };
    });

    const response = createResponse();
    await trackAccountManagementRequest({
        body: { email: " Client@Example.com ", trackingCode: trackingCode.toLowerCase() }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(lookup, {
        email: "client@example.com",
        trackingTokenHash: hashApplicationTrackingCode(trackingCode)
    });
    assert.deepEqual(response.body.request, {
        marketId: "forex",
        market: "Forex",
        fullName: "Client Name",
        email: "client@example.com",
        phone: "+923001234567",
        status: "REVIEWING",
        accountNumber: "private-account",
        formNumber: "AM-FOREX-20260101-ABCDEF0123456789",
        signedFormName: "signed-agreement.pdf",
        reviewNote: "Please wait for review.",
        requestedAt: new Date("2026-01-01T00:00:00.000Z"),
        credentialsSubmittedAt: null
    });
    assert.doesNotMatch(JSON.stringify(response.body.request), /private-hash|trackingTokenHash|investorPassword/i);
});

test("client edits a tracked request with a signed PDF and resets it for review", async () => {
    const trackingCode = randomBytes(24).toString("hex").toUpperCase();
    const removedAssets = [];
    const request = {
        _id: "request-1",
        marketId: "forex",
        market: "Forex",
        fullName: "Old Name",
        email: "client@example.com",
        phone: "+923001234567",
        accountNumber: "old-account",
        formNumber: "AM-FOREX-20260101-ABCDEF0123456789",
        status: "CREDENTIALS_SUBMITTED",
        reviewNote: "Please update your account details.",
        signedForm: {
            publicId: "investrade/account-management/forex/old-form",
            resourceType: "image",
            format: "pdf",
            originalName: "old.pdf",
            bytes: 42
        },
        credentialAccountNumber: "old-mt5",
        investorPasswordCiphertext: "encrypted",
        investorPasswordIv: "iv",
        investorPasswordAuthTag: "tag",
        credentialsSubmittedAt: new Date("2026-01-02T00:00:00.000Z"),
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        save: async () => {}
    };
    replaceMethod(AccountManagement, "findOne", (query) => {
        assert.deepEqual(query, {
            email: "client@example.com",
            trackingTokenHash: hashApplicationTrackingCode(trackingCode)
        });
        return {
            select: async (fields) => {
                assert.equal(fields, "+signedForm.publicId +signedForm.resourceType");
                return request;
            }
        };
    });
    replaceMethod(cloudinary.uploader, "upload_stream", (_options, callback) => ({
        end: () => callback(null, {
            public_id: "investrade/account-management/forex/new-form",
            resource_type: "image",
            secure_url: "https://res.cloudinary.com/example/new-form.pdf",
            format: "pdf"
        })
    }));
    replaceMethod(cloudinary.uploader, "destroy", async (publicId) => {
        removedAssets.push(publicId);
        return { result: "ok" };
    });
    replaceMethod(AccountManagement, "updateOne", async (filter, update, options) => {
        assert.deepEqual(filter, {
            _id: "request-1",
            status: { $in: ["PENDING", "REVIEWING", "CREDENTIALS_REQUIRED", "CREDENTIALS_SUBMITTED"] }
        });
        assert.equal(update.$set.status, "PENDING");
        assert.equal(options.runValidators, true);
        return { matchedCount: 1 };
    });

    const response = createResponse();
    await updateTrackedAccountManagementRequest({
        body: {
            trackingEmail: "client@example.com",
            trackingCode,
            fullName: "Updated Name",
            email: "new-client@example.com",
            phone: "+923009876543",
            accountNumber: "new-account",
            formNumber: request.formNumber
        },
        file: {
            buffer: Buffer.from("%PDF-1.7\nupdated signed form"),
            originalname: "updated.pdf",
            mimetype: "application/pdf",
            size: 28
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(request.fullName, "Updated Name");
    assert.equal(request.email, "new-client@example.com");
    assert.equal(request.accountNumber, "new-account");
    assert.equal(request.status, "PENDING");
    assert.equal(request.reviewNote, "");
    assert.equal(request.credentialAccountNumber, "");
    assert.equal(request.investorPasswordCiphertext, "");
    assert.equal(request.credentialsSubmittedAt, null);
    assert.equal(response.body.request.signedFormName, "updated.pdf");
    assert.deepEqual(removedAssets, ["investrade/account-management/forex/old-form"]);
});

test("client cannot edit or delete a finalized tracked request", async () => {
    const trackingCode = randomBytes(24).toString("hex").toUpperCase();
    replaceMethod(AccountManagement, "findOne", () => ({
        select: async () => ({ status: "APPROVED" })
    }));
    let uploadStarted = false;
    replaceMethod(cloudinary.uploader, "upload_stream", () => {
        uploadStarted = true;
        throw new Error("Should not upload a replacement for a finalized request");
    });

    const updateResponse = createResponse();
    await updateTrackedAccountManagementRequest({
        body: { trackingEmail: "client@example.com", trackingCode },
        file: {
            buffer: Buffer.from("%PDF-1.7"),
            originalname: "updated.pdf",
            mimetype: "application/pdf",
            size: 8
        }
    }, updateResponse);

    const deleteResponse = createResponse();
    await deleteTrackedAccountManagementRequest({
        body: { email: "client@example.com", trackingCode }
    }, deleteResponse);

    assert.equal(updateResponse.statusCode, 409);
    assert.equal(deleteResponse.statusCode, 409);
    assert.equal(uploadStarted, false);
});

test("client deletes only the request matching its tracking credentials", async () => {
    const trackingCode = randomBytes(24).toString("hex").toUpperCase();
    const removedAssets = [];
    replaceMethod(AccountManagement, "findOne", (query) => {
        assert.deepEqual(query, {
            email: "client@example.com",
            trackingTokenHash: hashApplicationTrackingCode(trackingCode)
        });
        return {
            select: async () => ({
                _id: "request-2",
                status: "PENDING",
                signedForm: {
                    publicId: "investrade/account-management/forex/client-form",
                    resourceType: "image"
                },
            })
        };
    });
    let requestDeleted = false;
    replaceMethod(AccountManagement, "deleteOne", async (filter) => {
        assert.deepEqual(filter, {
            _id: "request-2",
            status: { $in: ["PENDING", "REVIEWING", "CREDENTIALS_REQUIRED", "CREDENTIALS_SUBMITTED"] }
        });
        requestDeleted = true;
        return { deletedCount: 1 };
    });
    replaceMethod(cloudinary.uploader, "destroy", async (publicId) => {
        removedAssets.push(publicId);
        return { result: "ok" };
    });

    const response = createResponse();
    await deleteTrackedAccountManagementRequest({
        body: { email: "client@example.com", trackingCode }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(requestDeleted, true);
    assert.deepEqual(removedAssets, ["investrade/account-management/forex/client-form"]);
});

test("client credential submission encrypts the password and advances the application status", async () => {
    const trackingCode = randomBytes(24).toString("hex").toUpperCase();
    const password = "investor-read-only-password";
    process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY = randomBytes(32).toString("base64");
    const request = {
        marketId: "forex",
        status: "CREDENTIALS_REQUIRED",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        reviewNote: "Please provide read-only credentials.",
        save: async () => {}
    };
    replaceMethod(AccountManagement, "findOne", async (query) => {
        assert.deepEqual(query, {
            email: "client@example.com",
            trackingTokenHash: hashApplicationTrackingCode(trackingCode)
        });
        return request;
    });

    const response = createResponse();
    await submitAccountManagementCredentials({
        body: {
            email: "client@example.com",
            trackingCode,
            mt5LoginId: "12345678",
            investorPassword: password
        }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(request.status, "CREDENTIALS_SUBMITTED");
    assert.equal(request.credentialAccountNumber, "12345678");
    assert.equal(request.reviewNote, "");
    assert.equal(
        decryptInvestorPassword({
            ciphertext: request.investorPasswordCiphertext,
            iv: request.investorPasswordIv,
            authTag: request.investorPasswordAuthTag
        }),
        password
    );
    assert.doesNotMatch(JSON.stringify(response.body), new RegExp(password));
    assert.equal(response.body.request.status, "CREDENTIALS_SUBMITTED");
});

test("credential submission reports server key configuration without accepting plaintext credentials", async () => {
    delete process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY;
    const trackingCode = randomBytes(24).toString("hex").toUpperCase();
    let saved = false;
    replaceMethod(AccountManagement, "findOne", async () => ({
        marketId: "forex",
        status: "CREDENTIALS_REQUIRED",
        save: async () => {
            saved = true;
        }
    }));

    const response = createResponse();
    await submitAccountManagementCredentials({
        body: {
            email: "client@example.com",
            trackingCode,
            mt5LoginId: "12345678",
            investorPassword: "read-only-secret"
        }
    }, response);

    assert.equal(response.statusCode, 503);
    assert.match(response.body.message, /contact the administrator/);
    assert.equal(saved, false);
});

test("admin cannot mark credentials submitted before the client provides them", async () => {
    let saved = false;
    const request = {
        marketId: "forex",
        market: "Forex",
        formNumber: "AM-FOREX-20260101-0123456789ABCDEF",
        fullName: "Example Client",
        email: "client@example.com",
        phone: "+923001234567",
        accountNumber: "original-account",
        termsAccepted: true,
        status: "CREDENTIALS_REQUIRED",
        reviewNote: "",
        credentialsSubmittedAt: null,
        signedForm: {},
        save: async () => {
            saved = true;
        }
    };
    replaceMethod(AccountManagement, "findById", () => ({
        select: async () => request
    }));

    const response = createResponse();
    await updateAccountManagementRequest({
        params: { requestId: "request-1" },
        body: { status: "CREDENTIALS_SUBMITTED" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /Credentials must be submitted by the client/);
    assert.equal(saved, false);
});
