import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    findBoardMock,
    listMembersMock,
    findUsersMock,
    findCardMock,
    findDiscoveryMock,
    emitOnceMock,
    findRunMock,
    listRunnersMock,
    pushNotificationsMock,
    sendChatNoticesMock,
    findEventMock,
} = vi.hoisted(() => ({
    findEventMock: vi.fn(),
    sendChatNoticesMock: vi.fn(),
    findBoardMock: vi.fn(),
    listMembersMock: vi.fn(),
    findUsersMock: vi.fn(),
    findCardMock: vi.fn(),
    findDiscoveryMock: vi.fn(),
    emitOnceMock: vi.fn(),
    findRunMock: vi.fn(),
    listRunnersMock: vi.fn(),
    pushNotificationsMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: { findById: findBoardMock },
}));
vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: { listByBoard: listMembersMock },
}));
vi.mock("@/(shared)/repositories/user.repository", () => ({
    userRepository: { findManyByIds: findUsersMock },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findById: findCardMock },
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: { findById: findEventMock },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: { findById: findRunMock },
}));
vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: { listByUser: listRunnersMock },
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: { findById: findDiscoveryMock },
}));
vi.mock("@/(shared)/repositories/notification.repository", () => ({
    notificationRepository: { emitOnce: emitOnceMock },
}));
vi.mock("@/(shared)/lib/chat-webhook/chat-notices", () => ({
    sendChatNotices: (...args: unknown[]) => sendChatNoticesMock(...args),
}));
vi.mock("@/(shared)/lib/push-notifications", () => ({
    pushNotifications: (...args: unknown[]) => pushNotificationsMock(...args),
}));

const {
    emitBoardNotifications,
    notifyBaseChecksFailed,
    notifyBoardQuietly,
    notifyCycleFinished,
    notifyDiscoveryFinished,
    notifyPullRequestReviewed,
    notifyStageResult,
    RUNNER_OFFLINE_NOTICE_WINDOW_MS,
    stageResultType,
} = await import("@/(shared)/lib/board-notifications");

const CONFIG = {
    stages: [
        { key: "develop", column: "Desenvolvimento" },
        { key: "review", column: "Revisão" },
    ],
} as never;

const BOARD = { id: "b1", name: "agent-board", config: CONFIG };
const UNNAMED_BOARD = { id: "b1", config: CONFIG };

const member = (userId: string | null, overrides = {}) => ({
    id: `m-${userId}`,
    userId,
    status: "active",
    githubRole: "write",
    effectiveRole: "operator",
    ...overrides,
});

const profile = (id: string, notifications?: Record<string, unknown>) => ({
    id,
    preferences: notifications ? { notifications } : null,
});

const CARD = {
    id: "b1__login",
    boardId: "b1",
    slug: "login",
    title: "Login pelo GitHub",
    lane: "stage",
    stageKey: "develop",
    state: "failed",
    lastRun: { id: "r1", stageKey: "develop" },
};

const OFFLINE_NOTICE_ID = /^runner_offline_b1_\d+_u2$/;

const recipientsOf = () =>
    emitOnceMock.mock.calls.map(([record]) => record.userId);
const typesWritten = () =>
    emitOnceMock.mock.calls.map(([record]) => record.type);

function givenProfiles(
    preferencesOf?: (id: string) => Record<string, unknown> | undefined
) {
    findUsersMock.mockImplementation((ids: string[]) =>
        Promise.resolve(ids.map((id) => profile(id, preferencesOf?.(id))))
    );
}

beforeEach(() => {
    vi.clearAllMocks();
    findBoardMock.mockResolvedValue(BOARD);
    listMembersMock.mockResolvedValue([member("u1"), member("u2")]);
    givenProfiles();
    findCardMock.mockResolvedValue(CARD);
    emitOnceMock.mockResolvedValue("created");
    pushNotificationsMock.mockResolvedValue(undefined);
});

