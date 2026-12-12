import express from "express";
import { protect } from "../middleware/Auth.js";
import {
    binanceWebhook,
    createPaymentCheckout,
    getPaymentStatus,
    safepayWebhook
} from "../controller/paymentController.js";

const router = express.Router();

router.post(
    "/checkout",
    express.json({ limit: "16kb" }),
    protect,
    createPaymentCheckout
);
router.get("/status/:merchantTradeNo", getPaymentStatus);
router.post(
    "/webhooks/safepay",
    express.raw({ type: "application/json", limit: "1mb" }),
    safepayWebhook
);
router.post(
    "/webhooks/binance",
    express.raw({ type: "application/json", limit: "1mb" }),
    binanceWebhook
);

export default router;