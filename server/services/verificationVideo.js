export const isAllowedVerificationVideoUrl = (value) => {
    if (!value) return true;
    try {
        const url = new URL(value);
        const host = url.hostname.toLowerCase();
        return url.protocol === "https:"
            && !url.username
            && !url.password
            && (host === "youtu.be"
                || host === "youtube.com"
                || host.endsWith(".youtube.com")
                || host === "drive.google.com");
    } catch {
        return false;
    }
};

export const getConfiguredVerificationVideoUrl = (accountOpeningPage, status) => {
    const configuredUrls = accountOpeningPage?.verificationVideoUrls || {};
    if (status === "VERIFICATION_CDC") return configuredUrls.cdc || "";
    if (status === "VERIFICATION_NCCPL") return configuredUrls.nccpl || "";
    return "";
};