const pushedRecipients = () =>
    (pushNotificationsMock.mock.calls[0]?.[0] as { userId: string }[]).map(
        (written) => written.userId
    );

describe("notifyPullRequestReviewed", () => {
    const review = (githubId: string | null, login = "Ana") =>
        notifyPullRequestReviewed(BOARD, CARD, {
            dedupeKey: "b1__login_12_9",
            number: 12,
            state: "approved",
            reviewer: { login, githubId },
        });
    const members = (...list: [string, string | null, string][]) =>
        listMembersMock.mockResolvedValue(
            list.map(([userId, githubId, loginLower]) =>
                member(userId, { githubId, loginLower })
            )
        );

    it("leaves the reviewer out by account id, even after a login change", async () => {
        members(["u1", "1", "old-login"], ["u2", "2", "bia"]);

        await review("1");

        expect(recipientsOf()).toEqual(["u2"]);
        expect(emitOnceMock).toHaveBeenCalledWith(
            expect.objectContaining({
                type: "pr_reviewed",
                params: expect.objectContaining({
                    prNumber: 12,
                    reviewerLogin: "Ana",
                    reviewState: "approved",
                }),
            }),
            "pr_reviewed_b1__login_12_9_u2"
        );
    });

    it("falls back to the login when one side has no account id", async () => {
        members(["u1", null, "ana"], ["u2", "2", "bia"]);

        await review("1");

        expect(recipientsOf()).toEqual(["u2"]);
    });

    it("leaves nobody out when the reviewer is not a member", async () => {
        members(["u1", "1", "bia"], ["u2", "2", "caio"]);

        await review("99");

        expect(recipientsOf()).toEqual(["u1", "u2"]);
    });

    it("respects the preference, which is on by default", async () => {
        members(["u1", "1", "bia"], ["u2", "2", "caio"]);
        givenProfiles((id) =>
            id === "u2" ? { pr_reviewed: false } : undefined
        );

        await review("99");

        expect(recipientsOf()).toEqual(["u1"]);
    });
});

