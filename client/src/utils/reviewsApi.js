import { API_BASE_URL, apiFetch} from "../config/api.js";

export const requestReviewsApi = async (path = "", options = {}) => {
    const response = await apiFetch(`${API_BASE_URL}/api/reviews${path}`, {
        credentials: "include",
        ...options
    });
    let result;
    try {
        result = await response.json();
    } catch {
        throw new Error("The reviews service returned an unreadable response.");
    }
    if (!response.ok || !result?.success) {
        throw new Error(result?.message || "The review request could not be completed.");
    }
    return result;
};

const jsonOptions = (method, payload) => ({
    method,
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
});

export const getPublicReviews = () => requestReviewsApi();
export const getMyReviews = () => requestReviewsApi("/mine");
export const createReview = (payload) => requestReviewsApi("", jsonOptions("POST", payload));
export const updateReview = (reviewId, payload) => requestReviewsApi(
    `/${encodeURIComponent(reviewId)}`,
    jsonOptions("PATCH", payload)
);
export const deleteReview = (reviewId) => requestReviewsApi(
    `/${encodeURIComponent(reviewId)}`,
    { method: "DELETE" }
);
export const getAdminReviews = () => requestReviewsApi("/admin");
export const createAdminReview = (payload) => requestReviewsApi("/admin", jsonOptions("POST", payload));
export const updateAdminReview = (reviewId, payload) => requestReviewsApi(
    `/admin/${encodeURIComponent(reviewId)}`,
    jsonOptions("PATCH", payload)
);
export const deleteAdminReview = (reviewId) => requestReviewsApi(
    `/admin/${encodeURIComponent(reviewId)}`,
    { method: "DELETE" }
);