import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import cloudinary from "../config/cloudinary.js";
import Product from "../model/Product.js";
import { createProduct, updateProduct } from "./Product.js";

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

test("product creation persists an allowed external walkthrough link", async () => {
    let savedProduct;
    replaceMethod(cloudinary.uploader, "upload", async () => ({
        secure_url: "https://res.cloudinary.com/demo/image/upload/product.jpg",
        public_id: "product-image"
    }));
    replaceMethod(Product, "create", async (payload) => {
        savedProduct = payload;
        return payload;
    });

    const response = createResponse();
    await createProduct({
        body: {
            title: "Signal Bot",
            category: "Bots & Signals",
            mediaUrl: "https://example.com/product.jpg",
            howItWorksVideoUrl: "https://youtu.be/abc123"
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(savedProduct.howItWorksVideoUrl, "https://youtu.be/abc123");
    assert.equal(savedProduct.howItWorksVideoSource, "external");
    assert.equal(savedProduct.howItWorksVideoPublicId, "");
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

test("product creation rejects unsupported walkthrough links", async () => {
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
            howItWorksVideoUrl: "https://untrusted.example/video"
        }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(productCreated, false);
});