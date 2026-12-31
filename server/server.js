import express from "express";
import "dotenv/config";
import cors from "cors";
import cookieParser from "cookie-parser";
import connectDB from "./config/db.js";
import authRoutes from "./routes/authRoutes.js";
import userRoutes from "./routes/userRoutes.js";
import productRoutes from "./routes/productRoutes.js";
import signalRoutes from "./routes/signalRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import courseEnrollmentRoutes from "./routes/courseEnrollmentRoutes.js";
import accountRoutes from "./routes/accountRoutes.js";
import accountManagmentRoutes from "./routes/accountManagmentRoutes.js";
import { seedVipGroupsIfEmpty } from "./controller/Product.js";
import { startSignalMonitor } from "./services/signalMonitor.js";
import aboutRoutes from "./routes/systemAnalytics/aboutRoutes.js";
import { seedAboutIfEmpty } from "./controller/systemAnalytics/aboutController.js";
import blogsRoutes from "./routes/systemAnalytics/blogsRoutes.js";
import contactRoutes from "./routes/systemAnalytics/contactRoutes.js";
import footerRoutes from "./routes/systemAnalytics/footerRoutes.js";
import communityRoutes from "./routes/systemAnalytics/communityRoutes.js";
import accountsOpenRoutes from "./routes/systemAnalytics/accountsOpenRoutes.js";
import tradingViewScannerRoutes from "./routes/tradingViewScannerRoutes.js";
import paymentRoutes from "./routes/paymentRoutes.js";
import multicardsRoutes from "./routes/systemAnalytics/multicardsRoutes.js";
import { seedMulticardsIfEmpty } from "./controller/systemAnalytics/multicardsController.js";
import reviewRoutes from "./routes/reviewRoutes.js";
import exchangeRateRoutes from "./routes/exchangeRateRoutes.js";
import economicCalendarRoutes from "./routes/economicCalendarRoutes.js";
import marketNewsRoutes from "./routes/marketNewsRoutes.js";
import notificationRoutes from "./routes/notificationRoutes.js";
import { seedReviewsIfEmpty } from "./controller/reviewController.js";


export const app = express()
let initializationPromise;

const clientOrigins = new Set(
    [
        ...(process.env.CLIENT_URL || "http://localhost:5173")
            .split(",")
            .map((origin) => origin.trim())
            .filter(Boolean),
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "https://investrade-by-farhal-hussain.vercel.app",
        "https://www.investrade.pk",
        "https://investrade.pk"
    ]
);
app.use(cors({
    origin: [...clientOrigins],
    credentials: true,
    maxAge: 600
}))

app.use(cookieParser());
app.use('/api/payments', paymentRoutes);
app.use(express.json({ limit: "8mb" }));
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/signals', signalRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/course-enrollments', courseEnrollmentRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/account-management', accountManagmentRoutes);
app.use('/api/tradingview-scanner', tradingViewScannerRoutes);
app.use('/api/system-analytics/about', aboutRoutes);
app.use('/api/system-analytics/blogs', blogsRoutes);
app.use('/api/system-analytics/contact', contactRoutes);
app.use('/api/system-analytics/footer', footerRoutes);
app.use('/api/system-analytics/community', communityRoutes);
app.use('/api/system-analytics/account-opening', accountsOpenRoutes);
app.use('/api/system-analytics/multicards', multicardsRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api/exchange-rates', exchangeRateRoutes);
app.use('/api/economic-calendar', economicCalendarRoutes);
app.use('/api/market-news', marketNewsRoutes);
app.use('/api/notifications', notificationRoutes);

app.get('/', (req, res) => res.send("API is working"))

const PORT = process.env.PORT || 5000;

const initializeApp = () => {
    if (!initializationPromise) {
        initializationPromise = (async () => {
            await connectDB();
            await seedAboutIfEmpty();
            await seedVipGroupsIfEmpty();
            await seedMulticardsIfEmpty();
            await seedReviewsIfEmpty();
            if (!process.env.VERCEL) startSignalMonitor();
        })().catch((error) => {
            initializationPromise = undefined;
            throw error;
        });
    }

    return initializationPromise;
};

const handler = async (req, res) => {
    const requestPath = req.url?.split("?")[0];

    if (req.method === "GET" && requestPath === "/") {
        return app(req, res);
    }

    if (requestPath === "/favicon.ico") {
        res.statusCode = 204;
        return res.end();
    }

    await initializeApp();
    return app(req, res);
};

export default handler;

if (!process.env.VERCEL) {
    const startServer = async () => {
        await initializeApp();
        app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    };

    startServer().catch((error) => {
        console.error("Failed to start server:", error.message);
        process.exit(1);
    });
}
