/** biome-ignore-all lint/style/noMagicNumbers: HTTP statuses and counts are the expected values of these cases. */
import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { NOW, runFixture, runnerFixture } from "./runnerFixtures";

const {
    findCardMock,
    findRunMock,
    findRunnerMock,
    enqueueMock,
    pumpBoardMock,
    readBackMock,
} = vi.hoisted(() => ({
    findCardMock: vi.fn(),
    findRunMock: vi.fn(),
    findRunnerMock: vi.fn(),
    enqueueMock: vi.fn(),
    pumpBoardMock: vi.fn(),
    readBackMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findById: (...args: unknown[]) => findCardMock(...args) },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        findById: (...args: unknown[]) => findRunMock(...args),
        enqueueOnCard: (...args: unknown[]) => enqueueMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: {
        findById: (...args: unknown[]) => findRunnerMock(...args),
    },
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    pumpBoard: (...args: unknown[]) => pumpBoardMock(...args),
    readBack: (...args: unknown[]) => readBackMock(...args),
}));

const { continueStage } = await import(
    "@/(shared)/lib/orchestrator/continue-stage"
);

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (config === undefined) {
    throw new Error("sample board.yml must parse");
}
const board = { id: "b1", config, stageSettings: {} } as unknown as Parameters<
    typeof continueStage
>[0]["board"];
const OWNER = { userId: "u1", login: "octo" };
const input = (by = OWNER) => ({ board, slug: "search-cards", by, now: NOW });

const continuableCard = (
    overrides: Record<string, unknown> = {},
    continuations = 0
) => ({
    id: "b1__search-cards",
    boardId: "b1",
    lane: "stage",
    stageKey: "develop",
    state: "failed",
    activeRunId: null,
    lastRun: {
        id: "run1",
        stageKey: "develop",
        status: "finished",
        outcome: "failed",
        endReason: "turn_limit",
        stoppedByLogin: null,
        finishedAt: NOW.toISOString(),
        continuation: {
            runnerName: "mac",
            ownerLogin: "octo",
            keptAt: NOW.toISOString(),
            continuations,
        },
    },
    ...overrides,
});

beforeEach(() => {
    for (const mock of [
        findCardMock,
        findRunMock,
        findRunnerMock,
        enqueueMock,
        pumpBoardMock,
        readBackMock,
    ]) {
        mock.mockReset();
    }
    findCardMock.mockResolvedValue(continuableCard());
    findRunMock.mockResolvedValue(
        runFixture({ runnerId: "runnerA", sessionId: "s", worktreeId: "run1" })
    );
    findRunnerMock.mockResolvedValue(
        runnerFixture({
            id: "runnerA",
            userId: "u1",
            lastSeenAt: NOW.toISOString(),
        })
    );
    enqueueMock.mockResolvedValue({
        ok: true,
        cardId: "b1__search-cards",
        runId: "run2",
    });
    readBackMock.mockResolvedValue({ card: { id: "c" }, run: { id: "run2" } });
});

describe("continueStage", () => {
    it("queues the continuation and pumps the board", async () => {
        const result = await continueStage(input());

        expect(result).toMatchObject({ ok: true, run: { id: "run2" } });
        expect(enqueueMock).toHaveBeenCalledTimes(1);
        expect(pumpBoardMock).toHaveBeenCalledTimes(1);
    });

    it.each([
        [
            "a missing card",
            () => findCardMock.mockResolvedValue(null),
            "CARD_NOT_FOUND",
            404,
        ],
        [
            "another board's card",
            () =>
                findCardMock.mockResolvedValue(
                    continuableCard({ boardId: "b2" })
                ),
            "CARD_NOT_FOUND",
            404,
        ],
        [
            "a card with a live run",
            () =>
                findCardMock.mockResolvedValue(
                    continuableCard({ activeRunId: "r9" })
                ),
            "CARD_RUN_ACTIVE",
            409,
        ],
        [
            "a card without a kept session",
            () =>
                findCardMock.mockResolvedValue(
                    continuableCard({ state: "idle" })
                ),
            "CARD_CONTINUE_UNAVAILABLE",
            409,
        ],
        [
            "a stage that already continued",
            () => findCardMock.mockResolvedValue(continuableCard({}, 1)),
            "CARD_CONTINUE_LIMIT_REACHED",
            409,
        ],
        [
            "a window that passed",
            () =>
                findCardMock.mockResolvedValue(
                    continuableCard({
                        lastRun: {
                            ...continuableCard().lastRun,
                            continuation: {
                                runnerName: "mac",
                                ownerLogin: "octo",
                                keptAt: "2026-01-01T00:00:00.000Z",
                                continuations: 0,
                            },
                        },
                    })
                ),
            "CARD_CONTINUE_EXPIRED",
            409,
        ],
        [
            "a runner of another person",
            () =>
                findRunnerMock.mockResolvedValue(
                    runnerFixture({ id: "runnerA", userId: "u2" })
                ),
            "CARD_CONTINUE_NOT_OWNED",
            403,
        ],
        [
            "a removed runner",
            () => findRunnerMock.mockResolvedValue(null),
            "CARD_CONTINUE_RUNNER_UNAVAILABLE",
            409,
        ],
        [
            "an offline runner",
            () =>
                findRunnerMock.mockResolvedValue(
                    runnerFixture({
                        id: "runnerA",
                        userId: "u1",
                        lastSeenAt: "2026-01-01T00:00:00.000Z",
                    })
                ),
            "CARD_CONTINUE_RUNNER_UNAVAILABLE",
            409,
        ],
    ])("refuses %s", async (_label, arrange, code, status) => {
        arrange();

        const result = await continueStage(input());

        expect(result).toEqual({ ok: false, code, status });
        expect(enqueueMock).not.toHaveBeenCalled();
    });

    it("does not tell another person whether the runner is online", async () => {
        findRunnerMock.mockResolvedValue(
            runnerFixture({
                id: "runnerA",
                userId: "u2",
                lastSeenAt: "2026-01-01T00:00:00.000Z",
            })
        );

        expect(await continueStage(input())).toMatchObject({
            code: "CARD_CONTINUE_NOT_OWNED",
        });
    });

    it("passes the refusal of the transaction through", async () => {
        enqueueMock.mockResolvedValue({
            ok: false,
            code: "CARD_RUN_ACTIVE",
            status: 409,
        });

        expect(await continueStage(input())).toMatchObject({
            code: "CARD_RUN_ACTIVE",
        });
        expect(pumpBoardMock).not.toHaveBeenCalled();
    });
});
