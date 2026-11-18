import cloudinary from "../config/cloudinary.js";
import Product from "../model/Product.js";

const uploadBuffer = (buffer) => new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
        { folder: "investrade/products", resource_type: "image" },
        (error, result) => error ? reject(error) : resolve(result)
    );
    stream.end(buffer);
});

const uploadDataUri = (dataUri) => cloudinary.uploader.upload(dataUri, {
    folder: "investrade/products",
    resource_type: "image"
});

const parseJsonField = (value) => {
    if (!value) return undefined;
    if (typeof value !== "string") return value;
    try {
        return JSON.parse(value);
    } catch {
        return value;
    }
};

const getPayload = (body = {}) => {
    const payload = { ...body };
    for (const key of ["pricingPlans", "features", "specs"]) {
        if (payload[key] !== undefined) payload[key] = parseJsonField(payload[key]);
    }
    return payload;
};

const uploadProductImage = async (req, payload) => {
    if (req.file) {
        return uploadBuffer(req.file.buffer);
    }

    const image = payload.image || payload.imageData;
    if (typeof image === "string" && /^data:image\/[^;]+;base64,/i.test(image)) {
        return uploadDataUri(image);
    }
    if (typeof payload.mediaUrl === "string" && /^https?:\/\//i.test(payload.mediaUrl)) {
        return cloudinary.uploader.upload(payload.mediaUrl, {
            folder: "investrade/products",
            resource_type: "image"
        });
    }

    return null;
};

const setFirstPlanPrices = (payload) => {
    if (Array.isArray(payload.pricingPlans) && payload.pricingPlans.length > 0) {
        payload.pricePKR = `${payload.pricingPlans[0].pricePKR} (${payload.pricingPlans[0].duration})`;
        payload.priceUSD = `${payload.pricingPlans[0].priceUSD} (${payload.pricingPlans[0].duration})`;
    }
};

export const listProducts = async (req, res) => {
    try {
        const filter = {};
        if (req.query.active === "true") filter.isActive = true;
        if (req.query.category) filter.category = req.query.category;

        const products = await Product.find(filter).sort({ createdAt: -1 });
        return res.status(200).json({ success: true, count: products.length, products });
    } catch (error) {
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const getProductById = async (req, res) => {
    try {
        const product = await Product.findById(req.params.productId);
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }
        return res.status(200).json({ success: true, product });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Product not found" });
        }
        return res.status(500).json({ success: false, message: error.message });
    }
};

export const createProduct = async (req, res) => {
    try {
        const payload = getPayload(req.body);
        const uploadedImage = await uploadProductImage(req, payload);
        delete payload.image;
        delete payload.imageData;
        setFirstPlanPrices(payload);

        if (uploadedImage) {
            payload.mediaUrl = uploadedImage.secure_url;
            payload.imagePublicId = uploadedImage.public_id;
        }

        if (!payload.mediaUrl && !uploadedImage) {
            return res.status(400).json({ success: false, message: "Product image is required" });
        }

        const product = await Product.create(payload);
        return res.status(201).json({ success: true, product });
    } catch (error) {
        return res.status(error.name === "ValidationError" ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const updateProduct = async (req, res) => {
    try {
        const product = await Product.findById(req.params.productId);
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        const payload = getPayload(req.body);
        const uploadedImage = await uploadProductImage(req, payload);
        delete payload.image;
        delete payload.imageData;
        delete payload.imagePublicId;

        if (uploadedImage) {
            if (product.imagePublicId) {
                await cloudinary.uploader.destroy(product.imagePublicId);
            }
            payload.mediaUrl = uploadedImage.secure_url;
            payload.imagePublicId = uploadedImage.public_id;
        }

        Object.assign(product, payload);
        if (Array.isArray(product.pricingPlans) && product.pricingPlans.length > 0) {
            product.pricePKR = `${product.pricingPlans[0].pricePKR} (${product.pricingPlans[0].duration})`;
            product.priceUSD = `${product.pricingPlans[0].priceUSD} (${product.pricingPlans[0].duration})`;
        }

        await product.save();
        return res.status(200).json({ success: true, product });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Product not found" });
        }
        return res.status(error.name === "ValidationError" ? 400 : 500).json({
            success: false,
            message: error.message
        });
    }
};

export const deleteProduct = async (req, res) => {
    try {
        const product = await Product.findById(req.params.productId);
        if (!product) {
            return res.status(404).json({ success: false, message: "Product not found" });
        }

        if (product.imagePublicId) {
            await cloudinary.uploader.destroy(product.imagePublicId);
        }
        await product.deleteOne();

        return res.status(200).json({
            success: true,
            message: "Product deleted successfully"
        });
    } catch (error) {
        if (error.name === "CastError") {
            return res.status(404).json({ success: false, message: "Product not found" });
        }
        return res.status(500).json({ success: false, message: "Product could not be deleted: " + error.message });
    }
};