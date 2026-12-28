import BankTransferSettings from "../model/BankTransferSettings.js";

export const DEFAULT_BANK_TRANSFER_SETTINGS = Object.freeze({
    bankName: "Demo Bank (replace before use)",
    accountName: "Demo Account (replace before use)",
    accountNumber: "0000000000",
    iban: "PK00TEST0000000000000000",
    qrCodeUrl: "",
    qrCodePublicId: "",
    maxScreenshotAgeHours: 2,
    maxScreenshotAgeValue: 2,
    maxScreenshotAgeUnit: "hours"
});

export const getBankTransferSettings = async () => BankTransferSettings.findOneAndUpdate(
    { key: "primary" },
    { $setOnInsert: { key: "primary", ...DEFAULT_BANK_TRANSFER_SETTINGS } },
    { returnDocument: "after", upsert: true, setDefaultsOnInsert: true }
);

const hasValidIbanChecksum = (iban) => {
    const rearranged = `${iban.slice(4)}${iban.slice(0, 4)}`;
    const digits = [...rearranged].map((character) => (
        /[A-Z]/.test(character) ? String(character.charCodeAt(0) - 55) : character
    )).join("");
    let remainder = 0;
    for (const digit of digits) remainder = (remainder * 10 + Number(digit)) % 97;
    return remainder === 1;
};

export const isBankTransferConfigured = (settings) => {
    const bankName = String(settings?.bankName || "").trim();
    const accountName = String(settings?.accountName || "").trim();
    const accountNumber = String(settings?.accountNumber || "").replace(/\D/g, "");
    const iban = String(settings?.iban || "").replace(/\s/g, "").toUpperCase();
    return Boolean(
        bankName && !/demo|dummy|replace/i.test(bankName)
        && accountName && !/demo|dummy|replace/i.test(accountName)
        && /^\d{8,34}$/.test(accountNumber) && !/^0+$/.test(accountNumber)
        && /^PK\d{2}[A-Z0-9]{20}$/.test(iban) && !iban.includes("TEST")
        && hasValidIbanChecksum(iban)
    );
};

export const serializeBankTransferSettings = (settings) => ({
    bankName: settings.bankName,
    accountName: settings.accountName,
    accountNumber: settings.accountNumber,
    iban: settings.iban,
    qrCodeUrl: settings.qrCodeUrl,
    maxScreenshotAgeHours: settings.maxScreenshotAgeHours,
    maxScreenshotAgeValue: settings.maxScreenshotAgeValue ?? settings.maxScreenshotAgeHours ?? 2,
    maxScreenshotAgeUnit: settings.maxScreenshotAgeUnit || "hours",
    isConfigured: isBankTransferConfigured(settings)
});
