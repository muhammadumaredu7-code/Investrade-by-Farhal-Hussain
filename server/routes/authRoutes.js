import express from "express";
import {
    googleSignIn,
    signInWithEmail,
    signOut,
    signUpWithEmail,
    verifyEmailCode,
    resendVerificationCode,
    requestPasswordReset,
    verifyPasswordResetCode,
    completePasswordReset
} from "../controller/authController.js";

const router = express.Router();

router.post("/signup", signUpWithEmail);
router.post("/login", signInWithEmail);
router.post("/verify-email", verifyEmailCode);
router.post("/resend-verification", resendVerificationCode);
router.post("/password-reset/request", requestPasswordReset);
router.post("/password-reset/verify", verifyPasswordResetCode);
router.post("/password-reset/complete", completePasswordReset);
router.post("/google", googleSignIn);
router.post("/logout", signOut);

export default router;
