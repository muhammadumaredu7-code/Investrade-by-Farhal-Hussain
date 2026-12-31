import { API_BASE_URL, apiFetch} from '../config/api.js';

const DEFAULT_CACHE_MS = 15_000;
const cache = new Map();
const inFlight = new Map();
let globalCooldownUntil = 0;

const makeCacheKey = (market, body) =>
  `${market}:${JSON.stringify(body)}`;

export const scanTradingView = async (market, body, options = {}) => {
  const cacheKey = makeCacheKey(market, body);
  const cacheMs = options.cacheMs ?? DEFAULT_CACHE_MS;
  const cached = cache.get(cacheKey);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.value;
  }
  if (inFlight.has(cacheKey)) return inFlight.get(cacheKey);
  if (Date.now() < globalCooldownUntil) {
    return { ok: false, status: 429, data: null, rateLimited: true };
  }

  const requestPromise = (async () => {
    const timeoutController = new AbortController();
    const timeoutId = window.setTimeout(() => timeoutController.abort(), 12_000);
    const abortListener = () => timeoutController.abort();
    options.signal?.addEventListener('abort', abortListener, { once: true });

    try {
      const response = await apiFetch(`${API_BASE_URL}/api/tradingview-scanner/${encodeURIComponent(market)}/scan`, {
        method: 'POST',
        credentials: 'include',
        signal: timeoutController.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body)
      });

      if (response.status === 429) {
        const retryAfter = Number(response.headers.get('retry-after')) || 60;
        globalCooldownUntil = Date.now() + Math.min(retryAfter * 1000, 120_000);
        return { ok: false, status: 429, data: null, rateLimited: true };
      }

      if (!response.ok) {
        return { ok: false, status: response.status, data: null };
      }

      const data = await response.json();
      const value = { ok: true, status: response.status, data };
      if (cacheMs > 0) {
        cache.set(cacheKey, { expiresAt: Date.now() + cacheMs, value });
      }
      return value;
    } catch (error) {
      if (error?.name === 'AbortError') throw error;
      return { ok: false, status: 0, data: null };
    } finally {
      window.clearTimeout(timeoutId);
      options.signal?.removeEventListener('abort', abortListener);
    }
  })();

  inFlight.set(cacheKey, requestPromise);
  try {
    return await requestPromise;
  } finally {
    inFlight.delete(cacheKey);
  }
};
