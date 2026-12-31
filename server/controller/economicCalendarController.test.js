import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import {
    getEconomicCalendar,
    getEconomicCalendarEvents
} from "./economicCalendarController.js";

const originalFetch = globalThis.fetch;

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

afterEach(() => {
    globalThis.fetch = originalFetch;
});

test("calendar endpoints share live data and expose actual release values", async () => {
    const fetchUrls = [];
    globalThis.fetch = async (url, options) => {
        fetchUrls.push({ url, options });
        return {
            ok: true,
            json: async () => ({
                result: [
                    {
                        id: "claims-1",
                        title: "Initial Jobless Claims",
                        country: "US",
                        currency: "USD",
                        date: "2026-12-31T12:30:00Z",
                        importance: 1,
                        forecast: 188,
                        previous: 181,
                        actual: 190
                    },
                    {
                        id: "pmi-1",
                        title: "Manufacturing PMI",
                        country: "US",
                        currency: "USD",
                        date: "2027-01-05T13:15:00Z",
                        importance: -1,
                        forecast: 55.6,
                        previous: 56.1,
                        actual: null
                    }
                ]
            })
        };
    };

    const eventsResponse = createResponse();
    await getEconomicCalendarEvents({}, eventsResponse);
    assert.equal(eventsResponse.statusCode, 200);
    assert.equal(eventsResponse.body.events.length, 2);
    assert.equal(eventsResponse.body.events[0].actual, "190");
    assert.equal(eventsResponse.body.events[1].actual, "");
    assert.equal(eventsResponse.body.events[0].impact, "High");
    assert.equal(fetchUrls.length, 1);
    assert.equal(new URL(fetchUrls[0].url).searchParams.get("countries"), "US,GB,EU,JP,CN,AU,CA,NZ,CH,PK");
    assert.equal(fetchUrls[0].options.headers.Referer, "https://www.tradingview.com/");

    const highImpactResponse = createResponse();
    await getEconomicCalendar({}, highImpactResponse);
    assert.equal(highImpactResponse.statusCode, 200);
    assert.equal(highImpactResponse.body.events.length, 1);
    assert.equal(highImpactResponse.body.events[0].title, "Initial Jobless Claims");
    assert.equal(highImpactResponse.body.cached, true);
    assert.equal(fetchUrls.length, 1);
});
