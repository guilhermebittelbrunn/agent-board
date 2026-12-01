import {
    type CardPullRequest,
    MAX_AUTO_CONFLICT_RUNS,
    parseBoardConfig,
} from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";

const { stored, chooseMock, triggerMock, appendMock } = vi.hoisted(() => ({
    stored: { card: null as unknown },
    chooseMock: vi.fn(),
    triggerMock: vi.fn(),
    appendMock: vi.fn(),
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: (...args: unknown[]) => chooseMock(...args),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: (...args: unknown[]) => triggerMock(...args),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-events", () => ({
    appendBoardUpdate: (...args: unknown[]) => appendMock(...args),
    pullRequestEventText: {
        conflictAuto: (number: number, command: string, base: string) =>
            `${number} ${command} ${base}`,
    },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {
        updatePullRequest: (
            _id: string,
            update: (
                current: CardRecord
            ) => { pullRequest?: CardPullRequest } | null
        ) => {
            const current = stored.card as CardRecord;
            const patch = update(current);
            if (patch?.pullRequest !== undefined) {
                stored.card = { ...current, pullRequest: patch.pullRequest };
            }
            return Promise.resolve(stored.card);
        },
    },
}));

const { resolveConflictsAutomatically } = await import(
    "@/(shared)/lib/pull-request/pull-request-conflict"
);

const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
if (!parsed.success) {
    throw new Error("sample board config should parse");
}
const config = parsed.data;
const NOW = new Date("2026-11-30T10:00:00.000Z");
const OCTO = { userId: "u1", login: "octo" };

const board = {
    id: "b1",
    config,
    repository: {
        installationId: 1,
        owner: "agent-board-demo",
        name: "sample-app",
        fullName: "agent-board-demo/sample-app",
        defaultBranch: "main",
        private: false,
    },
    stageSettings: {},
};

const pullRequest = (
    overrides: Partial<CardPullRequest> = {}
): CardPullRequest => ({
    number: 12,
    url: "https://github.com/agent-board-demo/sample-app/pull/12",
    title: "Busca",
    draft: false,
    state: "open",
    headRef: "feat/search-cards",
    baseRef: "main",
    headSha: "sha1",
    commits: 3,
    openedAt: "2026-11-30T09:00:00.000Z",
    openedByBoard: true,
    dispatchAs: OCTO,
    closedAt: null,
    closedByLogin: null,
    nodeId: null,
    mergeability: "conflict",
    behindBy: null,
    checks: [],
    reviews: [],
    commentRunsAt: [],
    unhandledCommentAt: null,
    conflictAttemptSha: null,
    ...overrides,
});

const card = (overrides: Partial<CardRecord> = {}): CardRecord =>
    ({
        id: "b1__search-cards",
        boardId: "b1",
        slug: "search-cards",
        lane: "stage",
        stageKey: "pr",
        state: "idle",
        activeRunId: null,
        cycleId: null,
        pullRequest: pullRequest(),
        ...overrides,
    }) as CardRecord;

beforeEach(() => {
    for (const mock of [chooseMock, triggerMock, appendMock]) {
        mock.mockReset();
    }
    chooseMock.mockResolvedValue({ ok: true, executor: "local" });
    triggerMock.mockImplementation(() =>
        Promise.resolve({ ok: true, card: stored.card, run: { id: "r1" } })
    );
});

async function resolve(current: CardRecord, target = board) {
    stored.card = current;
    return await resolveConflictsAutomatically(target, current, NOW);
}

describe("resolveConflictsAutomatically", () => {
    it("runs the conflict command as the person who opened the pull request and marks the head", async () => {
        expect(await resolve(card())).toBe(true);

        expect(triggerMock).toHaveBeenCalledWith(
            expect.objectContaining({
                slug: "search-cards",
                stageKey: "pr",
                by: OCTO,
                trigger: "pr_conflict",
            })
        );
        expect(
            (stored.card as CardRecord).pullRequest?.conflictAttemptSha
        ).toBe("sha1");
        expect(appendMock).toHaveBeenCalledTimes(1);
    });

    it("counts each automatic run and stops at the daily limit", async () => {
        await resolve(card());
        expect((stored.card as CardRecord).pullRequest?.conflictRunsAt).toEqual(
            [NOW.toISOString()]
        );

        triggerMock.mockClear();
        const HOUR_MS = 3_600_000;
        const recent = Array.from(
            { length: MAX_AUTO_CONFLICT_RUNS },
            (_, index) => index + 1
        ).map((hours) =>
            new Date(NOW.getTime() - hours * HOUR_MS).toISOString()
        );
        expect(
            await resolve(
                card({
                    pullRequest: pullRequest({
                        headSha: "sha9",
                        conflictRunsAt: recent,
                    }),
                })
            )
        ).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("does not run twice on the same head", async () => {
        expect(
            await resolve(
                card({
                    pullRequest: pullRequest({ conflictAttemptSha: "sha1" }),
                })
            )
        ).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("runs again once the head moved", async () => {
        expect(
            await resolve(
                card({
                    pullRequest: pullRequest({
                        headSha: "sha2",
                        conflictAttemptSha: "sha1",
                    }),
                })
            )
        ).toBe(true);
    });

    it("leaves a card with a live run, inside a cycle, or without a conflict alone", async () => {
        for (const current of [
            card({ activeRunId: "r0" }),
            card({ cycleId: "c1" }),
            card({ pullRequest: pullRequest({ mergeability: "clean" }) }),
        ]) {
            expect(await resolve(current)).toBe(false);
        }
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("does nothing when the board turned it off", async () => {
        const off = {
            ...board,
            flowSettings: {
                maxStageRetries: { value: 2, source: "yml" as const, yml: 2 },
                autoResolveConflicts: {
                    value: false,
                    source: "board" as const,
                    yml: true,
                },
            },
        };

        expect(await resolve(card(), off)).toBe(false);
        expect(triggerMock).not.toHaveBeenCalled();
    });

    it("keeps the head unmarked while no runner can take the run, so the next check tries again", async () => {
        chooseMock.mockResolvedValue({ ok: false, refusal: "no_executor" });

        expect(await resolve(card())).toBe(false);
        expect(
            (stored.card as CardRecord).pullRequest?.conflictAttemptSha
        ).toBeNull();
    });
});
