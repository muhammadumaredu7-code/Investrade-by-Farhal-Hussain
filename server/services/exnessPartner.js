export const isValidExnessPartnerLink = (value) => {
    if (!value) return true;
    try {
        const url = new URL(value);
        const host = url.hostname.toLowerCase();
        return url.protocol === "https:"
            && !url.username
            && !url.password
            && (host === "exness.com"
                || host.endsWith(".exness.com")
                || host === "exnessonelink.com"
                || host.endsWith(".exnessonelink.com")
                || host === "toexness.com"
                || host.endsWith(".toexness.com"));
    } catch {
        return false;
    }
};

export const isValidExnessPartnerCode = (value) => (
    typeof value === "string"
    && value.length <= 80
    && !/[\u0000-\u001f\u007f]/.test(value)
);
