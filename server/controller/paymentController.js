import { randomBytes } from "node:crypto";
import Course from "../model/Course.js";
import Payment from "../model/Payment.js";
import Product, { VipGroup } from "../model/Product.js";
import User from "../model/User.js";
import {
    getBankTransferSettings,
    isBankTransferConfigured
} from "../services/bankTransferSettings.js";
import {
    createBinanceCheckout,
    createSafepayCheckout,
    isPaidStatus,
    queryBinancePayment,
    querySafepayPayment,
    verifyBinanceWebhook,
    verifySafepayWebhook
} from "../services/paymentGateway.js";
import {
    fulfillCourse,
    fulfillProduct,
    fulfillVip
} from "../services/paymentFulfillment.js";

const getClientUrl = () => {
    const configured = String(process.env.CLIENT_URL || "http://localhost:5173")
        .split(",")[0]
        .trim();
    return configured.replace(/\/+$/, "");
};

const getServerUrl = (req) => {
    const configured = String(process.env.SERVER_URL || "").trim();
    if (configured) return configured.replace(/\/+$/, "");
    return `${req.protocol}://${req.get("host")}`;
};

const parseAmount = (value) => {
    const match = String(value || "").match(/[\d,.]+/);
    if (!match) return null;
    const amount = Number(match[0].replace(/,/g, ""));
    return Number.isFinite(amount) && amount > 0 ? amount : null;
};

export const getItemDetails = async ({ itemType, itemId, plan }) => {
    if (itemType === "course") {
        const course = await Course.findById(String(itemId || "").trim());
        if (!course) return null;
        return {
            item: course,
            title: course.title,
            pkrAmount: parseAmount(course.pricePKR),
            usdtAmount: parseAmount(course.priceUSD)
        };
    }
    if (itemType === "product") {
        const product = await Product.findById(String(itemId || "").trim());
        if (!product || !product.isActive) return null;
        const selectedPlan = product.pricingPlans.find((item) =>
            item.duration === String(plan || "").trim()
        );
        if (!selectedPlan) return null;
        return {
            item: product,
            plan: selectedPlan,
            title: `${product.title} - ${selectedPlan.duration}`,
            pkrAmount: parseAmount(selectedPlan.pricePKR),
            usdtAmount: parseAmount(selectedPlan.priceUSD)
        };
    }
    if (itemType === "vip") {
        const group = await VipGroup.findOne({
            marketId: String(itemId || "").trim().toLowerCase()
        });
        if (!group) return null;
        const selectedPlan = group.pricing.find((item) =>
            item.duration === String(plan || "").trim()
        );
        if (!selectedPlan) return null;
        return {
            item: group,
            plan: selectedPlan,
            title: `${group.name} - ${selectedPlan.duration}`,
            pkrAmount: parseAmount(selectedPlan.pricePKR),
            usdtAmount: parseAmount(selectedPlan.priceUSD)
        };
    }
    return null;
};

const createMerchantTradeNo = () => `INV-${Date.now()}-${randomBytes(8).toString("hex")}`;

export const normalizeMerchantTradeNo = (value) =>
    String(value || "")
        .split(/[?&]/)[0]
        .trim();

const createProviderCheckout = async ({
    payment,
    itemDetails,
    req
}) => {
    const clientUrl = getClientUrl();
    const serverUrl = getServerUrl(req);
    const returnUrl = `${clientUrl}/payment-complete?merchantTradeNo=${encodeURIComponent(payment.merchantTradeNo)}`;
    const cancelUrl = `${clientUrl}/payment-complete?merchantTradeNo=${encodeURIComponent(payment.merchantTradeNo)}&cancelled=true`;
    if (payment.provider === "safepay") {
        return createSafepayCheckout({
            amount: payment.amount,
            merchantTradeNo: payment.merchantTradeNo,
            redirectUrl: returnUrl,
            cancelUrl,
            userId: String(payment.userId)
        });
    }
    return createBinanceCheckout({
        amount: payment.amount,
        merchantTradeNo: payment.merchantTradeNo,
        itemTitle: itemDetails.title,
        itemId: payment.itemId,
        redirectUrl: returnUrl,
        cancelUrl,
        webhookUrl: `${serverUrl}/api/payments/webhooks/binance`
    });
};

