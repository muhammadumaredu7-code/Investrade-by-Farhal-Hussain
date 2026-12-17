import { createRequire } from "node:module";
import Review from "../model/Review.js";
import User from "../model/User.js";

const require = createRequire(import.meta.url);
const legacyReviews = require("../../client/src/assets/dummyData.json").reviewsData.testimonials;
const clientEditableFields = ["rating", "review"];
const adminEditableFields = ["name", "location", "image", "rating", "review"];
const accountRoleLabels = {
    admin: "Admin",
    client: "Client",
    team_member: "Team Member",
    user: "Client",
    vip_client: "VIP Client"
};

const trimString = (value) => typeof value === "string" ? value.trim() : value;
const getAccountRoleLabel = (role) => `Investrade ${accountRoleLabels[role] || "Client"}`;
const getProfileDisplayName = (profile) => (
    trimString(profile.name)
    || trimString(profile.username)
    || trimString(profile.email)
    || "Investrade Member"
);
const findReviewById = (reviewId) => Review.findOne(
    /^[a-f\d]{24}$/i.test(reviewId)
        ? { $or: [{ id: reviewId }, { _id: reviewId }] }
        : { id: reviewId }
);

const serializeReview = (review, account) => ({
    id: review.id || String(review._id),
    name: account ? getProfileDisplayName(account) : review.name,
    role: getAccountRoleLabel(account?.role),
    location: account ? account.country || "" : review.location || "",
    image: account ? account.image || "" : review.image || "",
    rating: review.rating,
    review: review.review,
    createdAt: review.createdAt,
    updatedAt: review.updatedAt
});

const serializeReviews = async (reviews) => {
    const userIds = [...new Set(reviews.map((review) => review.userId).filter(Boolean).map(String))];
    const accounts = userIds.length
        ? await User.find({ _id: { $in: userIds } })
            .select("_id name username email image country role")
            .lean()
        : [];
    const accountByUserId = new Map(accounts.map((account) => [String(account._id), account]));
    return reviews.map((review) => serializeReview(review, accountByUserId.get(String(review.userId))));
};

const pickFields = (source, fields) => Object.fromEntries(
    fields
        .filter((field) => source[field] !== undefined)
        .map((field) => [field, typeof source[field] === "string" ? trimString(source[field]) : source[field]])
);

const validateReviewFields = (fields, { requireIdentity = false } = {}) => {
    if (fields.rating !== undefined && (!Number.isInteger(Number(fields.rating)) || Number(fields.rating) < 1 || Number(fields.rating) > 5)) {
        return "Choose a rating from 1 to 5 stars.";
    }
    if (fields.rating !== undefined) fields.rating = Number(fields.rating);
    if (fields.review !== undefined && (typeof fields.review !== "string" || fields.review.length < 10 || fields.review.length > 2000)) {
        return "Reviews must be between 10 and 2,000 characters.";
    }
    for (const field of ["name", "role", "location", "image"]) {
        if (fields[field] !== undefined && typeof fields[field] !== "string") {
            return `Review ${field} must be text.`;
        }
    }
    if (requireIdentity && !fields.name) return "A reviewer name is required.";
    if (fields.name !== undefined && (!fields.name || fields.name.length > 120)) return "Reviewer name must be between 1 and 120 characters.";
    if (fields.role !== undefined && fields.role.length > 120) return "Role must be 120 characters or fewer.";
    if (fields.location !== undefined && fields.location.length > 120) return "Location must be 120 characters or fewer.";
    if (fields.image !== undefined && fields.image.length > 600_000) return "Review image is too large.";
    return null;
};

const sendReviewError = (res, error, message) => {
    if (error.code === 11000) {
        return res.status(409).json({ success: false, message: "You already have a review. Edit your existing review instead." });
    }
    if (error.name === "ValidationError" || error.name === "CastError") {
        return res.status(400).json({ success: false, message: error.message });
    }
    console.error(message, { name: error.name, code: error.code });
    return res.status(500).json({ success: false, message });
};

export const seedReviewsIfEmpty = async () => {
    if (await Review.countDocuments()) return;
    await Review.insertMany(legacyReviews.map((review) => ({
        ...review,
        id: `legacy-${review.id}`,
        role: "Investrade Client",
        userId: "",
        status: "approved"
    })));
};

export const listPublicReviews = async (_req, res) => {
    try {
        const reviews = await Review.find({}).select("+userId").sort({ createdAt: -1 }).lean();
        return res.status(200).json({
            success: true,
            reviews: await serializeReviews(reviews),
            total: reviews.length,
            averageRating: reviews.length
                ? Number((reviews.reduce((total, review) => total + review.rating, 0) / reviews.length).toFixed(1))
                : 0
        });
    } catch (error) {
        return sendReviewError(res, error, "Unable to load reviews.");
    }
};

