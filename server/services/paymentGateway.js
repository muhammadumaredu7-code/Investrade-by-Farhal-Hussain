import { createHmac, randomBytes } from "node:crypto";

const normalizeApiUrl = (url) => String(url || "").trim().replace(/\/+$/, "");

const getEnv = (name) => String(process.env[name] || "").trim();

const getSafepayEnvironment = () => {
    const environment = getEnv("SAFEPAY_ENVIRONMENT").toLowerCase();
    return ["development", "sandbox", "production"].includes(environment)
        ? environment
        : "production";
};

const getSafepayCheckoutBaseUrl = () => {
    const environment = getSafepayEnvironment();
    if (environment === "sandbox") return "https://sandbox.api.getsafepay.com/embedded/";
    if (environment === "development") return "https://dev.api.getsafepay.com/embedded/";
    return "https://getsafepay.com/embedded/";
};

const getSafepayApiUrl = () => {
    const configuredUrl = normalizeApiUrl(getEnv("SAFEPAY_API_URL"));
    if (configuredUrl) return configuredUrl;
    return getSafepayEnvironment() === "production"
        ? "https://api.getsafepay.com"
        : getSafepayEnvironment() === "sandbox"
            ? "https://sandbox.api.getsafepay.com"
            : "https://dev.api.getsafepay.com";
};

const getBinanceApiUrl = () => {
    const configuredUrl = normalizeApiUrl(getEnv("BINANCE_PAY_API_URL"));
    if (!configuredUrl) return "https://bpay.binanceapi.com";
    return configuredUrl.replace(/\/binancepay\/openapi\/v2\/(?:order|orderQuery)\/?$/i, "");
};

const parseJsonResponse = async (response) => {
    const text = await response.text();
    if (!text) return {};
    try {
        return JSON.parse(text);
    } catch {
        throw new Error(`Payment provider returned an invalid response (${response.status}).`);
    }
};

const getProviderErrorMessage = (payload, fallback) =>
    payload?.message
    || payload?.error?.message
    || payload?.error_description
    || payload?.errorMessage
    || payload?.data?.message
    || payload?.data?.errorMessage
    || fallback;

const extractSafepayTracker = (payload) =>
    payload?.tracker?.token
    || payload?.data?.tracker?.token
    || payload?.data?.tracker
    || payload?.tracker
    || payload?.token;

export const extractSafepayStatus = (payload) =>
    payload?.data?.is_success === true
    || payload?.data?.attempts?.some((attempt) => attempt?.is_success === true)
    || payload?.data?.events?.some((event) =>
        String(event?.type || "").toUpperCase() === "CAPTURE"
        && String(event?.reason || "").toLowerCase().includes("successful")
    )
        ? "PAID"
        : String(
            payload?.data?.status
            || payload?.data?.state
            || payload?.data?.payment?.status
            || payload?.status
            || payload?.payment?.status
            || ""
        ).toUpperCase();

const extractBinanceStatus = (payload) =>
    String(
        payload?.data?.orderStatus
        || payload?.data?.status
        || payload?.orderStatus
        || payload?.status
        || ""
    ).toUpperCase();

const buildSafepayCheckoutUrl = ({ tracker, passportToken, redirectUrl, cancelUrl, merchantTradeNo }) => {
    const params = new URLSearchParams({
        environment: getSafepayEnvironment(),
        tbt: passportToken,
        tracker,
        source: "hosted",
        order_id: merchantTradeNo,
        redirect_url: redirectUrl,
        cancel_url: cancelUrl
    });
    return `${getSafepayCheckoutBaseUrl()}?${params.toString()}`;
};

export const createSafepayCheckout = async ({
    amount,
    merchantTradeNo,
    redirectUrl,
    cancelUrl,
    userId
}) => {
    const secretKey = getEnv("SAFEPAY_SECRET_KEY");
    const merchantApiKey = getEnv("SAFEPAY_MERCHANT_API_KEY");
    if (!secretKey || !merchantApiKey) {
        throw new Error("Safepay credentials are not configured.");
    }

    const apiUrl = getSafepayApiUrl();
    const response = await fetch(`${apiUrl}/order/payments/v3/`, {
        method: "POST",
        headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "x-sfpy-merchant-secret": secretKey
        },
        body: JSON.stringify({
            merchant_api_key: merchantApiKey,
            intent: "CYBERSOURCE",
            mode: "payment",
            currency: "PKR",
            amount: Math.round(amount * 100),
            order_id: merchantTradeNo,
            user_id: userId
        })
    });
    const payload = await parseJsonResponse(response);
    if (!response.ok) {
        throw new Error(getProviderErrorMessage(payload, "Safepay checkout could not be created."));
    }
    const tracker = extractSafepayTracker(payload);
    if (!tracker) {
        throw new Error("Safepay did not return a payment tracker.");
    }

    const passportResponse = await fetch(`${apiUrl}/client/passport/v1/token`, {
        method: "POST",
        headers: {
            Accept: "application/json",
            "Content-Type": "application/json",
            "x-sfpy-merchant-secret": secretKey
        },
        body: "{}"
    });
    const passportPayload = await parseJsonResponse(passportResponse);
    if (!passportResponse.ok) {
        throw new Error(getProviderErrorMessage(passportPayload, "Safepay checkout session could not be authenticated."));
    }
    const passportToken = passportPayload?.data;
    if (typeof passportToken !== "string" || !passportToken) {
        throw new Error("Safepay did not return a checkout passport token.");
    }

    return {
        redirectUrl: buildSafepayCheckoutUrl({
            tracker,
            passportToken,
            redirectUrl,
            cancelUrl,
            merchantTradeNo
        }),
        providerOrderId: tracker
    };
};