describe("emitBoardNotifications", () => {
    it("entrega o lote ao canal do board uma vez, com os parâmetros de cada aviso", async () => {
        const now = new Date("2026-12-01T10:00:00.000Z");

        await emitBoardNotifications(
            BOARD,
            [
                { type: "stage_failed", dedupeKey: "r1", card: CARD },
                { type: "card_moved", dedupeKey: "r1", card: CARD },
            ],
            now
        );

        expect(sendChatNoticesMock).toHaveBeenCalledTimes(1);
        expect(sendChatNoticesMock).toHaveBeenCalledWith(
            "b1",
            [
                expect.objectContaining({
                    type: "stage_failed",
                    dedupeKey: "r1",
                    params: expect.objectContaining({
                        boardName: "agent-board",
                        cardTitle: "Login pelo GitHub",
                    }),
                }),
                expect.objectContaining({ type: "card_moved" }),
            ],
            now
        );
    });

    it("avisa o canal mesmo sem membro nenhum ou quando a leitura deles falha", async () => {
        const draft = {
            type: "stage_failed",
            dedupeKey: "r1",
            card: CARD,
        } as const;
        listMembersMock.mockResolvedValueOnce([]);
        await emitBoardNotifications(BOARD, [draft]);
        listMembersMock.mockRejectedValueOnce(new Error("firestore down"));
        await expect(emitBoardNotifications(BOARD, [draft])).rejects.toThrow();

        expect(sendChatNoticesMock).toHaveBeenCalledTimes(2);
    });

    it("notifica os membros que alcançam o board e aceitam o tipo, com o nome do board e a coluna", async () => {
        listMembersMock.mockResolvedValue([
            member("u1"),
            member("u2"),
            member("u3", { status: "pending" }),
            member("u4", { effectiveRole: null }),
            member(null),
        ]);
        givenProfiles((id) =>
            id === "u2" ? { stage_failed: false } : undefined
        );

        const sent = await emitBoardNotifications(BOARD, [
            { type: "stage_failed", dedupeKey: "r1", card: CARD },
        ]);

        expect(sent).toBe(1);
        expect(findUsersMock).toHaveBeenCalledWith(["u1", "u2"]);
        expect(findBoardMock).not.toHaveBeenCalled();
        expect(emitOnceMock).toHaveBeenCalledWith(
            expect.objectContaining({
                userId: "u1",
                type: "stage_failed",
                params: {
                    boardId: "b1",
                    boardName: "agent-board",
                    cardSlug: "login",
                    cardTitle: "Login pelo GitHub",
                    stageKey: "develop",
                    stageTitle: "Desenvolvimento",
                },
            }),
            "stage_failed_r1_u1"
        );
    });

    it("avisa o membro cujo acesso ao repositório ainda não foi conferido", async () => {
        listMembersMock.mockResolvedValue([
            member("owner", { githubRole: null, effectiveRole: null }),
        ]);

        await emitBoardNotifications(BOARD, [
            { type: "stage_failed", dedupeKey: "r1", card: CARD },
        ]);

        expect(recipientsOf()).toEqual(["owner"]);
    });

    it("lê o board só quando quem chama não tem o nome dele", async () => {
        await emitBoardNotifications(UNNAMED_BOARD, [
            { type: "stage_failed", dedupeKey: "r1", card: CARD },
        ]);

        expect(findBoardMock).toHaveBeenCalledTimes(1);
        expect(emitOnceMock.mock.calls[0]?.[0].params.boardName).toBe(
            "agent-board"
        );
    });

    it("lê membros e perfis uma vez para vários avisos", async () => {
        givenProfiles(() => ({ card_moved: true }));

        await emitBoardNotifications(BOARD, [
            { type: "stage_failed", dedupeKey: "r1", card: CARD },
            { type: "card_moved", dedupeKey: "r1", card: CARD },
        ]);

        expect(listMembersMock).toHaveBeenCalledTimes(1);
        expect(findUsersMock).toHaveBeenCalledTimes(1);
        const membersTimesNotices = 2 * 2;
        expect(emitOnceMock).toHaveBeenCalledTimes(membersTimesNotices);
    });

    it("não lê nada sem aviso a dar", async () => {
        await expect(emitBoardNotifications(BOARD, [])).resolves.toBe(0);
        expect(listMembersMock).not.toHaveBeenCalled();
    });

    it("não grava nada para um tipo desligado por padrão", async () => {
        const sent = await emitBoardNotifications(BOARD, [
            { type: "stage_finished", dedupeKey: "r1", card: CARD },
        ]);

        expect(sent).toBe(0);
        expect(emitOnceMock).not.toHaveBeenCalled();
    });

    it("grava um tipo desligado por padrão para quem o ligou", async () => {
        givenProfiles((id) =>
            id === "u2" ? { stage_finished: true } : undefined
        );

        await emitBoardNotifications(BOARD, [
            { type: "stage_finished", dedupeKey: "r1", card: CARD },
        ]);

        expect(recipientsOf()).toEqual(["u2"]);
    });

    it("não notifica ninguém de um board que sumiu", async () => {
        findBoardMock.mockResolvedValue(null);

        await expect(
            emitBoardNotifications(UNNAMED_BOARD, [
                { type: "stage_failed", dedupeKey: "r1" },
            ])
        ).resolves.toBe(0);
        expect(listMembersMock).not.toHaveBeenCalled();
    });

    it("segue para o próximo membro quando a gravação de um falha", async () => {
        emitOnceMock
            .mockRejectedValueOnce(new Error("firestore down"))
            .mockResolvedValueOnce("created");

        await expect(
            emitBoardNotifications(BOARD, [
                { type: "stage_failed", dedupeKey: "r1", card: CARD },
            ])
        ).resolves.toBe(2);
        expect(emitOnceMock).toHaveBeenCalledTimes(2);
    });

    it("manda ao push só o que foi gravado agora, sem o duplicado nem o que falhou", async () => {
        listMembersMock.mockResolvedValue([
            member("u1"),
            member("u2"),
            member("u3"),
        ]);
        emitOnceMock
            .mockResolvedValueOnce("duplicate")
            .mockRejectedValueOnce(new Error("firestore down"))
            .mockResolvedValueOnce("created");

        await emitBoardNotifications(BOARD, [
            { type: "waiting_input", dedupeKey: "r1", card: CARD },
        ]);

        expect(pushNotificationsMock).toHaveBeenCalledTimes(1);
        expect(pushedRecipients()).toEqual(["u3"]);
        expect(pushNotificationsMock.mock.calls[0]?.[0][0]).toMatchObject({
            type: "waiting_input",
            dedupeKey: "r1",
            params: { boardId: "b1", cardSlug: "login" },
        });
    });

    it("não manda push de um aviso duplicado", async () => {
        emitOnceMock.mockResolvedValue("duplicate");

        await emitBoardNotifications(BOARD, [
            { type: "stage_failed", dedupeKey: "r1", card: CARD },
        ]);

        expect(pushedRecipients()).toEqual([]);
    });
});

