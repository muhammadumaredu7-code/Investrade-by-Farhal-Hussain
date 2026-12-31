import assert from "node:assert/strict";
import { afterEach, test } from "node:test";
import Notification from "../model/Notification.js";
import { VipAdminNotification } from "../model/Product.js";
import {
    listNotifications,
    markAllNotificationsRead,
    markNotificationRead
} from "./notificationController.js";

const originalMethods = new Map();

const replaceMethod = (model, method, implementation) => {
    const key = `${model.modelName}.${method}`;
    if (!originalMethods.has(key)) {
        originalMethods.set(key, { model, method, descriptor: Object.getOwnPropertyDescriptor(model, method) });
    }
    model[method] = implementation;
};

const restoreMethods = () => {
    for (const { model, method, descriptor } of originalMethods.values()) {
        if (descriptor) Object.defineProperty(model, method, descriptor);
        else delete model[method];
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

test("notification read is scoped to the signed-in client's email and role", async () => {
    let query;
    const savedNotification = {
        id: "notification-1",
        readAt: new Date(),
        toJSON() {
            return { id: this.id, readAt: this.readAt };
        }
    };
    replaceMethod(Notification, "findOneAndUpdate", async (filter) => {
        query = filter;
        return savedNotification;
    });

    const response = createResponse();
    await markNotificationRead({
        params: { notificationId: "notification-1" },
        user: { role: "client", email: "  User@Example.com " }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(query, {
        _id: "notification-1",
        recipientRole: "client",
        recipientEmail: "user@example.com"
    });
});

test("admin inbox keeps legacy VIP alerts available and scoped to the admin role", async () => {
    replaceMethod(Notification, "findOneAndUpdate", async () => null);
    replaceMethod(VipAdminNotification, "findByIdAndUpdate", async () => ({
        id: "legacy-vip-1",
        title: "New VIP subscription",
        message: "Client started a plan.",
        readAt: new Date(),
        toJSON() {
            return {
                id: this.id,
                title: this.title,
                message: this.message,
                readAt: this.readAt
            };
        }
    }));

    const response = createResponse();
    await markNotificationRead({
        params: { notificationId: "legacy-vip-1" },
        user: { role: "admin", email: "admin@example.com" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.equal(response.body.notification.href, "/admin/vip-approvals?tab=subscriptions");
});

test("mark all read updates only the current client's notifications", async () => {
    let query;
    replaceMethod(Notification, "updateMany", async (filter) => {
        query = filter;
        return { modifiedCount: 2 };
    });

    const response = createResponse();
    await markAllNotificationsRead({
        user: { role: "client", email: "member@example.com" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(query, {
        recipientRole: "client",
        recipientEmail: "member@example.com",
        readAt: null
    });
});

test("notification listing combines generic and legacy VIP items for admins", async () => {
    const notification = {
        id: "new-item",
        createdAt: new Date("2026-01-02T00:00:00.000Z"),
        toJSON() {
            return { id: this.id, createdAt: this.createdAt };
        }
    };
    const legacy = {
        id: "old-vip",
        createdAt: new Date("2026-01-01T00:00:00.000Z"),
        toJSON() {
            return { id: this.id, createdAt: this.createdAt };
        }
    };
    replaceMethod(Notification, "find", () => ({
        sort() { return this; },
        limit: async () => [notification]
    }));
    replaceMethod(Notification, "countDocuments", async () => 1);
    replaceMethod(VipAdminNotification, "find", () => ({
        sort() { return this; },
        limit: async () => [legacy]
    }));
    replaceMethod(VipAdminNotification, "countDocuments", async () => 2);

    const response = createResponse();
    await listNotifications({
        user: { role: "admin", email: "admin@example.com" }
    }, response);

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.notifications.map((item) => item.id), ["new-item", "old-vip"]);
    assert.equal(response.body.notifications[1].href, "/admin/vip-approvals?tab=subscriptions");
    assert.equal(response.body.unreadCount, 3);
});
