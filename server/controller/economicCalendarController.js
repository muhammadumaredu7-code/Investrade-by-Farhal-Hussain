const CALENDAR_URLS = [
    "https://nfs.faireconomy.media/ff_calendar_thisweek.json",
    "https://nfs.faireconomy.media/ff_calendar_nextweek.json"
];

let cachedEvents = null;
let cachedAt = 0;
const CACHE_DURATION_MS = 5 * 60 * 1000;

export const getEconomicCalendar = async (_req, res) => {
    try {
        if (cachedEvents && Date.now() - cachedAt < CACHE_DURATION_MS) {
            return res.status(200).json({ success: true, events: cachedEvents, cached: true });
        }

        const results = await Promise.allSettled(
            CALENDAR_URLS.map(async (url) => {
                const response = await fetch(url, { headers: { Accept: "application/json" } });
                if (!response.ok) throw new Error(`Economic calendar returned ${response.status}.`);
                const events = await response.json();
                return Array.isArray(events) ? events : [];
            })
        );

        const events = results
            .filter((result) => result.status === "fulfilled")
            .flatMap((result) => result.value)
            .filter((event) => String(event.impact || "").toLowerCase() === "high")
            .map((event) => ({
                title: String(event.title || "High-impact economic event"),
                country: String(event.country || ""),
                date: event.date || null,
                impact: "High",
                forecast: event.forecast || "",
                previous: event.previous || ""
            }))
            .filter((event) => event.date && Number.isFinite(new Date(event.date).getTime()))
            .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime());

        if (!events.length) {
            throw new Error("No high-impact economic events are available.");
        }

        cachedEvents = events;
        cachedAt = Date.now();
        return res.status(200).json({ success: true, events, cached: false });
    } catch (error) {
        console.error("Unable to load the high-impact economic calendar:", error.message);
        return res.status(502).json({
            success: false,
            message: "Live high-impact economic news could not be loaded."
        });
    }
};
