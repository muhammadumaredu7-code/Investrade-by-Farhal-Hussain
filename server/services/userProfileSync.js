import Blog from "../model/systemAnalytics/blogsModal.js";
import CommunityPost from "../model/systemAnalytics/communityPostModal.js";
import ContactMessage from "../model/systemAnalytics/contactMessageModal.js";
import Course from "../model/Course.js";
import CourseEnrollment from "../model/CourseEnrollment.js";
import { ProductPurchase, VipSubscription } from "../model/Product.js";
import Review from "../model/Review.js";

const getProfileDisplayName = (user) => (
    user.name?.trim()
    || user.username?.trim()
    || user.email?.trim()
    || "Investrade Member"
);

const getLegacyAuthorFilter = (userId, previousUser, root) => {
    const previousName = previousUser && getProfileDisplayName(previousUser);
    if (!previousUser?.image || !previousName) return { [`${root}.userId`]: userId };

    return {
        $or: [
            { [`${root}.userId`]: userId },
            {
                [`${root}.userId`]: { $in: ["", null] },
                [`${root}.name`]: previousName,
                [`${root}.avatar`]: previousUser.image
            }
        ]
    };
};

const getReviewRoleLabel = (role) => ({
    admin: "Investrade Admin",
    client: "Investrade Client",
    team_member: "Investrade Team Member",
    user: "Investrade Client",
    vip_client: "Investrade VIP Client"
}[role] || "Investrade Client");

export const syncUserProfileReferences = async (user, previousUser = null) => {
    const userId = String(user._id);
    const displayName = getProfileDisplayName(user);
    const image = user.image || "";
    const profileWrites = [
        CommunityPost.updateMany(
            { "author.userId": userId },
            { $set: { "author.name": displayName, "author.avatar": image } }
        ),
        CommunityPost.updateMany(
            { "comments.userId": userId },
            {
                $set: {
                    "comments.$[comment].userName": displayName,
                    "comments.$[comment].userAvatar": image
                }
            },
            { arrayFilters: [{ "comment.userId": userId }] }
        ),
        Course.updateMany(
            { "comments.userId": userId },
            {
                $set: {
                    "comments.$[comment].userName": displayName,
                    "comments.$[comment].userAvatar": image
                }
            },
            { arrayFilters: [{ "comment.userId": userId }] }
        ),
        Course.updateMany(
            getLegacyAuthorFilter(userId, previousUser, "instructor"),
            { $set: { "instructor.userId": userId, "instructor.name": displayName, "instructor.avatar": image } }
        ),
        Blog.updateMany(
            { "comments.userId": userId },
            {
                $set: {
                    "comments.$[comment].userName": displayName,
                    "comments.$[comment].userAvatar": image
                }
            },
            { arrayFilters: [{ "comment.userId": userId }] }
        ),
        Blog.updateMany(
            getLegacyAuthorFilter(userId, previousUser, "author"),
            { $set: { "author.userId": userId, "author.name": displayName, "author.avatar": image } }
        ),
        ContactMessage.updateMany(
            { userId },
            {
                $set: {
                    name: displayName,
                    email: user.email || "",
                    profileImage: image,
                    country: user.country || "",
                    ...(user.contact ? { whatsappNumber: user.contact } : {})
                }
            }
        ),
        ContactMessage.updateMany(
            { "replies.senderId": userId },
            {
                $set: {
                    "replies.$[reply].senderName": displayName,
                    "replies.$[reply].senderImage": image
                }
            },
            { arrayFilters: [{ "reply.senderId": userId }] }
        ),
        CourseEnrollment.updateMany(
            { userId },
            { $set: { customerName: displayName, customerImage: image } }
        ),
        VipSubscription.updateMany(
            { userId },
            { $set: { customerName: displayName } }
        ),
        ProductPurchase.updateMany(
            { userId },
            { $set: { customerName: displayName } }
        ),
        Review.updateMany(
            { userId },
            {
                $set: {
                    name: displayName,
                    image,
                    location: user.country || "",
                    role: getReviewRoleLabel(user.role)
                }
            }
        )
    ];

    const results = await Promise.allSettled(profileWrites);
    const failures = results.filter((result) => result.status === "rejected");
    if (failures.length > 0) {
        throw new AggregateError(
            failures.map((result) => result.reason),
            "One or more profile-linked records could not be synchronized."
        );
    }
};
