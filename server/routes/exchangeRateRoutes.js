import express from "express";
import { getExchangeRate } from "../controller/exchangeRateController.js";

const router = express.Router();

router.get("/usd-pkr", getExchangeRate);

export default router;