export const listMyReviews = async (req, res) => {
    try {
        const reviews = await Review.find({ userId: String(req.user._id) })
            .select("+userId")
            .sort({ createdAt: -1 })
            .lean();
        return res.status(200).json({
            success: true,
            reviews: reviews.map((review) => serializeReview(review, req.user))
        });
    } catch (error) {
        return sendReviewError(res, error, "Unable to load your reviews.");
    }
};

export const createReview = async (req, res) => {
    const user = req.user;
    const name = getProfileDisplayName(user);
    const fields = pickFields(req.body || {}, clientEditableFields);
    if (req.body?.name !== undefined || req.body?.image !== undefined || req.body?.location !== undefined || req.body?.role !== undefined) {
        return res.status(400).json({ success: false, message: "Reviewer identity and role are managed by your account." });
    }
    fields.name = name;
    fields.role = getAccountRoleLabel(user.role);
    fields.location = trimString(user.country) || "";
    fields.image = trimString(user.image) || "";
    fields.status = "approved";
    const validationError = validateReviewFields(fields, { requireIdentity: true });
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    try {
        const review = await Review.create({ ...fields, userId: String(user._id) });
        return res.status(201).json({
            success: true,
            message: "Your review has been published.",
            review: serializeReview(review, user)
        });
    } catch (error) {
        return sendReviewError(res, error, "Unable to submit your review.");
    }
};

export const updateOwnReview = async (req, res) => {
    const fields = pickFields(req.body || {}, clientEditableFields);
    if (Object.keys(fields).length === 0) {
        return res.status(400).json({ success: false, message: "Update your rating or review text." });
    }
    fields.role = getAccountRoleLabel(req.user.role);
    fields.status = "approved";
    const validationError = validateReviewFields(fields);
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    try {
        const review = await findReviewById(req.params.reviewId).select("+userId");
        if (!review) return res.status(404).json({ success: false, message: "Review not found." });
        if (review.userId !== String(req.user._id)) return res.status(403).json({ success: false, message: "You can only edit your own review." });
        review.set(fields);
        await review.save();
        return res.status(200).json({
            success: true,
            message: "Your review has been updated and published.",
            review: serializeReview(review, req.user)
        });
    } catch (error) {
        return sendReviewError(res, error, "Unable to update your review.");
    }
};

export const deleteOwnReview = async (req, res) => {
    try {
        const review = await findReviewById(req.params.reviewId).select("+userId");
        if (!review) return res.status(404).json({ success: false, message: "Review not found." });
        if (review.userId !== String(req.user._id)) return res.status(403).json({ success: false, message: "You can only delete your own review." });
        await review.deleteOne();
        return res.status(200).json({ success: true, message: "Your review has been deleted." });
    } catch (error) {
        return sendReviewError(res, error, "Unable to delete your review.");
    }
};

export const listAllReviews = async (_req, res) => {
    try {
        const reviews = await Review.find({}).select("+userId").sort({ createdAt: -1 }).lean();
        return res.status(200).json({
            success: true,
            reviews: await serializeReviews(reviews),
            total: reviews.length
        });
    } catch (error) {
        return sendReviewError(res, error, "Unable to load review management data.");
    }
};

export const createAdminReview = async (req, res) => {
    const fields = pickFields(req.body || {}, adminEditableFields);
    fields.role = "Investrade Client";
    fields.status = "approved";
    const validationError = validateReviewFields(fields, { requireIdentity: true });
    if (validationError) return res.status(400).json({ success: false, message: validationError });
    if (fields.rating === undefined || fields.review === undefined) {
        return res.status(400).json({ success: false, message: "A rating and review text are required." });
    }

    try {
        const review = await Review.create({ ...fields, userId: "" });
        return res.status(201).json({
            success: true,
            message: "Review created.",
            review: serializeReview(review)
        });
    } catch (error) {
        return sendReviewError(res, error, "Unable to create the review.");
    }
};

export const updateReview = async (req, res) => {
    const fields = pickFields(req.body || {}, adminEditableFields);
    if (Object.keys(fields).length === 0) {
        return res.status(400).json({ success: false, message: "Provide at least one review field to update." });
    }
    const validationError = validateReviewFields(fields);
    if (validationError) return res.status(400).json({ success: false, message: validationError });

    try {
        const review = await findReviewById(req.params.reviewId).select("+userId");
        if (!review) return res.status(404).json({ success: false, message: "Review not found." });
        review.set({ ...fields, status: "approved" });
        await review.save();
        return res.status(200).json({
            success: true,
            message: "Review updated.",
            review: (await serializeReviews([review]))[0]
        });
    } catch (error) {
        return sendReviewError(res, error, "Unable to update the review.");
    }
};

export const deleteReview = async (req, res) => {
    try {
        const review = await findReviewById(req.params.reviewId);
        if (!review) return res.status(404).json({ success: false, message: "Review not found." });
        await review.deleteOne();
        return res.status(200).json({ success: true, message: "Review deleted." });
    } catch (error) {
        return sendReviewError(res, error, "Unable to delete the review.");
    }
};