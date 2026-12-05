import {
    createCipheriv,
    createDecipheriv,
    createHash,
    randomBytes
} from "node:crypto";

const getEncryptionKey = () => {
    const encodedKey = process.env.ACCOUNT_CREDENTIALS_ENCRYPTION_KEY?.trim();
    const key = encodedKey ? Buffer.from(encodedKey, "base64") : Buffer.alloc(0);
    if (!encodedKey || key.length !== 32 || key.toString("base64") !== encodedKey) {
        const error = new Error("Secure account credential storage is not configured on the server.");
        error.code = "ACCOUNT_CREDENTIALS_ENCRYPTION_KEY_INVALID";
        error.status = 503;
        throw error;
    }
    return key;
};

export const createApplicationTrackingCode = () => randomBytes(24).toString("hex").toUpperCase();

export const hashApplicationTrackingCode = (trackingCode) => createHash("sha256")
    .update(String(trackingCode || "").trim().toUpperCase())
    .digest("hex");

export const encryptInvestorPassword = (password) => {
    const iv = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", getEncryptionKey(), iv);
    const ciphertext = Buffer.concat([
        cipher.update(String(password), "utf8"),
        cipher.final()
    ]);
    return {
        ciphertext: ciphertext.toString("base64"),
        iv: iv.toString("base64"),
        authTag: cipher.getAuthTag().toString("base64")
    };
};

export const decryptInvestorPassword = ({ ciphertext, iv, authTag }) => {
    const decipher = createDecipheriv(
        "aes-256-gcm",
        getEncryptionKey(),
        Buffer.from(iv, "base64")
    );
    decipher.setAuthTag(Buffer.from(authTag, "base64"));
    return Buffer.concat([
        decipher.update(Buffer.from(ciphertext, "base64")),
        decipher.final()
    ]).toString("utf8");
};
