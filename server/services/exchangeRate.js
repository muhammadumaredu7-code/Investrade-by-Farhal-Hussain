const EXCHANGE_RATE_URL = "https://open.er-api.com/v6/latest/USD";
const CACHE_TTL_MS = 60 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 8000;

let cachedRate = null;
let cacheExpiresAt = 0;

export const parseUsdPkrRate = (payload) => {
    const rate = Number(payload?.rates?.PKR);
    const updatedAt = Date.parse(payload?.time_last_update_utc || "");
    const nextUpdateAt = Date.parse(payload?.time_next_update_utc || "");
    if (
        payload?.result !== "success"
        || !Number.isFinite(rate)
        || rate <= 0
        || !Number.isFinite(updatedAt)
        || !Number.isFinite(nextUpdateAt)
    ) {
        throw new Error("The exchange-rate provider returned invalid USD/PKR data.");
    }

    return {
        base: "USD",
        quote: "PKR",
        rate,
        updatedAt: new Date(updatedAt).toISOString(),
        nextUpdateAt: new Date(nextUpdateAt).toISOString(),
        stale: Date.now() >= nextUpdateAt
    };
};

export const getUsdPkrRate = async () => {
    if (cachedRate && Date.now() < cacheExpiresAt) return cachedRate;

    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
        const response = await fetch(EXCHANGE_RATE_URL, { signal: controller.signal });
        if (!response.ok) {
            throw new Error(`Exchange-rate provider returned HTTP ${response.status}.`);
        }
        const rate = parseUsdPkrRate(await response.json());
        cachedRate = rate;
        cacheExpiresAt = Date.now() + CACHE_TTL_MS;
        return rate;
    } catch (error) {
        if (cachedRate) return { ...cachedRate, stale: true };
        throw error;
    } finally {
        clearTimeout(timeoutId);
    }
};