export const fulfillPayment = async (payment) => {
    if (payment.fulfillmentId) return payment.fulfillmentId;
    const user = await User.findById(payment.userId);
    if (!user) throw new Error("The payment user account could not be found.");
    const itemDetails = await getItemDetails({
        itemType: payment.itemType,
        itemId: payment.itemId,
        plan: payment.plan
    });
    if (!itemDetails) throw new Error("The purchased item is no longer available.");

    let result;
    if (payment.itemType === "course") {
        result = await fulfillCourse({
            user,
            course: itemDetails.item,
            provider: payment.provider
        });
    } else if (payment.itemType === "product") {
        result = await fulfillProduct({
            user,
            product: itemDetails.item,
            plan: itemDetails.plan,
            provider: payment.provider
        });
    } else {
        result = await fulfillVip({
            user,
            group: itemDetails.item,
            plan: itemDetails.plan,
            provider: payment.provider
        });
    }
    payment.fulfillmentId = result.fulfillmentId;
    payment.fulfilledAt = new Date();
    await payment.save();
    return result.fulfillmentId;
};

export const markPaymentPaid = async ({ merchantTradeNo, providerPayload = {} }) => {
    const payment = await Payment.findOne({ merchantTradeNo });
    if (!payment) return null;
    if (payment.status !== "paid") {
        payment.status = "paid";
        payment.providerPayload = providerPayload;
        await payment.save();
    }
    await fulfillPayment(payment);
    return payment;
};

const parseWebhookBody = (rawBody) => {
    try {
        return JSON.parse(Buffer.isBuffer(rawBody) ? rawBody.toString("utf8") : String(rawBody || "{}"));
    } catch {
        return {};
    }
};

export const createPaymentCheckout = async (req, res) => {
    try {
        const itemType = String(req.body?.itemType || "").trim();
        const itemId = String(req.body?.itemId || "").trim();
        const plan = String(req.body?.plan || "").trim();
        const paymentMethod = String(req.body?.paymentMethod || "").trim();
        if (!["course", "product", "vip"].includes(itemType)) {
            return res.status(400).json({ success: false, message: "Select a valid item to purchase." });
        }
        if (!["normal", "crypto", "bank_transfer"].includes(paymentMethod)) {
            return res.status(400).json({ success: false, message: "Select a valid payment method." });
        }
        if (!itemId) {
            return res.status(400).json({ success: false, message: "The item ID is missing." });
        }
        if (!req.user.email) {
            return res.status(400).json({ success: false, message: "Add an email address to your account before checkout." });
        }

        const itemDetails = await getItemDetails({ itemType, itemId, plan });
        if (!itemDetails) {
            return res.status(404).json({ success: false, message: "This item or plan is no longer available." });
        }
        const provider = paymentMethod === "crypto" ? "binance" : "bank_transfer";
        const amount = provider === "binance" ? itemDetails.usdtAmount : itemDetails.pkrAmount;
        if (!amount) {
            return res.status(400).json({
                success: false,
                message: `A valid ${provider === "binance" ? "USDT" : "PKR"} price is not configured for this item.`
            });
        }

        if (provider === "bank_transfer") {
            const settings = await getBankTransferSettings();
            if (!isBankTransferConfigured(settings)) {
                return res.status(503).json({
                    success: false,
                    message: "Bank transfer is not available until an administrator configures valid bank details."
                });
            }
        }

        const payment = await Payment.create({
            userId: req.user._id,
            itemType,
            itemId,
            plan,
            provider,
            merchantTradeNo: createMerchantTradeNo(),
            amount,
            currency: provider === "binance" ? "USDT" : "PKR",
            status: "pending"
        });
        if (provider === "bank_transfer") {
            return res.status(201).json({
                success: true,
                paymentMethod: "bank_transfer",
                merchantTradeNo: payment.merchantTradeNo,
                redirectUrl: `${getClientUrl()}/payment-bank-transfer?merchantTradeNo=${encodeURIComponent(payment.merchantTradeNo)}`
            });
        }
        try {
            const checkout = await createProviderCheckout({ payment, itemDetails, req });
            payment.providerOrderId = checkout.providerOrderId;
            payment.redirectUrl = checkout.redirectUrl;
            await payment.save();
            return res.status(201).json({
                success: true,
                redirectUrl: checkout.redirectUrl,
                merchantTradeNo: payment.merchantTradeNo
            });
        } catch (error) {
            payment.status = "failed";
            payment.providerPayload = { error: error.message };
            await payment.save();
            throw error;
        }
    } catch (error) {
        console.error("Payment checkout could not be started.", { message: error.message });
        return res.status(503).json({
            success: false,
            message: error.message || "Payment checkout could not be started."
        });
    }
};

