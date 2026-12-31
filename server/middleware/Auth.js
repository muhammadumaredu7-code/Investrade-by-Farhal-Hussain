import jwt from "jsonwebtoken";
import User from "../model/User.js";

const SESSION_COOKIE = "investrade_session";

const getSessionToken = (req) => {
    const authorization = req.get?.("authorization") || req.headers?.authorization;
    const bearerToken = typeof authorization === "string"
        ? authorization.match(/^Bearer\s+(.+)$/i)?.[1]?.trim()
        : null;
    return bearerToken || req.cookies?.[SESSION_COOKIE];
};

export const protect = async (req, res, next) => {
    const token = getSessionToken(req);
    if (!token) {
        return res.status(401).json({ success: false, message: "Please sign in to continue." });
    }

    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) {
        return res.status(503).json({ success: false, message: "Authentication is not configured on the server." });
    }

    try {
        const payload = jwt.verify(token, secret, {
            issuer: "investrade-api",
            audience: "investrade-client"
        });
        const user = await User.findById(payload.sub);
        if (!user || user.status !== "active") {
            return res.status(401).json({ success: false, message: "Your session is no longer active." });
        }
        req.user = user;
        return next();
    } catch (error) {
        if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
            return res.status(401).json({ success: false, message: "Your session is invalid or expired." });
        }
        return next(error);
    }
};

export const optionalProtect = async (req, _res, next) => {
    const token = getSessionToken(req);
    if (!token) return next();

    const secret = process.env.JWT_SECRET;
    if (!secret || secret.length < 32) return next();

    try {
        const payload = jwt.verify(token, secret, {
            issuer: "investrade-api",
            audience: "investrade-client"
        });
        const user = await User.findById(payload.sub);
        if (user?.status === "active") req.user = user;
        return next();
    } catch (error) {
        if (error.name === "JsonWebTokenError" || error.name === "TokenExpiredError") {
            return next();
        }
        return next(error);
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

export const teamMemberAuth = (req, res, next) => {
    if (!req.user || req.user.role !== "team_member") {
        return res.status(403).json({ success: false, message: "Team member access required" });
    }
    return next();
};
