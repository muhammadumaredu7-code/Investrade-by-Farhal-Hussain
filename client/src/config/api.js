const configuredApiUrl = import.meta.env.VITE_API_URL || import.meta.env.VITE_BACKEND_URL;

export const API_BASE_URL = import.meta.env.PROD
  ? ""
  : (configuredApiUrl || "http://localhost:5000").replace(/\/$/, "");
