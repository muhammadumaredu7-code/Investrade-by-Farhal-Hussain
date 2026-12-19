export const SUPPORTED_DOCUMENT_TYPES = new Set([
    "application/pdf",
    "image/jpeg",
    "image/png",
    "image/webp",
    "image/gif"
]);

export const matchesFileSignature = ({ buffer, mimetype }) => {
    if (!buffer || !SUPPORTED_DOCUMENT_TYPES.has(mimetype)) return false;
    if (mimetype === "application/pdf") return buffer.subarray(0, 5).toString() === "%PDF-";
    if (mimetype === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    if (mimetype === "image/png") return buffer.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    if (mimetype === "image/gif") {
        const signature = buffer.subarray(0, 6).toString();
        return signature === "GIF87a" || signature === "GIF89a";
    }
    if (mimetype === "image/webp") {
        return buffer.subarray(0, 4).toString() === "RIFF"
            && buffer.subarray(8, 12).toString() === "WEBP";
    }
    return false;
};
