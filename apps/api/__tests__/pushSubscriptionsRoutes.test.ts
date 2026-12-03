import { createECDH, randomBytes } from "node:crypto";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { NextRequest } from "next/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    resolveApiActorMock,
    findByReferenceIdMock,
    listByUserMock,
    upsertMock,
    deleteOwnedMock,
    envMock,
} = vi.hoisted(() => ({
    resolveApiActorMock: vi.fn(),
    findByReferenceIdMock: vi.fn(),
    listByUserMock: vi.fn(),
    upsertMock: vi.fn(),
    deleteOwnedMock: vi.fn(),
    envMock: {} as Record<string, string | undefined>,
}));

vi.mock("@/env", () => ({ env: envMock }));
vi.mock("@/(shared)/lib/resolve-api-actor", () => ({
    resolveApiActor: (...args: unknown[]) => resolveApiActorMock(...args),
}));
vi.mock("@/(shared)/repositories/user.repository", () => ({
    userRepository: {
        findByReferenceId: (...args: unknown[]) =>
            findByReferenceIdMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/push-subscription.repository", () => ({
    pushSubscriptionRepository: {
        listByUser: (...args: unknown[]) => listByUserMock(...args),
        upsert: (...args: unknown[]) => upsertMock(...args),
        deleteOwned: (...args: unknown[]) => deleteOwnedMock(...args),
    },
}));

const { GET, POST } = await import("@/app/(routes)/push-subscriptions/route");
const { DELETE } = await import("@/app/(routes)/push-subscriptions/[id]/route");

const NO_CONTENT = 204;
const PRIVATE_KEY = "QhDGPjk6jtX0FKUg8KdGG_I9agSldQFdKcLNRUVm_sU";
const SAFARI_IOS =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1";
const DEVICES_MAX = 10;
const AUTH_BYTES = 16;
const ID_PATTERN = /^[A-Za-z0-9_-]{43}$/;
const PUBLIC_KEY_PATTERN = /^[A-Za-z0-9_-]{87}$/;

const receiver = createECDH("prime256v1");
receiver.generateKeys();
const SUBSCRIPTION = {
    endpoint: "https://fcm.googleapis.com/fcm/send/abc",
    keys: {
        p256dh: receiver.getPublicKey().toString("base64url"),
        auth: randomBytes(AUTH_BYTES).toString("base64url"),
    },
};

const stored = (id: string, createdAt: string, extra = {}) => ({
    id,
    userId: "p-octo",
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    p256dh: "secret-key",
    auth: "secret-auth",
    vapidPublicKey: "vapid",
    browser: "Chrome",
    os: "Android",
    deviceType: "mobile",
    createdAt,
    updatedAt: createdAt,
    ...extra,
});

function request(
    method: string,
    body: unknown = SUBSCRIPTION,
    userAgent: string | null = SAFARI_IOS
): NextRequest {
    const headers = new Headers({ "x-test-actor": "uid-octo" });
    if (userAgent) {
        headers.set("user-agent", userAgent);
    }
    return {
        method,
        url: "http://localhost:3002/push-subscriptions",
        headers,
        json: () => Promise.resolve(body),
        text: () => Promise.resolve(JSON.stringify(body)),
    } as unknown as NextRequest;
}

beforeEach(() => {
    for (const mock of [
        resolveApiActorMock,
        findByReferenceIdMock,
        listByUserMock,
        upsertMock,
        deleteOwnedMock,
    ]) {
        mock.mockReset();
    }
    for (const key of Object.keys(envMock)) {
        delete envMock[key];
    }
    envMock.WEB_PUSH_VAPID_PRIVATE_KEY = PRIVATE_KEY;
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", "");
    resolveApiActorMock.mockImplementation((req: NextRequest) =>
        Promise.resolve({ uid: req.headers.get("x-test-actor") })
    );
    findByReferenceIdMock.mockResolvedValue({
        id: "p-octo",
        reference_id: "uid-octo",
        github: null,
    });
    listByUserMock.mockResolvedValue([]);
    upsertMock.mockImplementation(
        (id: string, input: Record<string, unknown>) =>
            Promise.resolve({
                id,
                ...input,
                createdAt: "2026-12-02T12:00:00.000Z",
                updatedAt: "2026-12-02T12:00:00.000Z",
            })
    );
});

describe("GET /push-subscriptions", () => {
    it("lists the person's devices, newest first, with the public key and no secret", async () => {
        listByUserMock.mockResolvedValue([
            stored("old", "2026-12-01T12:00:00.000Z"),
            stored("new", "2026-12-02T12:00:00.000Z"),
        ]);

        const response = await GET(request("GET"));
        const body = (await response.json()) as {
            data: { publicKey: string; devices: { id: string }[] };
        };
        const raw = JSON.stringify(body);

        expect(listByUserMock).toHaveBeenCalledWith("p-octo");
        expect(body.data.publicKey).toMatch(PUBLIC_KEY_PATTERN);
        expect(body.data.devices.map((device) => device.id)).toEqual([
            "new",
            "old",
        ]);
        for (const secret of [
            "endpoint",
            "p256dh",
            "auth",
            "userId",
            "vapid",
        ]) {
            expect(raw).not.toContain(secret);
        }
    });

    it("answers a null key and reads nothing when the API has no VAPID key", async () => {
        envMock.WEB_PUSH_VAPID_PRIVATE_KEY = undefined;

        const response = await GET(request("GET"));

        expect(await response.json()).toEqual({
            data: { publicKey: null, devices: [] },
        });
        expect(listByUserMock).not.toHaveBeenCalled();
    });
});

describe("POST /push-subscriptions", () => {
    it("stores the subscription under the person, labelled from the user agent", async () => {
        const response = await POST(request("POST"));
        const body = (await response.json()) as {
            data: Record<string, unknown>;
        };

        expect(response.status).toBe(HTTP_STATUS.CREATED);
        const [id, input] = upsertMock.mock.calls[0] as [
            string,
            Record<string, unknown>,
        ];
        expect(id).toMatch(ID_PATTERN);
        expect(input).toMatchObject({
            userId: "p-octo",
            endpoint: SUBSCRIPTION.endpoint,
            p256dh: SUBSCRIPTION.keys.p256dh,
            auth: SUBSCRIPTION.keys.auth,
            browser: "Safari",
            os: "iOS",
            deviceType: "mobile",
        });
        expect(Object.keys(body.data).sort()).toEqual([
            "browser",
            "createdAt",
            "deviceType",
            "id",
            "os",
        ]);
    });

    it("stores no label for an unrecognised user agent", async () => {
        await POST(request("POST", SUBSCRIPTION, null));

        expect(upsertMock.mock.calls[0]?.[1]).toMatchObject({
            browser: null,
            os: null,
            deviceType: null,
        });
    });

    it("answers 503 WEB_PUSH_NOT_CONFIGURED without a VAPID key, and 503 with an invalid one", async () => {
        for (const value of [undefined, "invalida"]) {
            envMock.WEB_PUSH_VAPID_PRIVATE_KEY = value;

            const response = await POST(request("POST"));

            expect(response.status).toBe(HTTP_STATUS.SERVICE_UNAVAILABLE);
            expect(await response.json()).toEqual({
                error: { code: "WEB_PUSH_NOT_CONFIGURED" },
            });
        }
        expect(upsertMock).not.toHaveBeenCalled();
    });

    it("answers 400 for an endpoint outside the push services", async () => {
        const response = await POST(
            request("POST", {
                ...SUBSCRIPTION,
                endpoint: "https://example.com/x",
            })
        );

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await response.json()).toEqual({
            error: { code: "PUSH_ENDPOINT_NOT_ALLOWED" },
        });
        expect(upsertMock).not.toHaveBeenCalled();
    });

    it("answers 400 VALIDATION_FAILED for a body without keys", async () => {
        const response = await POST(
            request("POST", { endpoint: SUBSCRIPTION.endpoint })
        );

        expect(response.status).toBe(HTTP_STATUS.BAD_REQUEST);
        expect(await response.json()).toEqual({
            error: { code: "VALIDATION_FAILED" },
        });
    });

    it("answers 409 when the person already has 10 other devices", async () => {
        listByUserMock.mockResolvedValue(
            Array.from({ length: DEVICES_MAX }, (_, index) =>
                stored(`d${index}`, "2026-12-01T12:00:00.000Z")
            )
        );

        const response = await POST(request("POST"));

        expect(response.status).toBe(HTTP_STATUS.CONFLICT);
        expect(await response.json()).toEqual({
            error: { code: "PUSH_SUBSCRIPTION_LIMIT_REACHED" },
        });
        expect(upsertMock).not.toHaveBeenCalled();
    });

    it("lets one of the 10 devices subscribe again", async () => {
        const { pushSubscriptionIdOf } = await import(
            "@/(shared)/mappers/push-subscription.mapper"
        );
        const ownId = pushSubscriptionIdOf(SUBSCRIPTION.endpoint);
        listByUserMock.mockResolvedValue([
            stored(ownId, "2026-12-01T12:00:00.000Z"),
            ...Array.from({ length: DEVICES_MAX - 1 }, (_, index) =>
                stored(`d${index}`, "2026-12-01T12:00:00.000Z")
            ),
        ]);

        const response = await POST(request("POST"));

        expect(response.status).toBe(HTTP_STATUS.CREATED);
    });
});

describe("DELETE /push-subscriptions/[id]", () => {
    it("answers 204 for the person's own device", async () => {
        deleteOwnedMock.mockResolvedValue(true);

        const response = await DELETE(request("DELETE"), {
            params: Promise.resolve({ id: "mine" }),
        });

        expect(deleteOwnedMock).toHaveBeenCalledWith("mine", "p-octo");
        expect(response.status).toBe(NO_CONTENT);
    });

    it("answers 404 for an id that is someone else's, missing or invalid", async () => {
        deleteOwnedMock.mockResolvedValue(false);

        for (const id of ["someone-elses", "a%2Fb"]) {
            const response = await DELETE(request("DELETE"), {
                params: Promise.resolve({ id }),
            });

            expect(response.status).toBe(HTTP_STATUS.NOT_FOUND);
            expect(await response.json()).toEqual({
                error: { code: "PUSH_SUBSCRIPTION_NOT_FOUND" },
            });
        }
    });
});
