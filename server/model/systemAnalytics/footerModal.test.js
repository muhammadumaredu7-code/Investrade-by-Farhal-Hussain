import assert from "node:assert/strict";
import test from "node:test";

import FooterContent from "./footerModal.js";

test("accepts a secure URL or optimized image data URL as the footer logo", async () => {
    await assert.doesNotReject(() => new FooterContent({
        logoUrl: "https://cdn.example.com/footer-logo.png"
    }).validate());
    await assert.doesNotReject(() => new FooterContent({
        logoUrl: "data:image/jpeg;base64,Zm9vdGVy"
    }).validate());
});

test("rejects executable footer logo URLs", async () => {
    await assert.rejects(
        new FooterContent({ logoUrl: "javascript:alert(1)" }).validate(),
        { name: "ValidationError" }
    );
});
