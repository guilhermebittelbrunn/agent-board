import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listByUsersMock, deleteManyMock, sendMock } = vi.hoisted(() => ({
    listByUsersMock: vi.fn(),
    deleteManyMock: vi.fn(),
    sendMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/push-subscription.repository", () => ({
    pushSubscriptionRepository: {
        listByUsers: (...args: unknown[]) => listByUsersMock(...args),
        deleteMany: (...args: unknown[]) => deleteManyMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/notification.repository", () => ({
    notificationRepository: {},
}));
vi.mock("@/(shared)/lib/web-push/web-push-send", () => ({
    sendWebPush: (...args: unknown[]) => sendMock(...args),
}));

const { pushNotifications } = await import("@/(shared)/lib/push-notifications");
const { webPushKeys } = await import("@/(shared)/lib/web-push/web-push-config");

const PRIVATE_KEY = "QhDGPjk6jtX0FKUg8KdGG_I9agSldQFdKcLNRUVm_sU";
const NOW = new Date("2026-12-02T12:00:00.000Z");
const CURRENT_VAPID = webPushKeys({
    WEB_PUSH_VAPID_PRIVATE_KEY: PRIVATE_KEY,
})?.publicKey;

const CARD_PARAMS = {
    boardId: "b1",
    boardName: "agent-board",
    cardSlug: "login",
    cardTitle: "Login pelo GitHub",
    stageKey: "develop",
    stageTitle: "Desenvolvimento",
};

const subscription = (id: string, userId: string, extra = {}) => ({
    id,
    userId,
    endpoint: `https://fcm.googleapis.com/fcm/send/${id}`,
    p256dh: "p",
    auth: "a",
    vapidPublicKey: CURRENT_VAPID,
    ...extra,
});

const notice = (type: string, userId = "u1", params = {}) => ({
    userId,
    type,
    params: { ...CARD_PARAMS, ...params },
    dedupeKey: "r1",
});

const payloadOf = (call: number) =>
    JSON.parse(sendMock.mock.calls[call]?.[1] as string) as Record<
        string,
        string
    >;

beforeEach(() => {
    vi.clearAllMocks();
    vi.stubEnv("FIRESTORE_EMULATOR_HOST", "");
    vi.stubEnv("WEB_PUSH_VAPID_PRIVATE_KEY", PRIVATE_KEY);
    listByUsersMock.mockResolvedValue([subscription("s1", "u1")]);
    sendMock.mockResolvedValue("delivered");
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("pushNotifications", () => {
    it("reads and sends nothing for the types outside the cut", async () => {
        await pushNotifications(
            [
                notice("stage_finished"),
                notice("card_moved"),
                notice("pr_opened"),
                notice("retry_scheduled"),
            ] as never,
            NOW
        );

        expect(listByUsersMock).not.toHaveBeenCalled();
        expect(sendMock).not.toHaveBeenCalled();
    });

    it("reads nothing without a VAPID key", async () => {
        vi.stubEnv("WEB_PUSH_VAPID_PRIVATE_KEY", "");

        await pushNotifications([notice("waiting_input")] as never, NOW);

        expect(listByUsersMock).not.toHaveBeenCalled();
    });

    it("sends the sino's own title and body, and the card URL, for a question", async () => {
        await pushNotifications([notice("waiting_input")] as never, NOW);

        expect(listByUsersMock).toHaveBeenCalledWith(["u1"]);
        expect(payloadOf(0)).toEqual({
            id: "waiting_input_r1_u1",
            title: "O agente tem perguntas",
            body: "Login pelo GitHub espera a sua resposta em Desenvolvimento, no board agent-board.",
            url: "/pt-br/boards/b1/cards/login",
        });
    });

    it("writes the texts of a failure and of a conflicting PR", async () => {
        listByUsersMock.mockResolvedValue([subscription("s1", "u1")]);

        await pushNotifications(
            [
                notice("stage_failed"),
                notice("pr_conflict", "u1", { prNumber: 7 }),
            ] as never,
            NOW
        );

        expect(payloadOf(0)).toMatchObject({
            title: "Etapa falhou",
            body: "Login pelo GitHub parou em Desenvolvimento no board agent-board.",
        });
        expect(payloadOf(1)).toMatchObject({
            title: "PR em conflito",
            body: "A PR #7 de Login pelo GitHub tem conflito com a base, no board agent-board.",
        });
    });

    it("calls a missing stage title 'a etapa'", async () => {
        await pushNotifications(
            [notice("waiting_input", "u1", { stageTitle: null })] as never,
            NOW
        );

        expect(payloadOf(0).body).toBe(
            "Login pelo GitHub espera a sua resposta em a etapa, no board agent-board."
        );
    });

    it("sends to every device of the recipient and to nobody else's", async () => {
        listByUsersMock.mockResolvedValue([
            subscription("s1", "u1"),
            subscription("s2", "u1"),
            subscription("s3", "u2"),
        ]);

        await pushNotifications([notice("waiting_input", "u1")] as never, NOW);

        expect(sendMock.mock.calls.map(([target]) => target.id)).toEqual([
            "s1",
            "s2",
        ]);
    });

    it("deletes the subscriptions the push service reports gone and keeps the ones that only failed", async () => {
        listByUsersMock.mockResolvedValue([
            subscription("gone", "u1"),
            subscription("failed", "u1"),
            subscription("ok", "u1"),
        ]);
        sendMock.mockImplementation((target: { id: string }) =>
            Promise.resolve(
                { gone: "gone", failed: "failed", ok: "delivered" }[target.id]
            )
        );

        await pushNotifications([notice("waiting_input")] as never, NOW);

        expect(deleteManyMock).toHaveBeenCalledWith(["gone"]);
    });

    it("deletes a subscription made with another VAPID key without sending to it", async () => {
        listByUsersMock.mockResolvedValue([
            subscription("old", "u1", { vapidPublicKey: "another-key" }),
            subscription("new", "u1"),
        ]);

        await pushNotifications([notice("waiting_input")] as never, NOW);

        expect(sendMock.mock.calls.map(([target]) => target.id)).toEqual([
            "new",
        ]);
        expect(deleteManyMock).toHaveBeenCalledWith(["old"]);
    });

    it("lets one failing device not stop the others, and never throws", async () => {
        listByUsersMock.mockResolvedValue([
            subscription("s1", "u1"),
            subscription("s2", "u1"),
        ]);
        sendMock
            .mockRejectedValueOnce(new Error("boom"))
            .mockResolvedValueOnce("delivered");

        await expect(
            pushNotifications([notice("waiting_input")] as never, NOW)
        ).resolves.toBeUndefined();
        expect(sendMock).toHaveBeenCalledTimes(2);
    });

    it("swallows a failure to read the subscriptions", async () => {
        listByUsersMock.mockRejectedValue(new Error("firestore down"));

        await expect(
            pushNotifications([notice("waiting_input")] as never, NOW)
        ).resolves.toBeUndefined();
    });
});
