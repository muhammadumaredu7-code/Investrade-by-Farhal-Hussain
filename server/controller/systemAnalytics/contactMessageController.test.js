import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import ContactMessage from "../../model/systemAnalytics/contactMessageModal.js";
import {
    createContactMessage,
    listContactMessages,
    updateContactMessageStatus
} from "./contactMessageController.js";

const originalMethods = new Map();

const replaceMethod = (method, implementation) => {
    if (!originalMethods.has(method)) {
        originalMethods.set(method, Object.getOwnPropertyDescriptor(ContactMessage, method));
    }
    ContactMessage[method] = implementation;
};

const restoreMethods = () => {
    for (const [method, descriptor] of originalMethods) {
        if (descriptor) Object.defineProperty(ContactMessage, method, descriptor);
        else delete ContactMessage[method];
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
        status: "new"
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
        fields: "name email whatsappNumber profileImage country subject message status createdAt updatedAt",
        sort: { createdAt: -1, _id: -1 },
        skip: 10,
        limit: 10
    });
    assert.equal(response.body.pagination.pages, 3);
    assert.deepEqual(response.body.messages, [message]);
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