export const getPaymentStatus = async (req, res) => {
    try {
        const merchantTradeNo = normalizeMerchantTradeNo(req.params?.merchantTradeNo);
        const payment = await Payment.findOne({ merchantTradeNo });
        if (!payment) {
            return res.status(404).json({ success: false, message: "Payment not found." });
        }
        if (payment.provider !== "bank_transfer" && payment.status !== "paid") {
            const providerStatus = payment.provider === "binance"
                ? await queryBinancePayment(payment.merchantTradeNo)
                : await querySafepayPayment(payment.providerOrderId);
            if (isPaidStatus(providerStatus)) {
                await markPaymentPaid({
                    merchantTradeNo: payment.merchantTradeNo,
                    providerPayload: { status: providerStatus }
                });
            }
        }
        if (payment.provider === "bank_transfer" && payment.status === "paid" && !payment.fulfillmentId) {
            await fulfillPayment(payment);
        }
        const updated = await Payment.findById(payment._id);
        return res.status(200).json({
            success: true,
            status: updated.status,
            fulfillmentId: updated.fulfillmentId,
            provider: updated.provider
        });
    } catch (error) {
        console.error("Payment status could not be checked.", { message: error.message });
        return res.status(503).json({ success: false, message: "Payment status could not be checked." });
    }
};

export const safepayWebhook = async (req, res) => {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    const signature = req.get("x-sfpy-signature") || req.get("x-safepay-signature");
    if (!verifySafepayWebhook({ rawBody, signature })) {
        return res.status(401).json({ success: false, message: "Invalid Safepay signature." });
    }
    const payload = parseWebhookBody(rawBody);
    const merchantTradeNo = payload?.merchant_trade_no
        || payload?.order_id
        || payload?.data?.merchant_trade_no
        || payload?.data?.order_id;
    if (!merchantTradeNo) {
        return res.status(400).json({ success: false, message: "Safepay webhook is missing the order ID." });
    }
    const status = extractWebhookStatus(payload);
    if (isPaidStatus(status)) {
        await markPaymentPaid({ merchantTradeNo, providerPayload: payload });
    }
    return res.status(200).json({ success: true });
};

export const binanceWebhook = async (req, res) => {
    const rawBody = Buffer.isBuffer(req.body) ? req.body : Buffer.from(JSON.stringify(req.body || {}));
    const signature = req.get("binancepay-signature");
    const timestamp = req.get("binancepay-timestamp");
    const nonce = req.get("binancepay-nonce");
    if (!verifyBinanceWebhook({ rawBody, timestamp, nonce, signature })) {
        return res.status(401).json({ success: false, message: "Invalid Binance Pay signature." });
    }
    const payload = parseWebhookBody(rawBody);
    const merchantTradeNo = payload?.data?.merchantTradeNo || payload?.merchantTradeNo;
    if (!merchantTradeNo) {
        return res.status(400).json({ success: false, message: "Binance Pay webhook is missing the order ID." });
    }
    const status = payload?.data?.orderStatus || payload?.orderStatus;
    if (isPaidStatus(status)) {
        await markPaymentPaid({ merchantTradeNo, providerPayload: payload });
    }
    return res.status(200).json({ success: true });
};

const extractWebhookStatus = (payload) =>
    payload?.status
    || payload?.payment_status
    || payload?.data?.status
    || payload?.data?.payment?.status
    || "";