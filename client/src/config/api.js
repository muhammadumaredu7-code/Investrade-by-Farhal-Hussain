const configuredApiUrls = [
  import.meta.env.VITE_API_URL,
  import.meta.env.VITE_BACKEND_URL
].filter(Boolean);

const isProductionApiUrl = (value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:"
      && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  } catch {
    return false;
  }
};

const apiBaseUrl = import.meta.env.PROD
  ? configuredApiUrls.find(isProductionApiUrl) || "https://investrade-backend.vercel.app"
  : configuredApiUrls[0] || "http://localhost:5000";

export const API_BASE_URL = apiBaseUrl.replace(/\/$/, "");
