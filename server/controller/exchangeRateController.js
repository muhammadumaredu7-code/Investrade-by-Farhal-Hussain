import { getUsdPkrRate } from "../services/exchangeRate.js";

export const getExchangeRate = async (_req, res) => {
    try {
        const exchangeRate = await getUsdPkrRate();
        return res.status(200).json({ success: true, exchangeRate });
    } catch (error) {
        console.error("Unable to load the live USD/PKR exchange rate:", error.message);
        return res.status(503).json({
            success: false,
            message: "The live USD/PKR exchange rate is unavailable. Please retry before saving prices."
        });
    }
};