describe("push preferences", () => {
    const NIGHT = new Date("2026-12-10T06:00:00.000Z");
    const QUIET = {
        enabled: true,
        start: "22:00",
        end: "07:00",
        timeZone: "America/Sao_Paulo",
    };
    const emit = async (
        type: "pr_opened" | "stage_failed" | "cycle_finished"
    ) => {
        await emitBoardNotifications(
            BOARD,
            [{ type, dedupeKey: "k1", card: CARD }],
            NIGHT
        );
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
    };

    it("grava e não envia a quem desligou o push do tipo", async () => {
        givenProfiles((id) =>
            id === "u1"
                ? { push: { pr_opened: false } }
                : { push: { pr_opened: true } }
        );

        await emit("pr_opened");

        expect(recipientsOf()).toEqual(["u1", "u2"]);
        expect(pushedRecipients()).toEqual(["u2"]);
    });

    it("grava e não envia em silêncio, sem afetar outro membro", async () => {
        givenProfiles((id) =>
            id === "u1" ? { quietHours: QUIET } : undefined
        );

        await emit("stage_failed");

        expect(recipientsOf()).toEqual(["u1", "u2"]);
        expect(pushedRecipients()).toEqual(["u2"]);
    });

    it("manda o fim de ciclo a quem salvou antes do push existir, e nada a quem o desligou no sino", async () => {
        givenProfiles((id) => ({ cycle_finished: id === "u1" }));

        await emit("cycle_finished");

        expect(recipientsOf()).toEqual(["u1"]);
        expect(pushedRecipients()).toEqual(["u1"]);
    });
});

