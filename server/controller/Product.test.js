import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import cloudinary from "../config/cloudinary.js";
import Product, { VipGroup } from "../model/Product.js";
import { createProduct, createVipGroup, updateProduct } from "./Product.js";

const originalMethods = [];

const replaceMethod = (target, method, implementation) => {
    originalMethods.push({ target, method, descriptor: Object.getOwnPropertyDescriptor(target, method) });
    target[method] = implementation;
};

const restoreMethods = () => {
    for (const { target, method, descriptor } of originalMethods.reverse()) {
        if (descriptor) Object.defineProperty(target, method, descriptor);
        else delete target[method];
    }
    originalMethods.length = 0;
};

const createResponse = () => ({
    statusCode: 200,
    body: null,
    status(code) {
        this.statusCode = code;
        return this;
    },
    json(body) {
        this.body = body;
        return this;
    }
});

afterEach(restoreMethods);

test("VIP group creation persists base and discounted prices", async () => {
    let savedGroup;
    replaceMethod(VipGroup, "create", async (payload) => {
        savedGroup = payload;
        return { toJSON: () => payload };
    });

    const response = createResponse();
    await createVipGroup({
        body: {
            marketId: "psx",
            name: "PSX",
            badge: "Stocks",
            description: "Market package",
            features: ["Daily analysis"],
            pricing: [{
                duration: "3 Months",
                basePricePKR: "14,000 PKR",
                basePriceUSD: "$50.00",
                pricePKR: "10,920 PKR",
                priceUSD: "$39.00",
                discount: "Best Value - Save 22%"
            }]
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(savedGroup.pricing[0].basePricePKR, "14,000 PKR");
    assert.equal(savedGroup.pricing[0].pricePKR, "10,920 PKR");
    assert.equal(savedGroup.pricing[0].priceUSD, "$39.00");
    assert.equal(savedGroup.pricing[0].discount, "Best Value - Save 22%");
});

test("product creation persists public media links and base and discounted plan prices", async () => {
    let savedProduct;
    replaceMethod(Product, "create", async (payload) => {
        savedProduct = payload;
        return payload;
    });

    const response = createResponse();
    await createProduct({
        body: {
            title: "Signal Bot",
            category: "Bots & Signals",
            mediaUrl: "https://media.example.com/product-demo.mp4?token=shareable",
            howItWorksVideoUrl: "https://media.example.com/walkthrough.mp4?token=shareable",
            pricingPlans: [{
                duration: "1 Month",
                basePricePKR: "14,000 PKR",
                basePriceUSD: "$50.00",
                pricePKR: "10,920 PKR",
                priceUSD: "$39.00",
                discount: "Best Value - Save 22%"
            }]
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(savedProduct.mediaUrl, "https://media.example.com/product-demo.mp4?token=shareable");
    assert.equal(savedProduct.howItWorksVideoUrl, "https://media.example.com/walkthrough.mp4?token=shareable");
    assert.equal(savedProduct.howItWorksVideoSource, "external");
    assert.equal(savedProduct.howItWorksVideoPublicId, "");
    assert.equal(savedProduct.pricingPlans[0].basePricePKR, "14,000 PKR");
    assert.equal(savedProduct.pricingPlans[0].basePriceUSD, "$50.00");
    assert.equal(savedProduct.pricingPlans[0].pricePKR, "10,920 PKR");
    assert.equal(savedProduct.pricingPlans[0].priceUSD, "$39.00");
    assert.equal(savedProduct.pricePKR, "10,920 PKR (1 Month)");
});

test("product creation uploads walkthrough videos to Cloudinary", async () => {
    let savedProduct;
    replaceMethod(cloudinary.uploader, "upload_stream", (options, callback) => ({
        end() {
            callback(null, {
                secure_url: `https://res.cloudinary.com/demo/${options.resource_type}/upload/walkthrough.mp4`,
                public_id: "walkthrough-video"
            });
        }
    }));
    replaceMethod(Product, "create", async (payload) => {
        savedProduct = payload;
        return payload;
    });

    const response = createResponse();
    await createProduct({
        body: { title: "Signal Bot", category: "Bots & Signals" },
        files: {
            image: [{ buffer: Buffer.from("image") }],
            howItWorksVideo: [{ buffer: Buffer.from("video") }]
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(savedProduct.howItWorksVideoUrl, "https://res.cloudinary.com/demo/video/upload/walkthrough.mp4");
    assert.equal(savedProduct.howItWorksVideoSource, "cloudinary");
    assert.equal(savedProduct.howItWorksVideoPublicId, "walkthrough-video");
});

test("product edits replace and remove the previous Cloudinary walkthrough", async () => {
    const product = {
        mediaUrl: "https://res.cloudinary.com/demo/image/upload/product.jpg",
        imagePublicId: "",
        howItWorksVideoUrl: "https://res.cloudinary.com/demo/video/upload/old.mp4",
        howItWorksVideoSource: "cloudinary",
        howItWorksVideoPublicId: "old-video",
        async save() {
            return this;
        }
    };
    const destroyedAssets = [];
    replaceMethod(Product, "findById", async () => product);
    replaceMethod(cloudinary.uploader, "destroy", async (publicId, options) => {
        destroyedAssets.push({ publicId, options });
        return { result: "ok" };
    });

    const response = createResponse();
    await updateProduct({
        params: { productId: "product-id" },
        body: { howItWorksVideoUrl: "https://drive.google.com/file/d/new-video/view" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(product.howItWorksVideoUrl, "https://drive.google.com/file/d/new-video/view");
    assert.equal(product.howItWorksVideoSource, "external");
    assert.equal(product.howItWorksVideoPublicId, "");
    assert.deepEqual(destroyedAssets, [{ publicId: "old-video", options: { resource_type: "video" } }]);
});

test("product creation rejects temporary blob walkthrough links", async () => {
    let productCreated = false;
    replaceMethod(Product, "create", async () => {
        productCreated = true;
    });

    const response = createResponse();
    await createProduct({
        body: {
            title: "Signal Bot",
            category: "Bots & Signals",
            mediaUrl: "https://example.com/product.jpg",
            howItWorksVideoUrl: "blob:https://chatgpt.com/123"
        }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(productCreated, false);
});

test("product updates replace external media and remove its previous Cloudinary image", async () => {
    const product = {
        mediaUrl: "https://res.cloudinary.com/demo/image/upload/product.jpg",
        imagePublicId: "old-product-image",
        async save() {
            return this;
        }
    };
    const destroyedAssets = [];
    replaceMethod(Product, "findById", async () => product);
    replaceMethod(cloudinary.uploader, "destroy", async (publicId) => {
        destroyedAssets.push(publicId);
        return { result: "ok" };
    });

    const response = createResponse();
    await updateProduct({
        params: { productId: "product-id" },
        body: { mediaUrl: "https://cdn.example.com/product-demo.webm" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(product.mediaUrl, "https://cdn.example.com/product-demo.webm");
    assert.equal(product.imagePublicId, "");
    assert.deepEqual(destroyedAssets, ["old-product-image"]);
});

test("product creation rejects non-HTTPS external media URLs", async () => {
    let productCreated = false;
    replaceMethod(Product, "create", async () => {
        productCreated = true;
    });

    const response = createResponse();
    await createProduct({
        body: {
            title: "Signal Bot",
            category: "Bots & Signals",
            mediaUrl: "http://media.example.com/product.mp4"
        }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(productCreated, false);
});