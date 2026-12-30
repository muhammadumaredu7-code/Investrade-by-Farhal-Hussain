import express from "express";
import { getEconomicCalendar } from "../controller/economicCalendarController.js";

const router = express.Router();

router.get("/high-impact", getEconomicCalendar);

export default router;
