import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_BANK_TRANSFER_SETTINGS, isBankTransferConfigured } from "./bankTransferSettings.js";

test("demo bank transfer details cannot be used for customer checkout", () => {
    assert.equal(isBankTransferConfigured(DEFAULT_BANK_TRANSFER_SETTINGS), false);
});

test("valid bank details enable checkout with or without a QR image", () => {
    const details = {
        bankName: "Example Bank",
        accountName: "Investrade Payments",
        accountNumber: "123456789012",
        iban: "PK67MEZN0000000102030405"
    };
    assert.equal(isBankTransferConfigured({
        ...details,
        qrCodeUrl: "https://example.com/bank-qr.png"
    }), true);
    assert.equal(isBankTransferConfigured(details), true);
});

test("checkout stays disabled for malformed account numbers and IBANs", () => {
    const details = {
        bankName: "Example Bank",
        accountName: "Investrade Payments",
        accountNumber: "123456789012",
        iban: "PK67MEZN0000000102030405",
        qrCodeUrl: "https://example.com/bank-qr.png"
    };
    assert.equal(isBankTransferConfigured({ ...details, accountNumber: "0000000000" }), false);
    assert.equal(isBankTransferConfigured({ ...details, iban: "not-an-iban" }), false);
    assert.equal(isBankTransferConfigured({ ...details, iban: "PK36MEZN0000000102030405" }), false);
});
