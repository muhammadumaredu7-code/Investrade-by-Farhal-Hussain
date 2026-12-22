import assert from "node:assert/strict";
import { once } from "node:events";
import { afterEach, test } from "node:test";
import { Writable } from "node:stream";
import { inflateRawSync } from "node:zlib";
import cloudinary from "../config/cloudinary.js";
import Account from "../model/Account.js";
import AccountsOpenContent from "../model/systemAnalytics/accountsOpenModal.js";
import User from "../model/User.js";
import {
    createAccount,
    createForexAccount,
    downloadAllAccountDocuments,
    downloadMyReferralAccountDocuments,
    listMyReferralAccounts,
    updateMyReferralAccountReview
} from "./accountController.js";
import { teamMemberAuth } from "../middleware/Auth.js";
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
    replaceMethod(User, "findById", () => ({
        select() {
            return Promise.resolve(referralUser);
        }
    }));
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
    replaceMethod(User, "findById", () => ({
        select() {
            return Promise.resolve({
                _id: "team-member-1",
                role: "team_member",
                referralRemarks: "Saved referral"
            });
        }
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

test("Forex referral requests use the saved Team Member Exness partner details", async () => {
    const referralUser = {
        _id: "team-member-1",
        role: "team_member",
        referralRemarks: "Saved referral",
        exnessPartnerLink: "https://one.exnessonelink.com/a/team-member",
        exnessPartnerCode: "TEAM-123"
    };
    let createdAccount;
    replaceMethod(User, "findById", () => ({
        select() {
            return Promise.resolve(referralUser);
        }
    }));
    replaceMethod(Account, "create", async (payload) => {
        createdAccount = payload;
        return {
            id: "forex-application-1",
            createdAt: new Date("2026-01-01T00:00:00Z"),
            ...payload
        };
    });

    const response = createResponse();
    await createForexAccount({
        user: { _id: "client-1" },
        body: {
            fullName: "Client Name",
            email: "client@example.com",
            phone: "+923001234567",
            referrerId: referralUser._id,
            referralRemarks: referralUser.referralRemarks,
            formResponses: JSON.stringify({ sourceField: "client input" })
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(createdAccount.referralUserId, referralUser._id);
    assert.equal(createdAccount.referralRemarks, referralUser.referralRemarks);
    assert.equal(createdAccount.formResponses.exnessPartnerLink, referralUser.exnessPartnerLink);
    assert.equal(createdAccount.formResponses.exnessPartnerCode, referralUser.exnessPartnerCode);
    assert.equal(response.body.registrationUrl, referralUser.exnessPartnerLink);
});

test("team member referral account list is filtered by the logged-in team member ID", async () => {
    let capturedFilter;
    const account = {
        documents: [],
        toJSON() {
            return {
                id: "application-1",
                fullName: "Referral Client",
                referralUserId: "team-member-1",
                documents: []
            };
        }
    };
    replaceMethod(Account, "find", (filter) => {
        capturedFilter = filter;
        return {
            select() {
                return this;
            },
            sort() {
                return Promise.resolve([account]);
            }
        };
    });

    const response = createResponse();
    await listMyReferralAccounts({ user: { _id: "team-member-1" } }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(capturedFilter, { referralUserId: "team-member-1" });
    assert.equal(response.body.count, 1);
    assert.equal(response.body.accounts[0].id, "application-1");
});

test("team member authorization rejects non-team-member roles", () => {
    let nextCalled = false;
    const response = createResponse();
    teamMemberAuth({ user: { role: "client" } }, response, () => {
        nextCalled = true;
    });

    assert.equal(response.statusCode, 403);
    assert.equal(nextCalled, false);
});

test("team member document download filters by referral attribution", async () => {
    let capturedFilter;
    replaceMethod(Account, "findOne", (filter) => {
        capturedFilter = filter;
        return {
            select() {
                return Promise.resolve({
                    marketId: "psx",
                    fullName: "Referral Client",
                    documents: []
                });
            }
        };
    });

    const response = createResponse();
    await downloadMyReferralAccountDocuments({
        params: { accountId: "application-1" },
        user: { _id: "team-member-1" }
    }, response);

    assert.deepEqual(capturedFilter, {
        _id: "application-1",
        referralUserId: "team-member-1"
    });
    assert.equal(response.statusCode, 404);
    assert.equal(response.body.message, "This account request has no uploaded documents");
});

test("team member can update status and client message only for their own referral request", async () => {
    let capturedFilter;
    let wasSaved = false;
    const account = {
        status: "PENDING",
        clientMessage: "",
        verificationVideoUrl: "",
        documents: [],
        toJSON() {
            return {
                id: "application-1",
                status: this.status,
                clientMessage: this.clientMessage,
                verificationVideoUrl: this.verificationVideoUrl,
                documents: []
            };
        },
        async save() {
            wasSaved = true;
        }
    };
    replaceMethod(Account, "findOne", (filter) => {
        capturedFilter = filter;
        return {
            select() {
                return Promise.resolve(account);
            }
        };
    });

    const response = createResponse();
    await updateMyReferralAccountReview({
        params: { accountId: "application-1" },
        user: { _id: "team-member-1" },
        body: {
            status: "REVIEWING",
            clientMessage: "Your application is being reviewed."
        }
    }, response);

    assert.deepEqual(capturedFilter, {
        _id: "application-1",
        referralUserId: "team-member-1"
    });
    assert.equal(wasSaved, true);
    assert.equal(account.status, "REVIEWING");
    assert.equal(account.clientMessage, "Your application is being reviewed.");
    assert.equal(response.statusCode, 200);
});

test("team member review update requires a valid video for CDC/NCCPL verification", async () => {
    replaceMethod(AccountsOpenContent, "findById", () => ({
        select() {
            return Promise.resolve({ accountOpeningPage: { verificationVideoUrls: { cdc: "" } } });
        }
    }));
    replaceMethod(Account, "findOne", () => ({
        select() {
            return Promise.resolve({
                status: "PENDING",
                clientMessage: "",
                verificationVideoUrl: "",
                documents: [],
                toJSON: () => ({ id: "application-1", documents: [] }),
                async save() {}
            });
        }
    }));

    const response = createResponse();
    await updateMyReferralAccountReview({
        params: { accountId: "application-1" },
        user: { _id: "team-member-1" },
        body: { status: "VERIFICATION_CDC", clientMessage: "" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.match(response.body.message, /verification video URL is required/);
});

test("team member review automatically uses the saved CDC video URL", async () => {
    replaceMethod(AccountsOpenContent, "findById", () => ({
        select() {
            return Promise.resolve({
                accountOpeningPage: {
                    verificationVideoUrls: { cdc: "https://youtu.be/cdc-check" }
                }
            });
        }
    }));
    let savedAccount;
    const account = {
        status: "PENDING",
        clientMessage: "",
        verificationVideoUrl: "",
        documents: [],
        toJSON() {
            return {
                id: "application-1",
                status: this.status,
                clientMessage: this.clientMessage,
                verificationVideoUrl: this.verificationVideoUrl,
                documents: []
            };
        },
        async save() {
            savedAccount = this;
        }
    };
    replaceMethod(Account, "findOne", () => ({
        select() {
            return Promise.resolve(account);
        }
    }));

    const response = createResponse();
    await updateMyReferralAccountReview({
        params: { accountId: "application-1" },
        user: { _id: "team-member-1" },
        body: { status: "VERIFICATION_CDC", clientMessage: "" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(savedAccount.verificationVideoUrl, "https://youtu.be/cdc-check");
});

test("team member review endpoint rejects changes outside review fields", async () => {
    let databaseQueried = false;
    replaceMethod(Account, "findOne", () => {
        databaseQueried = true;
        return {};
    });

    const response = createResponse();
    await updateMyReferralAccountReview({
        params: { accountId: "application-1" },
        user: { _id: "team-member-1" },
        body: { status: "APPROVED", referralUserId: "another-member" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(databaseQueried, false);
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
    formResponses.nomineephone = formResponses.nomineePhone;
    delete formResponses.nomineePhone;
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

test("verification video settings accept supported links and reject unsafe hosts", () => {
    assert.equal(
        validateAccountsOpenPage({
            verificationVideoUrls: {
                cdc: "https://youtu.be/cdc-check",
                nccpl: "https://drive.google.com/file/d/nccpl-check",
                mt5: "https://youtu.be/mt5-setup"
            }
        }, { requireAll: false }),
        null
    );
    assert.match(
        validateAccountsOpenPage({
            verificationVideoUrls: { cdc: "https://example.com/video" }
        }, { requireAll: false }),
        /valid HTTPS YouTube or Google Drive URL/
    );
    assert.match(
        validateAccountsOpenPage({
            verificationVideoUrls: { other: "https://youtu.be/video" }
        }, { requireAll: false }),
        /Unsupported verificationVideoUrls field/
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

test("PSX nominee phone configuration is normalized to the canonical validation key", () => {
    const config = {
        psxRegistration: {
            formFields: [
                {
                    id: "nomineeRelation",
                    key: "nomineeRelation",
                    section: "nominee",
                    label: "Relationship with Nominee",
                    type: "select",
                    required: true,
                    visibleFor: ["sahulat", "normal"],
                    options: ["Father"]
                },
                {
                    id: "nomineePhone",
                    key: "nomineephone",
                    section: "nominee",
                    label: "Nominee Phone Number",
                    type: "tel",
                    required: true,
                    visibleFor: ["sahulat", "normal"]
                }
            ]
        }
    };

    const normalizedConfig = ensureNomineeRelationField(config);
    assert.equal(normalizedConfig.psxRegistration.formFields[1].key, "nomineePhone");
    assert.equal(normalizedConfig.psxRegistration.formFields[1].id, "nomineePhone");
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
