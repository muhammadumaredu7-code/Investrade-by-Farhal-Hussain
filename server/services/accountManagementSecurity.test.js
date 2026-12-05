import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
    createApplicationTrackingCode,
    decryptInvestorPassword,
    encryptInvestorPassword,
    hashApplicationTrackingCode
} from "./accountManagementSecurity.js";

const originalEncryptionKey = process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY;

afterEach(() => {
    if (originalEncryptionKey === undefined) {
        delete process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY;
    } else {
        process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY = originalEncryptionKey;
    }
});

test("tracking codes are high-entropy hex and are hashed case-insensitively", () => {
    const trackingCode = createApplicationTrackingCode();

    assert.match(trackingCode, /^[A-F0-9]{48}$/);
    assert.equal(
        hashApplicationTrackingCode(trackingCode),
        hashApplicationTrackingCode(trackingCode.toLowerCase())
    );
    assert.notEqual(hashApplicationTrackingCode(trackingCode), trackingCode);
});

test("investor passwords encrypt and decrypt with authenticated encryption", () => {
    process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY = Buffer.alloc(32, 7).toString("base64");
    const password = "read-only-secret";
    const encrypted = encryptInvestorPassword(password);

    assert.notEqual(encrypted.ciphertext, Buffer.from(password).toString("base64"));
    assert.equal(decryptInvestorPassword(encrypted), password);

    const tampered = {
        ...encrypted,
        iv: Buffer.from(encrypted.iv, "base64").map((byte, index) => index === 0 ? byte ^ 1 : byte).toString("base64")
    };
    assert.throws(() => decryptInvestorPassword(tampered));
});

test("credential encryption fails closed when the server key is missing or invalid", () => {
    delete process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY;
    assert.throws(
        () => encryptInvestorPassword("read-only-secret"),
        { code: "ACCOUNT_CREDENTIALS_ENCRYPTION_KEY_INVALID" }
    );

    process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY = "not-a-valid-key";
    assert.throws(
        () => encryptInvestorPassword("read-only-secret"),
        { code: "ACCOUNT_CREDENTIALS_ENCRYPTION_KEY_INVALID" }
    );
});
