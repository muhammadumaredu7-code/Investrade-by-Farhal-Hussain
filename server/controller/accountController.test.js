import assert from "node:assert/strict";
import { once } from "node:events";
import { afterEach, test } from "node:test";
import { Writable } from "node:stream";
import { inflateRawSync } from "node:zlib";
import cloudinary from "../config/cloudinary.js";
import Account from "../model/Account.js";
import User from "../model/User.js";
import { createAccount, downloadAllAccountDocuments } from "./accountController.js";
import {
    ensureNomineeRelationField,
    validateAccountsOpenPage
} from "./systemAnalytics/accountsOpenController.js";

const originalMethods = new Map();
const originalFetch = globalThis.fetch;

const replaceMethod = (target, method, implementation) => {
    const key = `${target.modelName}.${method}`;
    if (!originalMethods.has(key)) {
        originalMethods.set(key, {
            target,
            method,
            descriptor: Object.getOwnPropertyDescriptor(target, method)
        });
    }
    target[method] = implementation;
};

const restoreMethods = () => {
    for (const { target, method, descriptor } of originalMethods.values()) {
        if (descriptor) Object.defineProperty(target, method, descriptor);
        else delete target[method];
    }
    originalMethods.clear();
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
afterEach(() => {
    globalThis.fetch = originalFetch;
});

const readZipEntries = (archive) => {
    const entries = new Map();
    const endRecordOffset = archive.lastIndexOf(Buffer.from([0x50, 0x4b, 0x05, 0x06]));
    let offset = archive.readUInt32LE(endRecordOffset + 16);
    while (archive.readUInt32LE(offset) === 0x02014b50) {
        const compressionMethod = archive.readUInt16LE(offset + 10);
        const compressedSize = archive.readUInt32LE(offset + 20);
        const filenameLength = archive.readUInt16LE(offset + 28);
        const extraLength = archive.readUInt16LE(offset + 30);
        const commentLength = archive.readUInt16LE(offset + 32);
        const localHeaderOffset = archive.readUInt32LE(offset + 42);
        const filename = archive.toString("utf8", offset + 46, offset + 46 + filenameLength);
        const localFilenameLength = archive.readUInt16LE(localHeaderOffset + 26);
        const localExtraLength = archive.readUInt16LE(localHeaderOffset + 28);
        const fileStart = localHeaderOffset + 30 + localFilenameLength + localExtraLength;
        const compressedFile = archive.subarray(fileStart, fileStart + compressedSize);
        const content = compressionMethod === 8 ? inflateRawSync(compressedFile) : compressedFile;
        entries.set(filename, content);
        offset += 46 + filenameLength + extraLength + commentLength;
    }
    return entries;
};

const validPsxFormResponses = () => ({
    fullName: "Client Name",
    cnic: "42101-1234567-1",
    mobileNumber: "03001234567",
    email: "client@example.com",
    ibanNumber: "PK36SCBL0000001123456702",
    nomineeRelation: "Father",
    nomineeName: "Nominee Name",
    nomineeCnic: "42101-1234567-1",
    nomineeDateOfBirth: "1990-01-01",
    nomineePhone: "03123456789",
    nomineeEmail: "nominee@example.com",
    occupation: "Student / Household"
});

test("PSX/PMEX application stores verified referral remarks with the user attribution", async () => {
    const referralUser = {
        _id: "team-member-1",
        role: "team_member",
        referralRemarks: "548 C/O Umar K6767 Commission ID"
    };
    let createdAccount;
    replaceMethod(User, "findById", async () => referralUser);
    replaceMethod(Account, "create", async (payload) => {
        createdAccount = payload;
        return { id: "application-1", ...payload, createdAt: new Date("2026-01-01T00:00:00Z") };
    });

    const response = createResponse();
    await createAccount({
        user: { _id: "client-1" },
        body: {
            marketId: "pmex",
            accountType: "PMEX trading account",
            fullName: "Client Name",
            email: "client@example.com",
            phone: "+923001234567",
            referrerId: referralUser._id,
            referralRemarks: referralUser.referralRemarks
        },
        files: {}
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdAccount.userId, "client-1");
    assert.equal(createdAccount.referralUserId, referralUser._id);
    assert.equal(createdAccount.referralRemarks, referralUser.referralRemarks);
});

test("account submission rejects referral remarks that do not match the referrer's saved profile", async () => {
    let accountWasCreated = false;
    replaceMethod(User, "findById", async () => ({
        _id: "team-member-1",
        role: "team_member",
        referralRemarks: "Saved referral"
    }));
    replaceMethod(Account, "create", async () => {
        accountWasCreated = true;
        return {};
    });

    const response = createResponse();
    await createAccount({
        user: { _id: "client-1" },
        body: {
            marketId: "pmex",
            accountType: "PMEX trading account",
            fullName: "Client Name",
            email: "client@example.com",
            phone: "+923001234567",
            referrerId: "team-member-1",
            referralRemarks: "Forged referral"
        },
        files: {}
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(accountWasCreated, false);
});

test("PSX account submission rejects malformed CNIC and IBAN values", async () => {
    let accountWasCreated = false;
    replaceMethod(Account, "create", async () => {
        accountWasCreated = true;
        return {};
    });

    for (const [field, value] of [["cnic", "1234"], ["ibanNumber", "PK00SCBL0000001123456702"]]) {
        const formResponses = validPsxFormResponses();
        formResponses[field] = value;
        const response = createResponse();
        await createAccount({
            user: { _id: "client-1" },
            body: {
                marketId: "psx",
                accountType: "PSX Saahulat",
                fullName: formResponses.fullName,
                email: formResponses.email,
                phone: formResponses.mobileNumber,
                formResponses: JSON.stringify(formResponses)
            },
            files: {}
        }, response);
        assert.equal(response.statusCode, 400, `${field} should fail validation`);
    }

    assert.equal(accountWasCreated, false);
});

test("PSX account submission accepts valid field formats before checking required documents", async () => {
    const formResponses = validPsxFormResponses();
    const response = createResponse();

    await createAccount({
        user: { _id: "client-1" },
        body: {
            marketId: "psx",
            accountType: "PSX Saahulat",
            fullName: formResponses.fullName,
            email: formResponses.email,
            phone: formResponses.mobileNumber,
            formResponses: JSON.stringify(formResponses)
        },
        files: {}
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(response.body.message, "Missing required PSX document: applicantNicFront");
});

test("PSX Saahulat account submission does not require income proof", async () => {
    let uploadCount = 0;
    let createdAccount;
    replaceMethod(cloudinary.uploader, "upload_stream", (_options, callback) => ({
        end() {
            uploadCount += 1;
            callback(null, {
                secure_url: `https://cloudinary.example/document-${uploadCount}`,
                public_id: `document-${uploadCount}`,
                resource_type: "image",
                format: "jpg"
            });
        }
    }));
    replaceMethod(Account, "create", async (payload) => {
        createdAccount = payload;
        return { id: "psx-application-1", ...payload, createdAt: new Date("2026-01-01T00:00:00Z") };
    });

    const documentKeys = [
        "applicantNicFront", "applicantNicBack", "nomineeNicFront", "nomineeNicBack",
        "ibanChequeProof", "signatureProof", "depositSlip"
    ];
    const files = Object.fromEntries(documentKeys.map((key) => [key, [{
        originalname: `${key}.jpg`,
        mimetype: "image/jpeg",
        buffer: Buffer.from([0xff, 0xd8, 0xff]),
        size: 3
    }]]));
    const formResponses = validPsxFormResponses();
    const response = createResponse();

    await createAccount({
        user: { _id: "client-1" },
        body: {
            marketId: "psx",
            accountType: "PSX Saahulat",
            fullName: formResponses.fullName,
            email: formResponses.email,
            phone: formResponses.mobileNumber,
            formResponses: JSON.stringify(formResponses)
        },
        files
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(uploadCount, 7);
    assert.equal(createdAccount.documents.some((document) => document.key === "incomeProof"), false);
});

test("PSX account submission rejects documents whose file signatures do not match their MIME type", async () => {
    let cloudinaryUploadWasAttempted = false;
    replaceMethod(cloudinary.uploader, "upload_stream", () => {
        cloudinaryUploadWasAttempted = true;
        throw new Error("Cloudinary must not receive an invalid file");
    });

    const documentKeys = [
        "applicantNicFront", "applicantNicBack", "nomineeNicFront", "nomineeNicBack",
        "ibanChequeProof", "signatureProof", "depositSlip", "incomeProof"
    ];
    const files = Object.fromEntries(documentKeys.map((key) => [key, [{
        originalname: `${key}.jpg`,
        mimetype: "image/jpeg",
        buffer: Buffer.from("not an image"),
        size: 12
    }]]));
    const formResponses = validPsxFormResponses();
    const response = createResponse();

    await createAccount({
        user: { _id: "client-1" },
        body: {
            marketId: "psx",
            accountType: "PSX Saahulat",
            fullName: formResponses.fullName,
            email: formResponses.email,
            phone: formResponses.mobileNumber,
            formResponses: JSON.stringify(formResponses)
        },
        files
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(cloudinaryUploadWasAttempted, false);
});

test("admin bank-account image accepts supported images and rejects invalid data URLs", () => {
    const validImage = `data:image/jpeg;base64,${Buffer.from([0xff, 0xd8, 0xff]).toString("base64")}`;
    assert.equal(
        validateAccountsOpenPage({
            psxRegistration: { bankAccountListImage: validImage }
        }, { requireAll: false }),
        null
    );
    assert.match(
        validateAccountsOpenPage({
            psxRegistration: { bankAccountListImage: "data:image/jpeg;base64,bm90LWFuLWltYWdl" }
        }, { requireAll: false }),
        /must contain a valid image/
    );
});

test("PSX income proof stays optional in the saved upload configuration", () => {
    const config = {
        psxRegistration: {
            documentUploads: [{
                id: "incomeProof",
                key: "incomeProof",
                label: "Income / Pocket Money Proof Image",
                required: true,
                visibleFor: ["sahulat"]
            }]
        }
    };

    const normalizedConfig = ensureNomineeRelationField(config);
    assert.equal(normalizedConfig.psxRegistration.documentUploads[0].required, false);
    assert.equal(validateAccountsOpenPage(normalizedConfig, { requireAll: false }), null);
    assert.match(
        validateAccountsOpenPage(config, { requireAll: false }),
        /incomeProof document must remain optional/
    );
});

test("PSX document archive includes address-proof copies of the applicant CNIC back", async () => {
    const account = {
        marketId: "psx",
        fullName: "Client Name",
        documents: [
            {
                key: "applicantNicFront",
                label: "Applicant CNIC (Front Side)",
                originalName: "front.jpg",
                format: "jpg",
                publicId: "front-image",
                resourceType: "image"
            },
            {
                key: "applicantNicBack",
                label: "Applicant CNIC (Back Side)",
                originalName: "back.jpg",
                format: "jpg",
                publicId: "back-image",
                resourceType: "image"
            }
        ]
    };
    const documentContents = new Map([
        ["front-image", Buffer.from("front image")],
        ["back-image", Buffer.from("back image")]
    ]);
    replaceMethod(Account, "findById", () => ({
        select: async () => account
    }));
    replaceMethod(cloudinary.utils, "private_download_url", (publicId) => publicId);
    globalThis.fetch = async (publicId) => new Response(documentContents.get(publicId));

    const chunks = [];
    const response = new Writable({
        write(chunk, _encoding, callback) {
            chunks.push(Buffer.from(chunk));
            callback();
        }
    });
    response.status = function status(code) {
        this.statusCode = code;
        return this;
    };
    response.setHeader = () => {};
    const finished = once(response, "finish");

    await downloadAllAccountDocuments({ params: { accountId: "application-1" } }, response);
    await finished;

    const entries = readZipEntries(Buffer.concat(chunks));
    assert.deepEqual([...entries.keys()].sort(), [
        "Applicant-CNIC-Back-Side.jpg",
        "Applicant-CNIC-Front-Side.jpg",
        "Mailing_Address_Proof.jpg",
        "Permenant_Address_Proof.jpg"
    ]);
    assert.deepEqual(entries.get("Applicant-CNIC-Back-Side.jpg"), documentContents.get("back-image"));
    assert.deepEqual(entries.get("Mailing_Address_Proof.jpg"), documentContents.get("back-image"));
    assert.deepEqual(entries.get("Permenant_Address_Proof.jpg"), documentContents.get("back-image"));
});
