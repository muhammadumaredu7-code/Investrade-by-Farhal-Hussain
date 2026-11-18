import express from "express";
import "dotenv/config";
import cors from "cors";
import connectDB from "./config/db.js";
import { clerkMiddleware } from '@clerk/express';
import clerkWebhooks from "./controller/clerkWebhook.js";
import productRoutes from "./routes/productRoutes.js";
import signalRoutes from "./routes/signalRoutes.js";
import courseRoutes from "./routes/courseRoutes.js";
import accountRoutes from "./routes/accountRoutes.js";
import accountManagmentRoutes from "./routes/accountManagmentRoutes.js";
import aboutRoutes from "./routes/systemAnalytics/aboutRoutes.js";
import blogsRoutes from "./routes/systemAnalytics/blogsRoutes.js";
import contactRoutes from "./routes/systemAnalytics/contactRoutes.js";
import footerRoutes from "./routes/systemAnalytics/footerRoutes.js";
import communityRoutes from "./routes/systemAnalytics/communityRoutes.js";
import accountsOpenRoutes from "./routes/systemAnalytics/accountsOpenRoutes.js";


const app = express()
app.use(cors()) // Enable Cross-Origin Resources Sharing

// API to listen to Stripe Webhooks


// API to listen to Clerk Webhooks
app.post('/api/clerk', express.raw({ type: 'application/json' }), clerkWebhooks);

// Middleware for all non-webhook API routes
app.use(express.json({ limit: "8mb" }));
app.use(clerkMiddleware());
app.use('/api/products', productRoutes);
app.use('/api/signals', signalRoutes);
app.use('/api/courses', courseRoutes);
app.use('/api/accounts', accountRoutes);
app.use('/api/account-management', accountManagmentRoutes);
app.use('/api/system-analytics/about', aboutRoutes);
app.use('/api/system-analytics/blogs', blogsRoutes);
app.use('/api/system-analytics/contact', contactRoutes);
app.use('/api/system-analytics/footer', footerRoutes);
app.use('/api/system-analytics/community', communityRoutes);
app.use('/api/system-analytics/account-opening', accountsOpenRoutes);

app.get('/', (req, res) => res.send("API is working"))



const PORT = process.env.PORT || 5000;

const startServer = async () => {
    try {
        await connectDB();
        app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
    } catch (error) {
        console.error("Failed to start server:", error.message);
        process.exit(1);
    }
};

startServer();
