import express from "express";
import {
    getEconomicCalendar,
    getEconomicCalendarEvents
} from "../controller/economicCalendarController.js";

const router = express.Router();

router.get("/high-impact", getEconomicCalendar);
router.get("/events", getEconomicCalendarEvents);

export default router;
