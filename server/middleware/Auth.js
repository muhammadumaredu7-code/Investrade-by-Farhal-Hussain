import User from "../model/User.js";
import { getAuth } from "@clerk/express";

// Middleware to authenticate user
export const protect = async (req, res, next) => { 
    const { userId } = getAuth(req);
    if (!userId) {
        return res.status(401).json({ success: false, message: "Not Authorized" });
    }

    try {
        const user = await User.findById(userId);
        if (!user) {
            return res.status(403).json({ success: false, message: "User profile not found" });
        }
        req.user = user;
        return next();
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const userAuth = protect;
export const requireUserProfile = protect;

export const adminAuth = (req, res, next) => {
    if (!req.user || req.user.role !== "admin") {
        return res.status(403).json({ success: false, message: "Admin access required" });
    }
    return next();
};
