import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
    isPaidStatus,
    extractSafepayStatus,
    verifyBinanceWebhook,
    verifySafepayWebhook
} from "./paymentGateway.js";
import { normalizeMerchantTradeNo } from "../controller/paymentController.js";

test("payment gateway recognizes only completed provider statuses", () => {
    assert.equal(isPaidStatus("PAID"), true);
    assert.equal(isPaidStatus("COMPLETED"), true);
    assert.equal(isPaidStatus("PROCESSING"), false);
    assert.equal(isPaidStatus("PENDING"), false);
});

test("Safepay successful capture is recognized from tracker payload", () => {
    const payload = {
        data: {
            state: "TRACKER_ENDED",
            attempts: [{ is_success: true }],
            events: [{ type: "CAPTURE", reason: "Successful transaction" }]
        }
    };
    assert.equal(extractSafepayStatus(payload), "PAID");
});

test("Safepay webhook signature is verified against the raw request body", () => {
    const originalSecret = process.env.SAFEPAY_WEBHOOK_SECRET;
    process.env.SAFEPAY_WEBHOOK_SECRET = "test-safepay-webhook-secret";
    const rawBody = Buffer.from("{\"order_id\":\"INV-123\",\"status\":\"PAID\"}");
    const signature = createHmac("sha256", process.env.SAFEPAY_WEBHOOK_SECRET)
        .update(rawBody)
        .digest("hex");
    assert.equal(verifySafepayWebhook({ rawBody, signature }), true);
    assert.equal(verifySafepayWebhook({ rawBody, signature: "invalid" }), false);
    if (originalSecret === undefined) delete process.env.SAFEPAY_WEBHOOK_SECRET;
    else process.env.SAFEPAY_WEBHOOK_SECRET = originalSecret;
});

test("Binance Pay webhook signature includes timestamp and nonce", () => {
    const originalSecret = process.env.BINANCE_PAY_API_SECRET;
    process.env.BINANCE_PAY_API_SECRET = "test-binance-api-secret";
    const rawBody = Buffer.from("{\"data\":{\"merchantTradeNo\":\"INV-123\",\"orderStatus\":\"PAID\"}}");
    const timestamp = "1700000000000";
    const nonce = "test-nonce";
    const signature = createHmac("sha512", process.env.BINANCE_PAY_API_SECRET)
        .update(`${timestamp}${nonce}${rawBody}`)
        .digest("hex");
    assert.equal(verifyBinanceWebhook({ rawBody, timestamp, nonce, signature }), true);
    assert.equal(verifyBinanceWebhook({ rawBody, timestamp, nonce, signature: "invalid" }), false);
    if (originalSecret === undefined) delete process.env.BINANCE_PAY_API_SECRET;
    else process.env.BINANCE_PAY_API_SECRET = originalSecret;
});

test("Safepay callback references are normalized before database lookup", () => {
    assert.equal(
        normalizeMerchantTradeNo("INV-1797090852802-f2b14f47ff6b6e6d?order_id=INV-1797090852802-f2b14f47ff6b6e6d"),
        "INV-1797090852802-f2b14f47ff6b6e6d"
    );
});