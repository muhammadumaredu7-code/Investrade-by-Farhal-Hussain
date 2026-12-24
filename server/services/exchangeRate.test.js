import assert from "node:assert/strict";
import test from "node:test";
import { parseUsdPkrRate } from "./exchangeRate.js";

test("parses valid USD/PKR market rates with provider update timestamps", () => {
    const updatedAt = new Date(Date.now() - 60_000).toUTCString();
    const nextUpdateAt = new Date(Date.now() + 60 * 60_000).toUTCString();
    const result = parseUsdPkrRate({
        result: "success",
        rates: { PKR: 281.25 },
        time_last_update_utc: updatedAt,
        time_next_update_utc: nextUpdateAt
    });

    assert.equal(result.base, "USD");
    assert.equal(result.quote, "PKR");
    assert.equal(result.rate, 281.25);
    assert.equal(result.updatedAt, new Date(updatedAt).toISOString());
    assert.equal(result.stale, false);
});

test("rejects missing or invalid exchange-rate data", () => {
    assert.throws(() => parseUsdPkrRate({ result: "error" }), /invalid USD\/PKR data/i);
    assert.throws(() => parseUsdPkrRate({
        result: "success",
        rates: { PKR: 0 },
        time_last_update_utc: new Date().toUTCString(),
        time_next_update_utc: new Date(Date.now() + 60_000).toUTCString()
    }), /invalid USD\/PKR data/i);
});
