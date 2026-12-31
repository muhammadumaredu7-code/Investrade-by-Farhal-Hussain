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

const AUTH_TOKEN_STORAGE_KEY = "investrade_access_token";

export const getAuthToken = () => window.sessionStorage.getItem(AUTH_TOKEN_STORAGE_KEY);

export const setAuthToken = (token) => {
  if (typeof token !== "string" || !token.trim()) {
    throw new Error("The authentication service did not return a valid session token.");
  }
  window.sessionStorage.setItem(AUTH_TOKEN_STORAGE_KEY, token);
};

export const clearAuthToken = () => window.sessionStorage.removeItem(AUTH_TOKEN_STORAGE_KEY);

export const apiFetch = async (input, init = {}) => {
  const requestUrl = input instanceof Request ? input.url : String(input);
  const parsedUrl = new URL(requestUrl, window.location.href);
  const apiOrigin = new URL(API_BASE_URL, window.location.origin).origin;
  if (parsedUrl.origin !== apiOrigin || !parsedUrl.pathname.startsWith("/api/")) {
    return fetch(input, init);
  }

  const headers = new Headers(input instanceof Request ? input.headers : undefined);
  new Headers(init.headers).forEach((value, name) => headers.set(name, value));
  const token = getAuthToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(input, {
    ...init,
    headers,
    credentials: init.credentials || "include"
  });
  if (response.status === 401 && token) {
    clearAuthToken();
    window.dispatchEvent(new Event("investrade:session-expired"));
  }
  return response;
};
