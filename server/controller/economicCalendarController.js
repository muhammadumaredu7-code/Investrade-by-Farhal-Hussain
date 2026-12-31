const CALENDAR_URL = "https://economic-calendar.tradingview.com/events";
const CALENDAR_COUNTRIES = "US,GB,EU,JP,CN,AU,CA,NZ,CH,PK";

let cachedEvents = null;
let cachedAt = 0;
const CACHE_DURATION_MS = 5 * 60 * 1000;

const loadCalendarEvents = async () => {
    if (cachedEvents && Date.now() - cachedAt < CACHE_DURATION_MS) {
        return { events: cachedEvents, cached: true };
    }

    const now = Date.now();
    const query = new URLSearchParams({
        from: new Date(now - 14 * 24 * 60 * 60 * 1000).toISOString(),
        to: new Date(now + 14 * 24 * 60 * 60 * 1000).toISOString(),
        countries: CALENDAR_COUNTRIES
    });
    const response = await fetch(`${CALENDAR_URL}?${query}`, {
        headers: {
            Accept: "application/json",
            Origin: "https://www.tradingview.com",
            Referer: "https://www.tradingview.com/",
            "User-Agent": "Mozilla/5.0"
        }
    });
    if (!response.ok) throw new Error(`Economic calendar returned ${response.status}.`);
    const payload = await response.json();
    if (!Array.isArray(payload?.result)) {
        throw new Error("Economic calendar returned an invalid response.");
    }

    const uniqueEvents = new Map();
    for (const event of payload.result) {
        if (!event?.date) continue;
        const timestamp = new Date(event.date).getTime();
        if (!Number.isFinite(timestamp)) continue;
        const importance = Number(event.importance);
        const impact = importance > 0 ? "High" : importance === 0 ? "Medium" : "Low";
        const normalizedEvent = {
            id: String(event.id || `${timestamp}-${event.country || "global"}-${event.title || "event"}`),
            title: String(event.title || "Economic event"),
            country: String(event.currency || event.country || ""),
            date: new Date(timestamp).toISOString(),
            impact,
            forecast: String(event.forecast ?? ""),
            previous: String(event.previous ?? ""),
            actual: String(event.actual ?? "")
        };
        uniqueEvents.set(normalizedEvent.id, normalizedEvent);
    }

    cachedEvents = [...uniqueEvents.values()].sort(
        (first, second) => new Date(first.date).getTime() - new Date(second.date).getTime()
    );
    cachedAt = Date.now();
    return { events: cachedEvents, cached: false };
};

const sendCalendarError = (res, error) => {
    console.error("Unable to load the economic calendar:", error.message);
    return res.status(502).json({
        success: false,
        message: "Live economic calendar data could not be loaded."
    });
};

export const getEconomicCalendarEvents = async (_req, res) => {
    try {
        const calendar = await loadCalendarEvents();
        return res.status(200).json({ success: true, ...calendar });
    } catch (error) {
        return sendCalendarError(res, error);
    }
};

export const getEconomicCalendar = async (_req, res) => {
    try {
        const calendar = await loadCalendarEvents();
        const events = calendar.events.filter(
            (event) => event.impact.toLowerCase() === "high"
        );
        return res.status(200).json({ success: true, events, cached: calendar.cached });
    } catch (error) {
        return sendCalendarError(res, error);
    }
};
