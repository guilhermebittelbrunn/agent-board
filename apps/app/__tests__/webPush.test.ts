import { afterEach, describe, expect, it, vi } from "vitest";
import {
    PushSubscribeError,
    pushDeviceIdOf,
    subscribeThisDevice,
    unsubscribeThisDevice,
    webPushSupport,
} from "@/shared/lib/webPush";

const ENDPOINT = "https://fcm.googleapis.com/fcm/send/abc";
/** SHA-256 of ENDPOINT in base64url: the same value the API test pins for its id. */
const ENDPOINT_ID = "TpvauLvnGJwArrsJIvxJ_kDgBZTEAPPhtdz5ejXHn4U";
const PUBLIC_KEY =
    "BBOCyAT3I4DPrxvrBJGIXrjEJX07u5PQtXxN4zG3_pE0X5m-2ls_RiGxfXguhrZ8vWunE-4NPl35Z7uHGgPk9b0";

function givenBrowser({
    push = true,
    worker = true,
    permission = "default",
    standalone,
}: {
    push?: boolean;
    worker?: boolean;
    permission?: NotificationPermission;
    standalone?: boolean;
}) {
    vi.stubGlobal("Notification", {
        permission,
        requestPermission: vi.fn(() => Promise.resolve("granted")),
    });
    if (push) {
        vi.stubGlobal("PushManager", class {});
    } else {
        Reflect.deleteProperty(window, "PushManager");
    }
    if (worker) {
        Object.defineProperty(navigator, "serviceWorker", {
            configurable: true,
            value: {},
        });
    } else {
        Reflect.deleteProperty(navigator, "serviceWorker");
    }
    Object.defineProperty(navigator, "standalone", {
        configurable: true,
        value: standalone,
    });
}

afterEach(() => {
    vi.unstubAllGlobals();
    Reflect.deleteProperty(navigator, "serviceWorker");
    Reflect.deleteProperty(navigator, "standalone");
    Reflect.deleteProperty(window, "PushManager");
});

describe("webPushSupport", () => {
    it("is supported with the worker, the Push API and a permission not yet denied", () => {
        givenBrowser({});

        expect(webPushSupport()).toBe("supported");
    });

    it("is unsupported without a service worker or without the Push API", () => {
        givenBrowser({ worker: false });
        expect(webPushSupport()).toBe("unsupported");

        givenBrowser({ push: false });
        expect(webPushSupport()).toBe("unsupported");
    });

    it("asks iOS Safari outside the Home Screen to install the panel first", () => {
        givenBrowser({ push: false, worker: true, standalone: false });

        expect(webPushSupport()).toBe("needs-home-screen");
    });

    it("lets the Home Screen app on iOS subscribe", () => {
        givenBrowser({ standalone: true });

        expect(webPushSupport()).toBe("supported");
    });

    it("reports a denied permission", () => {
        givenBrowser({ permission: "denied" });

        expect(webPushSupport()).toBe("denied");
    });
});

describe("pushDeviceIdOf", () => {
    it("matches the id the API gives the same endpoint", async () => {
        await expect(pushDeviceIdOf(ENDPOINT)).resolves.toBe(ENDPOINT_ID);
    });
});

describe("subscribeThisDevice", () => {
    function givenRegistration(existing: unknown = null) {
        const subscribe = vi.fn(() =>
            Promise.resolve({
                toJSON: () => ({
                    endpoint: ENDPOINT,
                    keys: { p256dh: "p", auth: "a" },
                }),
            })
        );
        const register = vi.fn(() => Promise.resolve());
        givenBrowser({});
        Object.defineProperty(navigator, "serviceWorker", {
            configurable: true,
            value: {
                register,
                ready: Promise.resolve({
                    pushManager: {
                        getSubscription: () => Promise.resolve(existing),
                        subscribe,
                    },
                }),
            },
        });
        return { subscribe, register };
    }

    it("asks the permission, registers the worker and gives the JSON the API takes", async () => {
        const { subscribe, register } = givenRegistration();

        const request = await subscribeThisDevice(PUBLIC_KEY);

        expect(register).toHaveBeenCalledWith("/sw.js", { scope: "/" });
        expect(subscribe).toHaveBeenCalledWith({
            userVisibleOnly: true,
            applicationServerKey: expect.any(Uint8Array),
        });
        expect(request).toEqual({
            endpoint: ENDPOINT,
            keys: { p256dh: "p", auth: "a" },
        });
    });

    it("drops a local subscription made with another key before subscribing", async () => {
        const unsubscribe = vi.fn(() => Promise.resolve(true));
        givenRegistration({
            options: { applicationServerKey: new Uint8Array([1, 2]).buffer },
            unsubscribe,
        });

        await subscribeThisDevice(PUBLIC_KEY);

        expect(unsubscribe).toHaveBeenCalled();
    });

    it("fails as PushSubscribeError when the permission is refused", async () => {
        givenRegistration();
        vi.stubGlobal("Notification", {
            permission: "default",
            requestPermission: () => Promise.resolve("denied"),
        });

        await expect(subscribeThisDevice(PUBLIC_KEY)).rejects.toBeInstanceOf(
            PushSubscribeError
        );
    });
});

describe("unsubscribeThisDevice", () => {
    it("does nothing without a worker", async () => {
        givenBrowser({ worker: false });

        await expect(unsubscribeThisDevice()).resolves.toBeUndefined();
    });

    it("cancels the local subscription", async () => {
        const unsubscribe = vi.fn(() => Promise.resolve(true));
        givenBrowser({});
        Object.defineProperty(navigator, "serviceWorker", {
            configurable: true,
            value: {
                getRegistration: () =>
                    Promise.resolve({
                        pushManager: {
                            getSubscription: () =>
                                Promise.resolve({ unsubscribe }),
                        },
                    }),
            },
        });

        await unsubscribeThisDevice();

        expect(unsubscribe).toHaveBeenCalled();
    });
});
