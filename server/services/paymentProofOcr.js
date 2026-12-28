import { createWorker } from "tesseract.js";

const months = {
    jan: 0, january: 0, feb: 1, february: 1, mar: 2, march: 2,
    apr: 3, april: 3, may: 4, jun: 5, june: 5, jul: 6, july: 6,
    aug: 7, august: 7, sep: 8, sept: 8, september: 8, oct: 9,
    october: 9, nov: 10, november: 10, dec: 11, december: 11
};

const toTimestamp = ({ year, month, day, hour, minute, second = 0, meridiem = "" }) => {
    let normalizedHour = Number(hour);
    if (meridiem) {
        if (normalizedHour < 1 || normalizedHour > 12) return null;
        normalizedHour %= 12;
        if (meridiem.toLowerCase() === "pm") normalizedHour += 12;
    }
    if (
        !Number.isInteger(year) || year < 2000 || year > 2100
        || !Number.isInteger(month) || month < 0 || month > 11
        || !Number.isInteger(day) || day < 1 || day > 31
        || !Number.isInteger(normalizedHour) || normalizedHour < 0 || normalizedHour > 23
        || !Number.isInteger(minute) || minute < 0 || minute > 59
        || !Number.isInteger(second) || second < 0 || second > 59
    ) return null;

    const date = new Date(Date.UTC(year, month, day, normalizedHour, minute, second) - 5 * 60 * 60 * 1000);
    const pakistanLocal = new Date(date.getTime() + 5 * 60 * 60 * 1000);
    if (
        pakistanLocal.getUTCFullYear() !== year
        || pakistanLocal.getUTCMonth() !== month
        || pakistanLocal.getUTCDate() !== day
    ) return null;
    return date;
};

const timePattern = String.raw`(\d{1,2}):(\d{2})(?::(\d{2}))?\s*(AM|PM)?`;

export const extractTransferTimestampFromText = (text) => {
    const normalized = String(text || "").replace(/[|]/g, " ").replace(/\s+/g, " ");
    const candidates = [];
    const add = (match, year, month, day, hour, minute, second, meridiem) => {
        const date = toTimestamp({
            year: Number(year),
            month: Number(month) - 1,
            day: Number(day),
            hour: Number(hour),
            minute: Number(minute),
            second: Number(second || 0),
            meridiem: meridiem || ""
        });
        if (date) candidates.push({ index: match.index, date });
    };

    const yearFirst = new RegExp(String.raw`(\d{4})[./-](\d{1,2})[./-](\d{1,2})[,\s]+${timePattern}`, "gi");
    for (const match of normalized.matchAll(yearFirst)) {
        add(match, match[1], match[2], match[3], match[4], match[5], match[6], match[7]);
    }

    const dayFirst = new RegExp(String.raw`(\d{1,2})[./-](\d{1,2})[./-](\d{4})[,\s]+${timePattern}`, "gi");
    for (const match of normalized.matchAll(dayFirst)) {
        add(match, match[3], match[2], match[1], match[4], match[5], match[6], match[7]);
    }

    const monthFirst = new RegExp(String.raw`([A-Za-z]{3,9})\s+(\d{1,2}),?\s+(\d{4})[,\s]+${timePattern}`, "gi");
    for (const match of normalized.matchAll(monthFirst)) {
        const month = months[match[1].toLowerCase()];
        if (month === undefined) continue;
        const date = toTimestamp({
            year: Number(match[3]),
            month,
            day: Number(match[2]),
            hour: Number(match[4]),
            minute: Number(match[5]),
            second: Number(match[6] || 0),
            meridiem: match[7] || ""
        });
        if (date) candidates.push({ index: match.index, date });
    }

    const dayMonth = new RegExp(String.raw`(\d{1,2})\s+([A-Za-z]{3,9})\s+(\d{4})[,\s]+${timePattern}`, "gi");
    for (const match of normalized.matchAll(dayMonth)) {
        const month = months[match[2].toLowerCase()];
        if (month === undefined) continue;
        const date = toTimestamp({
            year: Number(match[3]),
            month,
            day: Number(match[1]),
            hour: Number(match[4]),
            minute: Number(match[5]),
            second: Number(match[6] || 0),
            meridiem: match[7] || ""
        });
        if (date) candidates.push({ index: match.index, date });
    }

    candidates.sort((left, right) => left.index - right.index);
    return candidates[0]?.date || null;
};

const getAgeCutoff = (now, value, unit) => {
    const cutoff = new Date(now);
    if (unit === "hours") cutoff.setTime(cutoff.getTime() - value * 60 * 60 * 1000);
    else if (unit === "days") cutoff.setTime(cutoff.getTime() - value * 24 * 60 * 60 * 1000);
    else {
        const day = cutoff.getUTCDate();
        cutoff.setUTCDate(1);
        if (unit === "months") cutoff.setUTCMonth(cutoff.getUTCMonth() - value);
        else cutoff.setUTCFullYear(cutoff.getUTCFullYear() - value);
        const lastDay = new Date(Date.UTC(cutoff.getUTCFullYear(), cutoff.getUTCMonth() + 1, 0)).getUTCDate();
        cutoff.setUTCDate(Math.min(day, lastDay));
    }
    return cutoff.getTime();
};

export const validateTransferTimestampAge = ({
    transferTimestamp,
    maxAgeHours,
    maxAgeValue = maxAgeHours,
    maxAgeUnit = "hours",
    now = Date.now()
}) => {
    const timestamp = new Date(transferTimestamp).getTime();
    if (!Number.isFinite(timestamp)) return "We couldn't read a valid transfer date and time.";
    const ageValue = Number(maxAgeValue);
    if (!Number.isInteger(ageValue) || ageValue < 1 || !["hours", "days", "months", "years"].includes(maxAgeUnit)) {
        throw new TypeError("Screenshot age limit must have a positive integer and a supported unit.");
    }
    const nowTime = new Date(now).getTime();
    if (timestamp < getAgeCutoff(nowTime, ageValue, maxAgeUnit)) {
        const unitLabel = ageValue === 1 ? maxAgeUnit.slice(0, -1) : maxAgeUnit;
        return `This transfer screenshot is older than ${ageValue} ${unitLabel}. Upload a recent payment screenshot.`;
    }
    if (timestamp - nowTime > 5 * 60 * 1000) {
        return "The transfer time appears to be in the future. Check the screenshot and upload it again.";
    }
    return "";
};

export const scanPaymentProofTimestamp = async (imageBuffer) => {
    const worker = await createWorker("eng");
    try {
        const { data } = await worker.recognize(imageBuffer);
        const timestamp = extractTransferTimestampFromText(data.text);
        if (!timestamp) {
            const error = new Error("We couldn't read a transfer date and time. Upload a clear screenshot showing both.");
            error.status = 400;
            throw error;
        }
        return timestamp;
    } finally {
        await worker.terminate();
    }
};