describe("reply offer", () => {
    const REPLY = {
        boardId: "b1",
        cardId: "b1__login",
        questionEventId: "q1",
        option: 1,
        label: "GitHub OAuth",
        question: "Qual provedor?",
    };
    const writtenTo = (userId: string) =>
        (
            pushNotificationsMock.mock.calls[0]?.[0] as {
                userId: string;
                reply?: unknown;
            }[]
        ).find((written) => written.userId === userId);

    it("goes only to members who can answer, and never into the stored notice", async () => {
        listMembersMock.mockResolvedValue([
            member("u1", { effectiveRole: "operator" }),
            member("u2", { effectiveRole: "viewer" }),
            member("u3", {
                effectiveRole: null,
                githubRole: null,
                role: "owner",
            }),
        ]);

        await emitBoardNotifications(BOARD, [
            {
                type: "waiting_input",
                dedupeKey: "r1",
                card: CARD,
                reply: REPLY,
            },
        ]);

        expect(writtenTo("u1")?.reply).toEqual(REPLY);
        expect(writtenTo("u2")?.reply).toBeUndefined();
        expect(writtenTo("u3")?.reply).toEqual(REPLY);
        for (const [record] of emitOnceMock.mock.calls) {
            expect(record).not.toHaveProperty("reply");
            expect(JSON.stringify(record.params)).not.toContain("GitHub OAuth");
        }
    });

    describe("notifyStageResult", () => {
        const WAITING = {
            ...CARD,
            state: "waiting_input",
            cycleId: null,
            pendingAsk: { eventId: "q1", stageKey: "develop", count: 1 },
        };
        const RESULT = {
            ignored: false,
            cardId: "b1__login",
            lane: "stage",
            retries: 0,
            nextRunId: null,
            next: null,
            cycle: null,
        } as never;
        const run = () =>
            notifyStageResult({
                board: BOARD,
                maxStageRetries: 2,
                runId: "r1",
                outcome: "success",
                result: RESULT,
            });

        beforeEach(() => {
            findCardMock.mockResolvedValue(WAITING);
            findEventMock.mockResolvedValue({
                type: "question",
                questions: [
                    {
                        question: "Qual provedor?",
                        header: "Login",
                        options: [
                            { label: "Senha" },
                            { label: "GitHub OAuth" },
                        ],
                        recommended: 1,
                    },
                ],
            });
        });

        it("offers the recommended option of the only open question", async () => {
            await run();

            expect(findEventMock).toHaveBeenCalledWith("q1");
            expect(writtenTo("u1")?.reply).toEqual(REPLY);
        });

        it.each([
            ["a cycle", { cycleId: "c1" }],
            ["two questions", { pendingAsk: { eventId: "q1", count: 2 } }],
        ])("reads no event for %s", async (_name, extra) => {
            findCardMock.mockResolvedValue({ ...WAITING, ...extra });

            await run();

            expect(findEventMock).not.toHaveBeenCalled();
            expect(writtenTo("u1")?.reply).toBeUndefined();
        });

        it("sends the push with no button when the question has no recommendation", async () => {
            findEventMock.mockResolvedValue({
                type: "question",
                questions: [
                    {
                        question: "Qual?",
                        header: "H",
                        options: [{ label: "A" }, { label: "B" }],
                    },
                ],
            });

            await run();

            expect(writtenTo("u1")?.reply).toBeUndefined();
        });

        it("sends the push with no button when the event cannot be read", async () => {
            findEventMock.mockRejectedValue(new Error("quota"));

            await run();

            expect(pushNotificationsMock).toHaveBeenCalledTimes(1);
            expect(writtenTo("u1")?.reply).toBeUndefined();
        });

        it("never gives a reply to a notice of another type", async () => {
            await run();

            const types = (
                pushNotificationsMock.mock.calls[0]?.[0] as {
                    type: string;
                    reply?: unknown;
                }[]
            )
                .filter((written) => written.reply !== undefined)
                .map((written) => written.type);
            expect(new Set(types)).toEqual(new Set(["waiting_input"]));
        });
    });
});

describe("notifyBoardQuietly", () => {
    it("nunca derruba quem chamou", async () => {
        listMembersMock.mockRejectedValue(new Error("quota"));

        await expect(
            notifyBoardQuietly(BOARD, {
                type: "stage_failed",
                dedupeKey: "r1",
            })
        ).resolves.toBeUndefined();
    });
});

describe("stageResultType", () => {
    it.each([
        [
            { outcome: "failed", retried: true, cardState: "queued" },
            "retry_scheduled",
        ],
        [
            {
                outcome: "needs_input",
                retried: false,
                cardState: "waiting_input",
            },
            "waiting_input",
        ],
        [
            { outcome: "failed", retried: false, cardState: "failed" },
            "stage_failed",
        ],
        [
            { outcome: "success", retried: false, cardState: "queued" },
            "stage_finished",
        ],
        [
            { outcome: "needs_rework", retried: false, cardState: "queued" },
            null,
        ],
        [
            {
                outcome: "failed",
                retried: false,
                waitingUsageLimit: true,
                cardState: "queued",
            },
            null,
        ],
    ] as const)("%o → %s", (input, expected) => {
        expect(stageResultType(input)).toBe(expected);
    });
});

