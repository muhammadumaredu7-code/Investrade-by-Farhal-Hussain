import { apiFetch } from "../config/api.js";

const readFileResponse = async (response) => {
  if (response.ok) return response.blob();

  const body = await response.text();
  let message = "The file could not be loaded. Please try again.";
  if (body) {
    try {
      const result = JSON.parse(body);
      message = result.message || message;
    } catch (error) {
      if (!(error instanceof SyntaxError)) throw error;
    }
  }
  throw new Error(message);
};

const revokeObjectUrlLater = (url) => {
  window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
};

export const downloadAuthenticatedFile = async (url, filename) => {
  const response = await apiFetch(url, { credentials: "include" });
  const blob = await readFileResponse(response);
  const objectUrl = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = objectUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  revokeObjectUrlLater(objectUrl);
};

export const openAuthenticatedFile = async (url) => {
  const viewer = window.open("about:blank", "_blank");
  if (!viewer) {
    throw new Error("Allow pop-ups to open this protected document.");
  }

  try {
    const response = await apiFetch(url, { credentials: "include" });
    const blob = await readFileResponse(response);
    const objectUrl = URL.createObjectURL(blob);
    viewer.location.replace(objectUrl);
    revokeObjectUrlLater(objectUrl);
  } catch (error) {
    viewer.close();
    throw error;
  }
};
