/** biome-ignore-all lint/style/noMagicNumbers: HTTP statuses are the expected values of these cases. */
import { parseBoardConfig, SPEC_STAGE_KEY } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type { planTrigger } from "@/(shared)/lib/orchestrator/decide";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";

const { enqueueMock, findCardMock, findRunMock } = vi.hoisted(() => ({
    enqueueMock: vi.fn(),
    findCardMock: vi.fn(),
    findRunMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: {},
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({}));
vi.mock("@/(shared)/lib/backlog-audit/backlog-audit-pull-request", () => ({}));
vi.mock("@/(shared)/lib/card-discard-events", () => ({}));
vi.mock("@/(shared)/lib/card-events", () => ({}));
vi.mock("@/(shared)/lib/card-order", () => ({}));
vi.mock("@/(shared)/lib/discovery/discovery-proposals", () => ({}));
vi.mock("@/(shared)/lib/pull-request/pull-request-events", () => ({}));
vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({}));
vi.mock("@/(shared)/lib/runner/runner-claim", () => ({}));
vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({}));
vi.mock("@/(shared)/lib/orchestrator/executor", () => ({}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findById: (...args: unknown[]) => findCardMock(...args) },
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        enqueueOnCard: (...args: unknown[]) => enqueueMock(...args),
        findById: (...args: unknown[]) => findRunMock(...args),
    },
}));

const { triggerStage } = await import(
    "@/(shared)/lib/orchestrator/orchestrator"
);

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (config === undefined) {
    throw new Error("sample board.yml must parse");
}
const NOW = new Date("2026-12-24T12:00:00.000Z");
const OWNER = { userId: "u1", login: "octo" };
// A paused board keeps the new run queued, so nothing is dispatched after the write.
const board = {
    id: "b1",
    config,
    stageSettings: {},
    dispatchPause: { byLogin: "octo", at: NOW.toISOString() },
} as unknown as Parameters<typeof triggerStage>[0]["board"];

const finishedDraft = {
    id: "b1__search-cards",
    boardId: "b1",
    slug: "search-cards",
    lane: "drafts",
    stageKey: SPEC_STAGE_KEY,
    state: "idle",
    pendingAsk: null,
    activeRunId: null,
    lastRun: {
        id: "run1",
        stageKey: SPEC_STAGE_KEY,
        status: "finished",
        outcome: "success",
    },
    branch: "feat/search-cards",
    discard: null,
    pullRequest: null,
} as unknown as CardRecord;

const trigger = (feedback?: string | null) =>
    triggerStage({
        board,
        slug: "search-cards",
        stageKey: SPEC_STAGE_KEY,
        by: OWNER,
        feedback,
        now: NOW,
    });

beforeEach(() => {
    enqueueMock
        .mockReset()
        .mockImplementation(
            (
                cardId: string,
                plan: (card: CardRecord) => ReturnType<typeof planTrigger>
            ) => {
                const decided = plan(finishedDraft);
                return Promise.resolve(
                    decided.ok ? { ok: true, cardId, runId: "run2" } : decided
                );
            }
        );
    findCardMock.mockReset().mockResolvedValue(finishedDraft);
    findRunMock.mockReset().mockResolvedValue({ id: "run2" });
});

describe("triggerStage on a finished spec draft", () => {
    it("starts another round with the request and records it on the run", async () => {
        const result = await trigger("drop item 3");

        expect(result).toMatchObject({ ok: true, run: { id: "run2" } });
        expect(enqueueMock.mock.calls[0]?.[2]).toEqual({
            markdown: "drop item 3",
            author: { kind: "person", ...OWNER },
            attachments: [],
        });
    });

    it.each([undefined, null, ""])(
        "refuses the round without a request (%j)",
        async (feedback) => {
            expect(await trigger(feedback)).toEqual({
                ok: false,
                code: "CARD_DRAFT_FEEDBACK_REQUIRED",
                status: 422,
            });
            expect(findRunMock).not.toHaveBeenCalled();
        }
    );
});