describe("notifyStageResult", () => {
    const finished = (overrides = {}) => ({
        ignored: false as const,
        cardId: CARD.id,
        lane: "stage" as const,
        retries: 0,
        nextRunId: null,
        next: null,
        cycle: null,
        ...overrides,
    });

    it("avisa a falha da etapa com a chave da execução, sem ler o run nem o board", async () => {
        await notifyStageResult({
            board: BOARD,
            maxStageRetries: 2,
            runId: "r1",
            outcome: "failed",
            result: finished(),
        });

        expect(typesWritten()).toEqual(["stage_failed", "stage_failed"]);
        expect(emitOnceMock.mock.calls[0]?.[1]).toBe("stage_failed_r1_u1");
        expect(findCardMock).toHaveBeenCalledTimes(1);
        expect(findBoardMock).not.toHaveBeenCalled();
    });

    it("avisa a nova tentativa com o número dela e o total", async () => {
        givenProfiles(() => ({ retry_scheduled: true }));
        findCardMock.mockResolvedValue({ ...CARD, state: "queued" });

        await notifyStageResult({
            board: BOARD,
            maxStageRetries: 2,
            runId: "r1",
            outcome: "failed",
            result: finished({
                retries: 1,
                next: {
                    id: "r2",
                    stageKey: "develop",
                    trigger: "retry",
                    triggeredBy: { userId: "u1", login: "octo" },
                },
            }),
        });

        expect(emitOnceMock.mock.calls[0]?.[0].params).toMatchObject({
            attempt: 2,
            maxAttempts: 3,
        });
        expect(typesWritten()).not.toContain("card_moved");
    });

    it("avisa a mudança de coluna de quem ligou card_moved, com a coluna que rodou e a de destino", async () => {
        givenProfiles((id) => ({ card_moved: id === "u1" }));
        findCardMock.mockResolvedValue({
            ...CARD,
            stageKey: "review",
            state: "queued",
        });

        await notifyStageResult({
            board: BOARD,
            maxStageRetries: 2,
            runId: "r1",
            outcome: "success",
            result: finished(),
        });

        expect(emitOnceMock).toHaveBeenCalledTimes(1);
        expect(listMembersMock).toHaveBeenCalledTimes(1);
        expect(emitOnceMock.mock.calls[0]?.[0]).toMatchObject({
            userId: "u1",
            type: "card_moved",
            params: {
                stageTitle: "Desenvolvimento",
                toStageTitle: "Revisão",
                toLane: "stage",
            },
        });
    });

    describe("runner_offline", () => {
        const NOW = new Date("2026-12-02T03:00:00.000Z");
        const NO_RUNNER_CARD = {
            ...CARD,
            lastRun: { id: "r1", stageKey: "develop", endReason: "no_runner" },
        };
        const runner = (name: string, lastSeenAt: string) => ({
            id: `runner-${name}`,
            userId: "u2",
            name,
            lastSeenAt,
        });

        const notifyNoRunner = (now = NOW) =>
            notifyStageResult({
                board: BOARD,
                maxStageRetries: 2,
                runId: "r1",
                outcome: "failed",
                result: finished(),
                now,
            });

        const offlineWrites = () =>
            emitOnceMock.mock.calls.filter(
                ([record]) => record.type === "runner_offline"
            );

        beforeEach(() => {
            findCardMock.mockResolvedValue(NO_RUNNER_CARD);
            findRunMock.mockResolvedValue({
                id: "r1",
                triggeredBy: { userId: "u2", login: "octo" },
            });
            listRunnersMock.mockResolvedValue([
                runner("desktop", "2026-12-01T10:00:00.000Z"),
                runner("macbook", "2026-12-01T22:00:00.000Z"),
                runner("old", "2026-11-01T10:00:00.000Z"),
            ]);
        });

        it("avisa só quem disparou, com o runner visto por último e a coluna que rodou", async () => {
            await notifyNoRunner();

            const writes = offlineWrites();
            expect(writes).toHaveLength(1);
            expect(writes[0]?.[0]).toMatchObject({
                userId: "u2",
                params: {
                    runnerName: "macbook",
                    cardSlug: "login",
                    stageTitle: "Desenvolvimento",
                    boardName: "agent-board",
                },
            });
            expect(listRunnersMock).toHaveBeenCalledWith("u2");
            expect(
                typesWritten().filter((t) => t === "stage_failed")
            ).toHaveLength(2);
        });

        it("manda runnerName nulo quando quem disparou não tem runner", async () => {
            listRunnersMock.mockResolvedValue([]);

            await notifyNoRunner();

            expect(offlineWrites()[0]?.[0].params.runnerName).toBeNull();
        });

        it("usa a mesma chave dentro da janela e outra na seguinte", async () => {
            const windowStart = new Date(
                Math.floor(NOW.getTime() / RUNNER_OFFLINE_NOTICE_WINDOW_MS) *
                    RUNNER_OFFLINE_NOTICE_WINDOW_MS
            );
            await notifyNoRunner(windowStart);
            await notifyNoRunner(
                new Date(
                    windowStart.getTime() + RUNNER_OFFLINE_NOTICE_WINDOW_MS - 1
                )
            );
            await notifyNoRunner(
                new Date(
                    windowStart.getTime() + RUNNER_OFFLINE_NOTICE_WINDOW_MS
                )
            );

            const ids = offlineWrites().map(([, id]) => id);
            expect(ids[0]).toBe(ids[1]);
            expect(ids[2]).not.toBe(ids[0]);
            expect(ids[0]).toMatch(OFFLINE_NOTICE_ID);
        });

        it.each(["timeout", "runner_lost", null])(
            "não lê run nem runner quando a execução terminou com %s",
            async (endReason) => {
                findCardMock.mockResolvedValue({
                    ...CARD,
                    lastRun: { id: "r1", stageKey: "develop", endReason },
                });

                await notifyNoRunner();

                expect(findRunMock).not.toHaveBeenCalled();
                expect(listRunnersMock).not.toHaveBeenCalled();
                expect(offlineWrites()).toHaveLength(0);
            }
        );

        it("ignora um lastRun de outra execução", async () => {
            findCardMock.mockResolvedValue({
                ...NO_RUNNER_CARD,
                lastRun: { ...NO_RUNNER_CARD.lastRun, id: "r0" },
            });

            await notifyNoRunner();

            expect(findRunMock).not.toHaveBeenCalled();
            expect(offlineWrites()).toHaveLength(0);
        });

        it("não avisa quem disparou e já saiu do board", async () => {
            listMembersMock.mockResolvedValue([
                member("u1"),
                member("u2", { status: "removed" }),
            ]);

            await notifyNoRunner();

            expect(offlineWrites()).toHaveLength(0);
            expect(recipientsOf()).toEqual(["u1"]);
        });

        it("respeita a preferência desligada de quem disparou", async () => {
            givenProfiles((id) =>
                id === "u2" ? { runner_offline: false } : undefined
            );

            await notifyNoRunner();

            expect(offlineWrites()).toHaveLength(0);
        });

        it("segue com stage_failed quando a execução sumiu", async () => {
            findRunMock.mockResolvedValue(null);

            await notifyNoRunner();

            expect(listRunnersMock).not.toHaveBeenCalled();
            expect(offlineWrites()).toHaveLength(0);
            expect(typesWritten()).toEqual(["stage_failed", "stage_failed"]);
        });

        it("segue com stage_failed quando a leitura da execução falha", async () => {
            findRunMock.mockRejectedValue(new Error("RESOURCE_EXHAUSTED"));

            await notifyNoRunner();

            expect(listRunnersMock).not.toHaveBeenCalled();
            expect(offlineWrites()).toHaveLength(0);
            expect(typesWritten()).toEqual(["stage_failed", "stage_failed"]);
        });

        it("segue com stage_failed quando a leitura dos runners falha", async () => {
            listRunnersMock.mockRejectedValue(new Error("RESOURCE_EXHAUSTED"));

            await notifyNoRunner();

            expect(offlineWrites()).toHaveLength(0);
            expect(typesWritten()).toEqual(["stage_failed", "stage_failed"]);
        });
    });

    it("não lança quando o card sumiu", async () => {
        findCardMock.mockResolvedValue(null);

        await expect(
            notifyStageResult({
                board: BOARD,
                maxStageRetries: 2,
                runId: "r1",
                outcome: "failed",
                result: finished(),
            })
        ).resolves.toBeUndefined();
        expect(listMembersMock).not.toHaveBeenCalled();
    });
});

