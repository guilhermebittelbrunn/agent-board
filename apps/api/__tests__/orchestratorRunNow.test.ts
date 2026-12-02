import { parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";

const {
    findCardMock,
    findRunMock,
    startNowMock,
    clearUsageHoldMock,
    pumpBoardMock,
} = vi.hoisted(() => ({
    findCardMock: vi.fn(),
    findRunMock: vi.fn(),
    startNowMock: vi.fn(),
    clearUsageHoldMock: vi.fn(),
    pumpBoardMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findById: (...args: unknown[]) => findCardMock(...args) },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        findById: (...args: unknown[]) => findRunMock(...args),
        startNow: (...args: unknown[]) => startNowMock(...args),
    },
}));
vi.mock("@/(shared)/repositories/runner.repository", () => ({
    runnerRepository: {
        clearUsageHold: (...args: unknown[]) => clearUsageHoldMock(...args),
    },
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    pumpBoard: (...args: unknown[]) => pumpBoardMock(...args),
}));

const { runWaitingStageNow } = await import(
    "@/(shared)/lib/orchestrator/run-now"
);

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (config === undefined) {
    throw new Error("sample board.yml must parse");
}
const board = {
    id: "b1",
    config,
    stageSettings: {},
} as unknown as Parameters<typeof runWaitingStageNow>[0]["board"];
const OWNER = { userId: "u1", login: "octo" };
const NOW = new Date("2026-11-30T12:00:00.000Z");
const input = (by = OWNER) => ({ board, slug: "search-cards", by, now: NOW });

beforeEach(() => {
    for (const mock of [
        findCardMock,
        findRunMock,
        startNowMock,
        clearUsageHoldMock,
        pumpBoardMock,
    ]) {
        mock.mockReset();
    }
    findCardMock.mockResolvedValue({
        id: "b1__search-cards",
        boardId: "b1",
        activeRunId: "r2",
    });
    findRunMock.mockResolvedValue({
        id: "r2",
        active: true,
        triggeredBy: OWNER,
    });
    startNowMock.mockResolvedValue({ ok: true, queued: false });
});

describe("runWaitingStageNow", () => {
    it("lifts the hold before starting the run, then returns the card", async () => {
        const result = await runWaitingStageNow(input());

        expect(result).toMatchObject({ ok: true });
        expect(clearUsageHoldMock).toHaveBeenCalledWith("u1", NOW);
        expect(clearUsageHoldMock.mock.invocationCallOrder[0]).toBeLessThan(
            startNowMock.mock.invocationCallOrder[0] as number
        );
        expect(startNowMock).toHaveBeenCalledWith(
            expect.objectContaining({
                cardId: "b1__search-cards",
                stageTimeoutMinutes: config.limits.stageTimeoutMinutes,
            })
        );
        expect(pumpBoardMock).not.toHaveBeenCalled();
    });

    it("pumps the board when the run was still queued", async () => {
        startNowMock.mockResolvedValue({ ok: true, queued: true });

        await runWaitingStageNow(input());

        expect(pumpBoardMock).toHaveBeenCalledTimes(1);
    });

    it("refuses another person's run before lifting anyone's hold", async () => {
        const result = await runWaitingStageNow(
            input({ userId: "u2", login: "other" })
        );

        expect(result).toMatchObject({
            ok: false,
            code: "CARD_RUN_NOT_OWNED",
            status: 403,
        });
        expect(clearUsageHoldMock).not.toHaveBeenCalled();
        expect(startNowMock).not.toHaveBeenCalled();
    });

    it("answers CARD_RUN_NOT_ACTIVE for a card without a live run", async () => {
        findCardMock.mockResolvedValue({
            id: "b1__search-cards",
            boardId: "b1",
            activeRunId: null,
        });

        expect(await runWaitingStageNow(input())).toMatchObject({
            ok: false,
            code: "CARD_RUN_NOT_ACTIVE",
            status: 409,
        });
        expect(clearUsageHoldMock).not.toHaveBeenCalled();
    });

    it("answers CARD_NOT_FOUND for a card of another board", async () => {
        findCardMock.mockResolvedValue({
            id: "b1__search-cards",
            boardId: "other",
            activeRunId: "r2",
        });

        expect(await runWaitingStageNow(input())).toMatchObject({
            ok: false,
            code: "CARD_NOT_FOUND",
            status: 404,
        });
    });

    it("passes the refusal of the transaction through", async () => {
        startNowMock.mockResolvedValue({
            ok: false,
            code: "CARD_RUN_NOT_WAITING",
            status: 409,
        });

        expect(await runWaitingStageNow(input())).toMatchObject({
            ok: false,
            code: "CARD_RUN_NOT_WAITING",
        });
        expect(clearUsageHoldMock).toHaveBeenCalledWith("u1", NOW);
        expect(pumpBoardMock).not.toHaveBeenCalled();
    });
});
