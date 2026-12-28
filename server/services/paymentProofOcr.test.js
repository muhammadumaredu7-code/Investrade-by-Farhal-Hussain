import test from "node:test";
import assert from "node:assert/strict";
import {
    extractTransferTimestampFromText,
    validateTransferTimestampAge
} from "./paymentProofOcr.js";

test("reads year-first bank timestamps as Pakistan local time", () => {
    const timestamp = extractTransferTimestampFromText("Transfer completed 2026-12-28 18:25:40");
    assert.equal(timestamp.toISOString(), "2026-12-28T13:25:40.000Z");
});

test("reads day-first timestamps with AM/PM", () => {
    const timestamp = extractTransferTimestampFromText("28/12/2026 06:25 PM");
    assert.equal(timestamp.toISOString(), "2026-12-28T13:25:00.000Z");
    const textMonthTimestamp = extractTransferTimestampFromText("28 Dec 2026 06:25 PM");
    assert.equal(textMonthTimestamp.toISOString(), "2026-12-28T13:25:00.000Z");
});

test("rejects missing or impossible screenshot timestamps", () => {
    assert.equal(extractTransferTimestampFromText("Transfer successful. Amount PKR 1,000"), null);
    assert.equal(extractTransferTimestampFromText("31/02/2026 18:25"), null);
});

test("enforces the configured transfer screenshot age and future-time limit", () => {
    const now = Date.parse("2026-12-28T13:30:00.000Z");
    assert.equal(validateTransferTimestampAge({
        transferTimestamp: now - 2 * 60 * 60 * 1000,
        maxAgeHours: 2,
        now
    }), "");
    assert.match(validateTransferTimestampAge({
        transferTimestamp: now - 2 * 60 * 60 * 1000 - 1,
        maxAgeHours: 2,
        now
    }), /older than 2 hours/);
    assert.match(validateTransferTimestampAge({
        transferTimestamp: now + 5 * 60 * 1000 + 1,
        maxAgeHours: 2,
        now
    }), /future/);
});

test("supports custom day, month, and year screenshot age limits", () => {
    const now = Date.parse("2026-03-31T12:00:00.000Z");
    assert.equal(validateTransferTimestampAge({
        transferTimestamp: now - 14 * 24 * 60 * 60 * 1000,
        maxAgeValue: 14,
        maxAgeUnit: "days",
        now
    }), "");
    assert.match(validateTransferTimestampAge({
        transferTimestamp: Date.parse("2026-02-27T12:00:00.000Z"),
        maxAgeValue: 1,
        maxAgeUnit: "months",
        now
    }), /older than 1 month/);
    assert.equal(validateTransferTimestampAge({
        transferTimestamp: Date.parse("2026-02-28T12:00:00.000Z"),
        maxAgeValue: 1,
        maxAgeUnit: "months",
        now
    }), "");
    assert.match(validateTransferTimestampAge({
        transferTimestamp: Date.parse("2025-03-30T12:00:00.000Z"),
        maxAgeValue: 1,
        maxAgeUnit: "years",
        now
    }), /older than 1 year/);
});
