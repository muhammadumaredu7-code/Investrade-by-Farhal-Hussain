import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import AboutContent from "../../model/systemAnalytics/aboutModal.js";
import aboutDefaults from "../../config/aboutDefaults.js";
import {
    addAboutCollectionItem,
    deleteAboutCollectionItem,
    seedAboutIfEmpty,
    updateAboutCollectionItem,
    updateAboutContent
} from "./aboutController.js";

const originalMethods = new Map();

const replaceMethod = (method, implementation) => {
    if (!originalMethods.has(method)) {
        originalMethods.set(method, Object.getOwnPropertyDescriptor(AboutContent, method));
    }
    AboutContent[method] = implementation;
};

const restoreMethods = () => {
    for (const [method, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(AboutContent, method, descriptor);
        else delete AboutContent[method];
    }
    originalMethods.clear();
};

const makeResponse = () => ({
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

const createAboutDocument = () => ({
    aboutSection: { features: ["Original feature"] },
    aboutPage: { stats: [], detailedStory: [], values: [], timeline: [] },
    saves: 0,
    async save() {
        this.saves += 1;
        return this;
    }
});

afterEach(restoreMethods);

test("About seeding stores the default homepage and About page content only when missing", async () => {
    let created;
    replaceMethod("findById", async () => null);
    replaceMethod("create", async (document) => {
        created = document;
        return document;
    });

    await seedAboutIfEmpty();

    assert.deepEqual(created, { _id: "site-about", ...aboutDefaults });
});

test("About feature collection supports create, update and delete with Mongo state returned", async () => {
    const about = createAboutDocument();
    replaceMethod("findById", async () => about);

    const createResult = makeResponse();
    await addAboutCollectionItem({
        params: { section: "aboutSection", collection: "features" },
        body: { value: "  Personalized support  " }
    }, createResult);
    assert.equal(createResult.statusCode, 201);
    assert.deepEqual(about.aboutSection.features, ["Original feature", "Personalized support"]);

    const updateResponse = makeResponse();
    await updateAboutCollectionItem({
        params: { section: "aboutSection", collection: "features", itemId: "1" },
        body: { value: "Live coaching" }
    }, updateResponse);
    assert.equal(updateResponse.statusCode, 200);
    assert.deepEqual(about.aboutSection.features, ["Original feature", "Live coaching"]);

    const deleteResponse = makeResponse();
    await deleteAboutCollectionItem({
        params: { section: "aboutSection", collection: "features", itemId: "0" }
    }, deleteResponse);
    assert.equal(deleteResponse.statusCode, 200);
    assert.deepEqual(about.aboutSection.features, ["Live coaching"]);
    assert.deepEqual(deleteResponse.body.aboutSection.features, ["Live coaching"]);
    assert.equal(about.saves, 3);
});

test("About page list CRUD creates and validates full records", async () => {
    const about = new AboutContent({ _id: "site-about", ...structuredClone(aboutDefaults) });
    about.save = async function save() {
        await this.validate();
        return this;
    };
    replaceMethod("findById", async () => about);

    const createResult = makeResponse();
    await addAboutCollectionItem({
        params: { section: "aboutPage", collection: "stats" },
        body: { value: "300M+", label: "Markets analyzed", sub: "Across global markets" }
    }, createResult);
    assert.equal(createResult.statusCode, 201);
    const createdStat = about.aboutPage.stats.at(-1);
    assert.equal(createdStat.value, "300M+");
    assert.ok(createdStat.id);

    const updateResult = makeResponse();
    await updateAboutCollectionItem({
        params: { section: "aboutPage", collection: "stats", itemId: createdStat.id },
        body: { label: "Global markets analyzed" }
    }, updateResult);
    assert.equal(updateResult.statusCode, 200);
    assert.equal(createdStat.label, "Global markets analyzed");

    const deleteResult = makeResponse();
    await deleteAboutCollectionItem({
        params: { section: "aboutPage", collection: "stats", itemId: createdStat.id }
    }, deleteResult);
    assert.equal(deleteResult.statusCode, 200);
    assert.equal(about.aboutPage.stats.some((item) => item.id === createdStat.id), false);
    assert.equal(deleteResult.body.aboutPage.stats.length, about.aboutPage.stats.length);
});

test("About scalar updates preserve Mongo-backed collections", async () => {
    const about = new AboutContent({ _id: "site-about", ...structuredClone(aboutDefaults) });
    about.save = async function save() {
        await this.validate();
        return this;
    };
    replaceMethod("findById", async () => about);

    const response = makeResponse();
    await updateAboutContent({
        body: { aboutData: { aboutSection: { heading: "About our team" } } }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(about.aboutSection.heading, "About our team");
    assert.deepEqual(about.aboutSection.features, aboutDefaults.aboutSection.features);
});
