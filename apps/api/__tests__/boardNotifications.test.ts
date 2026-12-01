import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    findBoardMock,
    listMembersMock,
    findUsersMock,
    findCardMock,
    findDiscoveryMock,
    emitOnceMock,
} = vi.hoisted(() => ({
    findBoardMock: vi.fn(),
    listMembersMock: vi.fn(),
    findUsersMock: vi.fn(),
    findCardMock: vi.fn(),
    findDiscoveryMock: vi.fn(),
    emitOnceMock: vi.fn(),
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
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {},
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: { findById: findDiscoveryMock },
}));
vi.mock("@/(shared)/repositories/notification.repository", () => ({
    notificationRepository: { emitOnce: emitOnceMock },
}));

const {
    emitBoardNotifications,
    notifyBoardQuietly,
    notifyCycleFinished,
    notifyDiscoveryFinished,
    notifyStageResult,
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

const profile = (id: string, notifications?: Record<string, boolean>) => ({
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

const recipientsOf = () =>
    emitOnceMock.mock.calls.map(([record]) => record.userId);
const typesWritten = () =>
    emitOnceMock.mock.calls.map(([record]) => record.type);

function givenProfiles(
    preferencesOf?: (id: string) => Record<string, boolean> | undefined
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
});

describe("emitBoardNotifications", () => {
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

    it("não avisa um ciclo que alguém parou", async () => {
        await notifyCycleFinished(BOARD, {
            id: "c1",
            endReason: "stopped",
            items: items as never,
        });

        expect(listMembersMock).not.toHaveBeenCalled();
    });
});
