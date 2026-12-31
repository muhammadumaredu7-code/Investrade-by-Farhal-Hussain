const configuredApiUrls = [
  import.meta.env.VITE_API_URL,
  import.meta.env.VITE_BACKEND_URL
].filter(Boolean);

const isLoopbackApiUrl = (value) => {
  return ["localhost", "127.0.0.1", "[::1]"].includes(new URL(value).hostname);
};

const apiBaseUrl = import.meta.env.PROD
  ? configuredApiUrls.find((url) => !isLoopbackApiUrl(url))
    || "https://investrade-backend.vercel.app"
  : configuredApiUrls[0] || "http://localhost:5000";

export const API_BASE_URL = apiBaseUrl.replace(/\/$/, "");