const signBinancePayload = ({ timestamp, nonce, body, secret }) =>
    createHmac("sha512", secret)
        .update(`${timestamp}${nonce}${body}`)
        .digest("hex");

export const createBinanceCheckout = async ({
    amount,
    merchantTradeNo,
    itemTitle,
    itemId,
    redirectUrl,
    cancelUrl,
    webhookUrl
}) => {
    const apiKey = getEnv("BINANCE_PAY_API_KEY");
    const apiSecret = getEnv("BINANCE_PAY_API_SECRET");
    const certificateSn = getEnv("BINANCE_PAY_CERTIFICATE_SN");
    if (!apiKey || !apiSecret || !certificateSn) {
        throw new Error("Binance Pay credentials are not configured.");
    }

    const timestamp = String(Date.now());
    const nonce = randomBytes(16).toString("hex");
    const body = JSON.stringify({
        env: { terminalType: "WEB" },
        merchantTradeNo,
        orderAmount: Number(amount).toFixed(2),
        currency: "USDT",
        goods: {
            goodsType: "01",
            goodsCategory: "Z000",
            referenceGoodsId: String(itemId).slice(0, 128),
            goodsName: String(itemTitle || "Investrade purchase").slice(0, 128)
        },
        returnUrl: redirectUrl,
        cancelUrl,
        webhookUrl
    });
    const signature = signBinancePayload({ timestamp, nonce, body, secret: apiSecret });
    const apiUrl = getBinanceApiUrl();
    const response = await fetch(`${apiUrl}/binancepay/openapi/v2/order`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "BinancePay-Key": apiKey,
            "BinancePay-Timestamp": timestamp,
            "BinancePay-Nonce": nonce,
            "BinancePay-Certificate-SN": certificateSn,
            "BinancePay-Signature": signature
        },
        body
    });
    const payload = await parseJsonResponse(response);
    if (!response.ok || payload?.status !== "000000") {
        throw new Error(getProviderErrorMessage(payload, "Binance Pay checkout could not be created."));
    }
    const redirect = payload?.data?.checkoutUrl || payload?.data?.checkoutUrlV2;
    if (!redirect) {
        throw new Error("Binance Pay did not return a checkout URL.");
    }

    return {
        redirectUrl: redirect,
        providerOrderId: payload?.data?.prepayId || payload?.data?.merchantTradeNo || merchantTradeNo
    };
};

export const querySafepayPayment = async (tracker) => {
    const secretKey = getEnv("SAFEPAY_SECRET_KEY");
    if (!secretKey) throw new Error("Safepay credentials are not configured.");
    const apiUrl = getSafepayApiUrl();
    const response = await fetch(`${apiUrl}/reporter/api/v1/payments/${encodeURIComponent(tracker)}`, {
        headers: {
            Accept: "application/json",
            "x-sfpy-merchant-secret": secretKey
        }
    });
    const payload = await parseJsonResponse(response);
    if (!response.ok) {
        throw new Error(getProviderErrorMessage(payload, "Safepay payment status could not be checked."));
    }
    return extractSafepayStatus(payload);
};

export const queryBinancePayment = async (merchantTradeNo) => {
    const apiKey = getEnv("BINANCE_PAY_API_KEY");
    const apiSecret = getEnv("BINANCE_PAY_API_SECRET");
    const certificateSn = getEnv("BINANCE_PAY_CERTIFICATE_SN");
    if (!apiKey || !apiSecret || !certificateSn) {
        throw new Error("Binance Pay credentials are not configured.");
    }

    const timestamp = String(Date.now());
    const nonce = randomBytes(16).toString("hex");
    const body = JSON.stringify({ merchantTradeNo });
    const signature = signBinancePayload({ timestamp, nonce, body, secret: apiSecret });
    const apiUrl = getBinanceApiUrl();
    const response = await fetch(`${apiUrl}/binancepay/openapi/v2/orderQuery`, {
        method: "POST",
        headers: {
            "Content-Type": "application/json",
            "BinancePay-Key": apiKey,
            "BinancePay-Timestamp": timestamp,
            "BinancePay-Nonce": nonce,
            "BinancePay-Certificate-SN": certificateSn,
            "BinancePay-Signature": signature
        },
        body
    });
    const payload = await parseJsonResponse(response);
    if (!response.ok || payload?.status !== "000000") {
        throw new Error(getProviderErrorMessage(payload, "Binance Pay status could not be checked."));
    }
    return extractBinanceStatus(payload);
};

export const isPaidStatus = (status) =>
    ["PAID", "SUCCESS", "SUCCEEDED", "COMPLETED", "CAPTURED", "CHARGED", "TRACKER_PAID"].includes(
        String(status || "").toUpperCase()
    );

export const verifySafepayWebhook = ({ rawBody, signature }) => {
    const secret = getEnv("SAFEPAY_WEBHOOK_SECRET") || getEnv("SAFEPAY_SECRET_KEY");
    if (!secret || !signature) return false;
    const expected = createHmac("sha256", secret).update(rawBody).digest("hex");
    return expected === String(signature).trim().replace(/^sha256=/i, "").toLowerCase();
};

export const verifyBinanceWebhook = ({ rawBody, timestamp, nonce, signature }) => {
    const secret = getEnv("BINANCE_PAY_API_SECRET");
    if (!secret || !timestamp || !nonce || !signature) return false;
    const expected = createHmac("sha512", secret)
        .update(`${timestamp}${nonce}${rawBody}`)
        .digest("hex");
    return expected === String(signature).trim().toLowerCase();
};