describe("notifyBaseChecksFailed", () => {
    const FAILED_CARD = {
        ...CARD,
        lane: "done",
        pullRequest: {
            number: 12,
            mergeCommitSha: "m1",
            dispatchAs: { userId: "u1", login: "octo" },
            baseCheckFailure: { name: "GitHub Actions" },
        },
    } as never;

    it("avisa só quem disparou a última etapa, com a chave do commit de merge", async () => {
        findRunMock.mockResolvedValue({
            id: "r1",
            triggeredBy: { userId: "u2", login: "dev" },
        });

        await notifyBaseChecksFailed(BOARD, FAILED_CARD);

        expect(recipientsOf()).toEqual(["u2"]);
        expect(emitOnceMock.mock.calls[0]?.[0]).toMatchObject({
            type: "base_checks_failed",
            params: { prNumber: 12, checkName: "GitHub Actions" },
        });
        expect(emitOnceMock.mock.calls[0]?.[1]).toBe(
            "base_checks_failed_b1__login_m1_u2"
        );
    });

    it("cai para quem abriu a PR quando a última run não existe mais", async () => {
        findRunMock.mockResolvedValue(null);

        await notifyBaseChecksFailed(BOARD, FAILED_CARD);

        expect(recipientsOf()).toEqual(["u1"]);
    });
});

