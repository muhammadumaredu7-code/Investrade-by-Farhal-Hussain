import express from "express";
import { getMarketNews } from "../controller/marketNewsController.js";

const router = express.Router();

router.get("/", getMarketNews);

export default router;
