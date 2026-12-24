import assert from "node:assert/strict";
import test from "node:test";

process.env.VERCEL = "1";
const { default: handler } = await import("./server.js");

test("favicon requests do not initialize the database", async () => {
    let ended = false;
    const response = {
        statusCode: 200,
        end() {
            ended = true;
        }
    };

    await handler({ url: "/favicon.ico?v=1" }, response);

    assert.equal(response.statusCode, 204);
    assert.equal(ended, true);
});