describe("notifyDiscoveryFinished", () => {
    it("conta as propostas e marca a falha", async () => {
        findDiscoveryMock.mockResolvedValue({ proposals: [{}, {}] });

        await notifyDiscoveryFinished({
            board: BOARD,
            discoveryId: "d1",
            outcome: "failed",
        });

        expect(emitOnceMock.mock.calls[0]?.[0].params).toMatchObject({
            discoveryId: "d1",
            proposals: 2,
            failed: true,
        });
        expect(emitOnceMock.mock.calls[0]?.[1]).toBe(
            "discovery_finished_d1_u1"
        );
    });
});

describe("notifyCycleFinished", () => {
    const items = [
        { status: "done" },
        { status: "failed" },
        { status: "done" },
    ];

    it("resume o ciclo encerrado", async () => {
        await notifyCycleFinished(BOARD, {
            id: "c1",
            endReason: "item_failed",
            items: items as never,
        });

        expect(emitOnceMock.mock.calls[0]?.[0].params).toMatchObject({
            cycleId: "c1",
            done: 2,
            total: 3,
            failed: true,
        });
    });

    it("não conta a tarefa tirada no total", async () => {
        await notifyCycleFinished(BOARD, {
            id: "c1",
            endReason: "completed",
            items: [...items, { status: "removed" }] as never,
        });

        expect(emitOnceMock.mock.calls[0]?.[0].params).toMatchObject({
            done: 2,
            total: 3,
        });
    });

    it("não avisa um ciclo que alguém parou", async () => {
        await notifyCycleFinished(BOARD, {
            id: "c1",
            endReason: "stopped",
            items: items as never,
        });

        expect(listMembersMock).not.toHaveBeenCalled();
    });
});
