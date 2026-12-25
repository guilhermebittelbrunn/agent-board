import { globalTranslations } from "@repo/internationalization/translations/global";
import {
    describeNotification,
    NOTIFICATION_TYPES,
    notificationPath,
} from "@repo/sdk/src/types";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const { listByUsersMock, deleteManyMock, sendMock, issueMock } = vi.hoisted(
    () => ({
        issueMock: vi.fn(),
        listByUsersMock: vi.fn(),
        deleteManyMock: vi.fn(),
        sendMock: vi.fn(),
    })
);

vi.mock("@/(shared)/repositories/push-subscription.repository", () => ({
    pushSubscriptionRepository: {
        listByUsers: (...args: unknown[]) => listByUsersMock(...args),
        deleteMany: (...args: unknown[]) => deleteManyMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/push-reply-token.repository", () => ({
    pushReplyTokenRepository: {
        issue: (...args: unknown[]) => issueMock(...args),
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
const copy = globalTranslations["pt-br"].apps.app.shared.notifications;
const PREVIEW_MAX = 160;
const LONG_QUESTION = 400;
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
    issueMock.mockResolvedValue("kbp_doc1_token");
});

afterEach(() => {
    vi.unstubAllEnvs();
});

describe("pushNotifications", () => {
    it("reads nothing for an empty list", async () => {
        await pushNotifications([], NOW);

        expect(listByUsersMock).not.toHaveBeenCalled();
        expect(sendMock).not.toHaveBeenCalled();
    });

    it.each(NOTIFICATION_TYPES)(
        "sends %s with the bell's own words and link",
        async (type) => {
            const written = notice(type, "u1", {
                prNumber: 7,
                cycleId: "c1",
                discoveryId: "d1",
            });

            await pushNotifications([written] as never, NOW);

            const bell = describeNotification(copy, written);
            expect(payloadOf(0)).toMatchObject({
                title: bell.title,
                body: bell.body,
                url: `/pt-br${notificationPath(written)}`,
            });
        }
    );

    it.each([
        [
            "cycle_finished",
            { cycleId: "c1", done: 1, total: 3, failed: true },
            "failedBody",
            "/pt-br/boards/b1/cycles/c1",
        ],
        [
            "discovery_finished",
            { discoveryId: "d1", proposals: 0, failed: true },
            "failedBody",
            "/pt-br/boards/b1/discoveries/d1",
        ],
        [
            "cycle_schedule_failed",
            { reason: "owner_lost", ownerLogin: "octocat", cardSlug: null },
            "ownerLostBody",
            "/pt-br/boards/b1/settings",
        ],
    ] as const)(
        "picks the special text of %s",
        async (type, params, key, url) => {
            await pushNotifications([notice(type, "u1", params)] as never, NOW);

            const variant = (copy.types[type] as Record<string, string>)[key];
            const { body } = payloadOf(0);
            expect(body.startsWith(variant?.split("{")[0] as string)).toBe(
                true
            );
            expect(body).not.toContain("{");
            expect(payloadOf(0).url).toBe(url);
        }
    );

    it("never shows a raw marker for a runner nobody can name", async () => {
        await pushNotifications(
            [notice("runner_offline", "u1", { runnerName: null })] as never,
            NOW
        );

        expect(payloadOf(0).body).not.toContain("{");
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

    describe("with a reply offer", () => {
        const REPLY = {
            boardId: "b1",
            cardId: "b1__login",
            questionEventId: "q1",
            option: 1,
            label: "GitHub OAuth",
            question: "Qual provedor usar no login?",
        };
        const withReply = (userId = "u1") => ({
            ...notice("waiting_input", userId),
            reply: REPLY,
        });

        it("adds the question, the label and the button, with one token for the person", async () => {
            listByUsersMock.mockResolvedValue([
                subscription("s1", "u1"),
                subscription("s2", "u1"),
            ]);

            await pushNotifications([withReply()] as never, NOW);

            expect(issueMock).toHaveBeenCalledTimes(1);
            expect(issueMock).toHaveBeenCalledWith(
                {
                    userId: "u1",
                    boardId: "b1",
                    cardId: "b1__login",
                    questionEventId: "q1",
                    option: 1,
                },
                NOW
            );
            expect(sendMock).toHaveBeenCalledTimes(2);
            expect(JSON.parse(sendMock.mock.calls[0]?.[1] as string)).toEqual({
                id: "waiting_input_r1_u1",
                title: "O agente tem perguntas",
                body: "Login pelo GitHub pergunta: Qual provedor usar no login? Recomendação: GitHub OAuth.",
                url: "/pt-br/boards/b1/cards/login",
                reply: {
                    token: "kbp_doc1_token",
                    action: "Aceitar recomendação",
                    doneTitle: "Resposta enviada",
                    doneBody:
                        'Você aceitou "GitHub OAuth" em Login pelo GitHub.',
                    failedTitle: "Não deu para responder pela notificação",
                    failedBody: "Toque para abrir o card e responder por lá.",
                },
            });
            expect(sendMock.mock.calls[1]?.[1]).toBe(
                sendMock.mock.calls[0]?.[1]
            );
        });

        it("cuts a long question at 160 characters", async () => {
            await pushNotifications(
                [
                    {
                        ...withReply(),
                        reply: {
                            ...REPLY,
                            question: "a".repeat(LONG_QUESTION),
                        },
                    },
                ] as never,
                NOW
            );

            const { body } = payloadOf(0);
            expect(body).toContain(`${"a".repeat(PREVIEW_MAX - 1)}…`);
            expect(body).not.toContain("a".repeat(PREVIEW_MAX));
        });

        it("issues no token for a person without a device", async () => {
            listByUsersMock.mockResolvedValue([subscription("s9", "u2")]);

            await pushNotifications([withReply("u1")] as never, NOW);

            expect(issueMock).not.toHaveBeenCalled();
            expect(sendMock).not.toHaveBeenCalled();
        });

        it("issues no token for a device made with another VAPID key", async () => {
            listByUsersMock.mockResolvedValue([
                subscription("old", "u1", { vapidPublicKey: "another-key" }),
            ]);

            await pushNotifications([withReply()] as never, NOW);

            expect(issueMock).not.toHaveBeenCalled();
        });

        it("sends today's payload when the token cannot be stored", async () => {
            issueMock.mockRejectedValue(new Error("firestore down"));

            await pushNotifications([withReply()] as never, NOW);

            expect(payloadOf(0)).toEqual({
                id: "waiting_input_r1_u1",
                title: "O agente tem perguntas",
                body: "Login pelo GitHub espera a sua resposta em Desenvolvimento, no board agent-board.",
                url: "/pt-br/boards/b1/cards/login",
            });
        });

        it("sends today's payload, with no token, when there is no offer", async () => {
            await pushNotifications([notice("waiting_input")] as never, NOW);

            expect(issueMock).not.toHaveBeenCalled();
            expect(Object.keys(payloadOf(0)).sort()).toEqual([
                "body",
                "id",
                "title",
                "url",
            ]);
        });
    });
});
