import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import cloudinary from "../../config/cloudinary.js";
import ContactMessage from "../../model/systemAnalytics/contactMessageModal.js";
import User from "../../model/User.js";
import {
    addContactMessageReply,
    addContactVoiceReply,
    createContactMessage,
    listMyContactMessages,
    listContactMessages,
    updateContactMessageStatus
} from "./contactMessageController.js";

const originalMethods = new Map();
const originalUserMethods = new Map();
const originalCloudinaryMethods = new Map();

const replaceMethod = (method, implementation) => {
    if (!originalMethods.has(method)) {
        originalMethods.set(method, Object.getOwnPropertyDescriptor(ContactMessage, method));
    }
    ContactMessage[method] = implementation;
};

const replaceUserMethod = (method, implementation) => {
    if (!originalUserMethods.has(method)) {
        originalUserMethods.set(method, Object.getOwnPropertyDescriptor(User, method));
    }
    User[method] = implementation;
};

const replaceCloudinaryMethod = (method, implementation) => {
    if (!originalCloudinaryMethods.has(method)) {
        originalCloudinaryMethods.set(method, Object.getOwnPropertyDescriptor(cloudinary.uploader, method));
    }
    cloudinary.uploader[method] = implementation;
};

const restoreMethods = () => {
    for (const [method, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(ContactMessage, method, descriptor);
        else delete ContactMessage[method];
    }
    originalMethods.clear();
    for (const [method, descriptor] of originalUserMethods) {
        if (descriptor) Object.defineProperty(User, method, descriptor);
        else delete User[method];
    }
    originalUserMethods.clear();
    for (const [method, descriptor] of originalCloudinaryMethods) {
        if (descriptor) Object.defineProperty(cloudinary.uploader, method, descriptor);
        else delete cloudinary.uploader[method];
    }
    originalCloudinaryMethods.clear();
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

test("support ticket schema accepts WhatsApp-only guests and string user IDs", async () => {
    const ticket = new ContactMessage({
        name: "Guest User",
        email: "",
        whatsappNumber: "+923001234567",
        subject: "Help",
        message: "Question",
        userId: "member-1"
    });

    await ticket.validate();
});

test("support ticket schema accepts a voice-only conversation reply", async () => {
    const ticket = new ContactMessage({
        name: "Client",
        whatsappNumber: "+923001234567",
        subject: "Help",
        message: "Question",
        replies: [{
            senderRole: "client",
            senderId: "member-1",
            senderName: "Client",
            message: "",
            audioUrl: "https://res.cloudinary.com/demo/video/upload/voice.webm",
            audioDurationSeconds: 12,
            audioMimeType: "audio/webm"
        }]
    });

    await ticket.validate();
});

test("support reply schema rejects empty replies without an audio attachment", async () => {
    const ticket = new ContactMessage({
        name: "Client",
        whatsappNumber: "+923001234567",
        subject: "Help",
        message: "Question",
        replies: [{
            senderRole: "client",
            senderId: "member-1",
            senderName: "Client",
            message: ""
        }]
    });

    await assert.rejects(ticket.validate(), /A reply must include text or a voice message/);
});

test("contact message submission rejects unsupported fields before writing", async () => {
    let createCalled = false;
    replaceMethod("create", async () => {
        createCalled = true;
    });

    const response = createResponse();
    await createContactMessage({
        body: {
            name: "Client",
            whatsappNumber: "+923001234567",
            email: "client@example.com",
            subject: "Help",
            message: "Question"
        }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(createCalled, false);
});

test("signed-in contact submissions use the authenticated user's profile details", async () => {
    let savedMessage;
    replaceMethod("create", async (message) => {
        savedMessage = message;
        return { id: "ticket-1", status: "new" };
    });

    const response = createResponse();
    await createContactMessage({
        user: {
            _id: "member-1",
            role: "client",
            name: "Account Name",
            email: "CLIENT@EXAMPLE.COM",
            image: "https://images.example.com/profile.jpg",
            contact: "+923001234567",
            country: "Pakistan"
        },
        body: {
            name: "Spoofed Name",
            whatsappNumber: "+14155550123",
            subject: "  Support ",
            message: "  Please help.  "
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.deepEqual(savedMessage, {
        name: "Account Name",
        email: "client@example.com",
        whatsappNumber: "+923001234567",
        profileImage: "https://images.example.com/profile.jpg",
        country: "Pakistan",
        subject: "Support",
        message: "Please help.",
        userId: "member-1"
    });
    assert.deepEqual(response.body.ticket, { id: "ticket-1", status: "new" });
});

test("guest contact submissions accept WhatsApp only and normalize formatting", async () => {
    let savedMessage;
    replaceMethod("create", async (message) => {
        savedMessage = message;
        return { id: "ticket-guest", status: "new" };
    });

    const response = createResponse();
    await createContactMessage({
        body: {
            name: "  Guest User ",
            whatsappNumber: "+92 (300) 123-4567",
            subject: "Help",
            message: "Question"
        }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.deepEqual(savedMessage, {
        name: "Guest User",
        email: "",
        whatsappNumber: "+923001234567",
        profileImage: "",
        country: "",
        subject: "Help",
        message: "Question"
    });
});

test("contact inbox rejects unsupported filters before querying", async () => {
    let findCalled = false;
    replaceMethod("find", () => {
        findCalled = true;
    });

    const response = createResponse();
    await listContactMessages({ query: { status: "archived" } }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(findCalled, false);
});

test("contact inbox returns paginated messages without account identifiers", async () => {
    const message = {
        _id: "507f1f77bcf86cd799439011",
        name: "Client",
        email: "client@example.com",
        subject: "Question",
        message: "Please help.",
        status: "new",
        replies: []
    };
    const calls = {};
    replaceMethod("find", (filter) => {
        calls.filter = filter;
        const query = {
            select(fields) {
                calls.fields = fields;
                return this;
            },
            sort(value) {
                calls.sort = value;
                return this;
            },
            skip(value) {
                calls.skip = value;
                return this;
            },
            limit(value) {
                calls.limit = value;
                return this;
            },
            lean: async () => [message]
        };
        return query;
    });
    replaceMethod("countDocuments", async () => 21);

    const response = createResponse();
    await listContactMessages({ query: { page: "2", limit: "10", status: "new" } }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(calls, {
        filter: { status: "new" },
        fields: "userId name email whatsappNumber profileImage country subject message status replies createdAt updatedAt",
        sort: { createdAt: -1, _id: -1 },
        skip: 10,
        limit: 10
    });
    assert.equal(response.body.pagination.pages, 3);
    assert.deepEqual(response.body.messages, [message]);
});

test("admin inbox uses the latest linked profile for existing support tickets", async () => {
    const message = {
        _id: "507f1f77bcf86cd799439011",
        userId: "member-legacy",
        name: "Old Client Name",
        email: "old@example.com",
        whatsappNumber: "+14155550123",
        profileImage: "https://images.example.com/old-client.jpg",
        country: "Old Country",
        subject: "Support",
        message: "Please help.",
        status: "new",
        replies: []
    };
    replaceMethod("find", () => ({
        select() { return this; },
        sort() { return this; },
        skip() { return this; },
        limit() { return this; },
        lean: async () => [message]
    }));
    replaceMethod("countDocuments", async () => 1);
    replaceUserMethod("find", (filter) => {
        assert.deepEqual(filter, { _id: { $in: ["member-legacy"] } });
        return {
            select(fields) {
                assert.equal(fields, "_id name email image contact country");
                return this;
            },
            lean: async () => [{
                _id: "member-legacy",
                name: "Updated Client Name",
                email: "updated@example.com",
                image: "https://images.example.com/updated-client.jpg",
                contact: "+923009876543",
                country: "Canada"
            }]
        };
    });

    const response = createResponse();
    await listContactMessages({ query: {} }, response);

    assert.deepEqual(response.body.messages[0], {
        _id: "507f1f77bcf86cd799439011",
        name: "Updated Client Name",
        email: "updated@example.com",
        whatsappNumber: "+923009876543",
        profileImage: "https://images.example.com/updated-client.jpg",
        country: "Canada",
        subject: "Support",
        message: "Please help.",
        status: "new",
        replies: []
    });
});

test("client inbox only queries and returns tickets belonging to the signed-in user", async () => {
    const ticket = {
        _id: "507f1f77bcf86cd799439011",
        userId: "member-1",
        name: "Client",
        email: "client@example.com",
        profileImage: "https://images.example.com/client.jpg",
        whatsappNumber: "+923001234567",
        country: "Pakistan",
        subject: "Help",
        message: "Question",
        status: "in_progress",
        replies: [{ senderId: "admin-id", senderRole: "admin", message: "We can help." }]
    };
    replaceMethod("find", (filter) => {
        assert.deepEqual(filter, { userId: "member-1" });
        return {
            select(fields) {
                assert.equal(fields, "name email subject message status replies createdAt updatedAt");
                return this;
            },
            sort() { return this; },
            limit() { return this; },
            lean: async () => [ticket]
        };
    });

    const response = createResponse();
    await listMyContactMessages({ user: { _id: "member-1" } }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.messages[0].subject, "Help");
    assert.equal("userId" in response.body.messages[0], false);
    assert.equal("profileImage" in response.body.messages[0], false);
    assert.equal("whatsappNumber" in response.body.messages[0], false);
    assert.equal("senderId" in response.body.messages[0].replies[0], false);
});

test("support reply endpoint prevents clients from replying to another user's ticket", async () => {
    let saveCalled = false;
    replaceMethod("findById", async () => ({
        userId: "member-owner",
        replies: [],
        save: async () => { saveCalled = true; }
    }));

    const response = createResponse();
    await addContactMessageReply({
        params: { messageId: "507f1f77bcf86cd799439011" },
        user: { _id: "member-other", role: "client" },
        body: { message: "Unauthorized reply" }
    }, response);

    assert.equal(response.statusCode, 404);
    assert.equal(saveCalled, false);
});

test("support reply endpoint stores the authenticated sender and returns the conversation", async () => {
    const ticket = {
        _id: "507f1f77bcf86cd799439011",
        userId: "member-owner",
        name: "Client",
        email: "client@example.com",
        whatsappNumber: "+923001234567",
        profileImage: "https://images.example.com/client.jpg",
        country: "Pakistan",
        subject: "Help",
        message: "Question",
        status: "new",
        replies: [],
        save: async () => {},
        toObject() {
            return { ...this };
        }
    };
    replaceMethod("findById", async () => ticket);

    const response = createResponse();
    await addContactMessageReply({
        params: { messageId: "507f1f77bcf86cd799439011" },
        user: {
            _id: "member-owner",
            role: "client",
            name: "Client",
            image: "https://images.example.com/client.jpg"
        },
        body: { message: "  Following up.  " }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(ticket.status, "in_progress");
    assert.equal(ticket.replies.length, 1);
    assert.equal(ticket.replies[0].senderRole, "client");
    assert.equal(ticket.replies[0].senderId, "member-owner");
    assert.equal(ticket.replies[0].message, "Following up.");
    assert.equal(response.body.supportMessage.replies[0].message, "Following up.");
    assert.equal("userId" in response.body.supportMessage, false);
});

test("admin support replies are saved and returned with the linked client profile", async () => {
    const ticket = {
        _id: "507f1f77bcf86cd799439011",
        userId: "member-owner",
        name: "",
        email: "",
        whatsappNumber: "",
        profileImage: "",
        country: "",
        subject: "Help",
        message: "Question",
        status: "new",
        replies: [],
        save: async () => {},
        toObject() {
            return {
                _id: this._id,
                userId: this.userId,
                name: this.name,
                email: this.email,
                whatsappNumber: this.whatsappNumber,
                profileImage: this.profileImage,
                country: this.country,
                subject: this.subject,
                message: this.message,
                status: this.status,
                replies: this.replies
            };
        }
    };
    replaceMethod("findById", async () => ticket);
    replaceUserMethod("find", () => ({
        select() { return this; },
        lean: async () => [{
            _id: "member-owner",
            name: "Client Name",
            email: "client@example.com",
            image: "https://images.example.com/client.jpg",
            contact: "+923001234567",
            country: "Pakistan"
        }]
    }));

    const response = createResponse();
    await addContactMessageReply({
        params: { messageId: "507f1f77bcf86cd799439011" },
        user: { _id: "admin-1", role: "admin", name: "Support Admin" },
        body: { message: "We are looking into this." }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.equal(ticket.status, "in_progress");
    assert.equal(ticket.replies[0].senderRole, "admin");
    assert.equal(ticket.replies[0].senderId, "admin-1");
    assert.equal(response.body.supportMessage.name, "Client Name");
    assert.equal(response.body.supportMessage.whatsappNumber, "+923001234567");
    assert.equal(response.body.supportMessage.country, "Pakistan");
    assert.equal("userId" in response.body.supportMessage, false);
    assert.equal("senderId" in response.body.supportMessage.replies[0], false);
});

test("client voice replies upload audio and persist a playable conversation item", async () => {
    const ticket = {
        _id: "507f1f77bcf86cd799439011",
        userId: "member-owner",
        name: "Client",
        email: "client@example.com",
        subject: "Help",
        message: "Question",
        status: "new",
        replies: [],
        save: async () => {},
        toObject() {
            return {
                _id: this._id,
                userId: this.userId,
                name: this.name,
                email: this.email,
                subject: this.subject,
                message: this.message,
                status: this.status,
                replies: this.replies
            };
        }
    };
    let uploadOptions;
    replaceMethod("findById", async () => ticket);
    replaceCloudinaryMethod("upload_stream", (options, callback) => {
        uploadOptions = options;
        return {
            end(buffer) {
                assert.equal(buffer.toString(), "voice-audio");
                callback(null, {
                    public_id: "investrade/support-voice/voice-1",
                    secure_url: "https://res.cloudinary.com/demo/video/upload/voice-1.webm",
                    duration: 12.2
                });
            }
        };
    });

    const response = createResponse();
    await addContactVoiceReply({
        params: { messageId: "507f1f77bcf86cd799439011" },
        user: { _id: "member-owner", role: "client", name: "Client" },
        body: { durationSeconds: "12" },
        file: { buffer: Buffer.from("voice-audio"), mimetype: "audio/webm" }
    }, response);

    assert.equal(response.statusCode, 201);
    assert.deepEqual(uploadOptions, {
        folder: "investrade/support-voice",
        resource_type: "video"
    });
    assert.equal(ticket.status, "in_progress");
    assert.equal(ticket.replies[0].audioUrl, "https://res.cloudinary.com/demo/video/upload/voice-1.webm");
    assert.equal(ticket.replies[0].audioDurationSeconds, 12);
    assert.equal(ticket.replies[0].audioMimeType, "audio/webm");
    assert.equal(response.body.supportMessage.replies[0].audioUrl, ticket.replies[0].audioUrl);
});

test("voice reply authorization is checked before uploading audio", async () => {
    let uploadCalled = false;
    replaceMethod("findById", async () => ({
        userId: "member-owner",
        replies: []
    }));
    replaceCloudinaryMethod("upload_stream", () => {
        uploadCalled = true;
        throw new Error("Voice must not be uploaded for an unowned ticket.");
    });

    const response = createResponse();
    await addContactVoiceReply({
        params: { messageId: "507f1f77bcf86cd799439011" },
        user: { _id: "member-other", role: "client" },
        body: { durationSeconds: "5" },
        file: { buffer: Buffer.from("voice-audio"), mimetype: "audio/webm" }
    }, response);

    assert.equal(response.statusCode, 404);
    assert.equal(uploadCalled, false);
});

test("voice replies reject recordings over two minutes before upload", async () => {
    let uploadCalled = false;
    replaceCloudinaryMethod("upload_stream", () => {
        uploadCalled = true;
        throw new Error("Overlong recordings must not be uploaded.");
    });

    const response = createResponse();
    await addContactVoiceReply({
        params: { messageId: "507f1f77bcf86cd799439011" },
        user: { _id: "member-owner", role: "client" },
        body: { durationSeconds: "121" },
        file: { buffer: Buffer.from("voice-audio"), mimetype: "audio/webm" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(uploadCalled, false);
});

test("contact status updates reject invalid IDs and statuses before writing", async () => {
    let updateCalled = false;
    replaceMethod("findByIdAndUpdate", () => {
        updateCalled = true;
    });

    const response = createResponse();
    await updateContactMessageStatus({
        params: { messageId: "not-an-object-id" },
        body: { status: "closed" }
    }, response);

    assert.equal(response.statusCode, 400);
    assert.equal(updateCalled, false);
});

test("contact status updates save supported statuses", async () => {
    const id = "507f1f77bcf86cd799439011";
    replaceMethod("findByIdAndUpdate", (messageId, update, options) => {
        assert.equal(messageId, id);
        assert.deepEqual(update, { $set: { status: "resolved" } });
        assert.deepEqual(options, { new: true, runValidators: true });
        return { lean: async () => ({ _id: id, status: "resolved" }) };
    });

    const response = createResponse();
    await updateContactMessageStatus({
        params: { messageId: id },
        body: { status: "resolved" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.supportMessage.status, "resolved");
});
