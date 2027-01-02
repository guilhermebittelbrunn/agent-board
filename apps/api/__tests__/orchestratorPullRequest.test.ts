import { type CardPullRequest, parseBoardConfig } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type { TriggerPlan } from "@/(shared)/lib/orchestrator/decide";
import {
    type CardRecord,
    pullRequestDocument,
} from "@/(shared)/mappers/card.mapper";
import {
    createFakeCardRepository,
    type FakeCardRepository,
} from "./fakeCardRepository";

const { cardStore, calls, appendMock, ensureMock, finishMock, findRunMock } =
    vi.hoisted(() => ({
        cardStore: { current: null as FakeCardRepository | null },
        calls: [] as string[],
        appendMock: vi.fn(),
        ensureMock: vi.fn(),
        finishMock: vi.fn(),
        findRunMock: vi.fn(),
    }));

vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: {},
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyStageResult: vi.fn(),
    notifyDiscoveryFinished: vi.fn(),
    notifyCycleFinished: vi.fn(),
    notifyPullRequest: vi.fn(),
}));

vi.mock("@/(shared)/lib/backlog-audit/backlog-audit-pull-request", () => ({
    openAuditPullRequest: vi.fn(),
}));
vi.mock("@/(shared)/repositories/discovery.repository", () => ({
    discoveryRepository: {
        findById: vi.fn(),
        listByBoard: vi.fn(),
        addProposal: vi.fn(),
        updateProposal: vi.fn(),
    },
}));

vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    onCycleItemSettled: vi.fn(),
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: new Proxy(
        {},
        {
            get: (_target, property: string) =>
                (
                    cardStore.current?.repository as unknown as Record<
                        string,
                        unknown
                    >
                )[property],
        }
    ),
}));

vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        enqueueOnCard: async (
            cardId: string,
            plan: (card: CardRecord | null) => TriggerPlan
        ) => {
            const store = cardStore.current as FakeCardRepository;
            const decided = plan(await store.repository.findById(cardId));
            if (!decided.ok) {
                return decided;
            }
            store.documents.set(cardId, {
                ...store.documents.get(cardId),
                ...decided.card,
                activeRunId: "run-new",
            });
            calls.push(`enqueue:${decided.run.command}`);
            return { ok: true, cardId, runId: "run-new" };
        },
        finishOnCard: (...args: unknown[]) => finishMock(...args),
        listActiveByBoard: () => {
            calls.push("pump");
            return Promise.resolve([]);
        },
        findById: (...args: unknown[]) => findRunMock(...args),
    },
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        appendAgentEvent: (...args: unknown[]) => appendMock(...args),
    },
}));

vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    ensurePullRequest: (...args: unknown[]) => {
        calls.push("ensure");
        return ensureMock(...args);
    },
}));

vi.mock("@/(shared)/lib/orchestrator/executor", () => ({
    getStageExecutor: () => null,
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorsForRuns: () => Promise.resolve(new Map()),
    chooseExecutorFor: vi.fn(),
}));

const { completeRun, onPullRequestComment, settlePullRequest, triggerStage } =
    await import("@/(shared)/lib/orchestrator/orchestrator");

const BOARD_ID = "agent-board-demo--sample-app";
const NOW = new Date("2026-11-27T10:00:00.000Z");
const OCTO = { userId: "p-owner", login: "octo" };
const config = (() => {
    const parsed = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid);
    if (!parsed.success) {
        throw new Error("sample config is invalid");
    }
    return parsed.data;
})();
const board = {
    id: BOARD_ID,
    config,
    stageSettings: {},
    repository: {
        installationId: 1,
        owner: "agent-board-demo",
        name: "sample-app",
        fullName: "agent-board-demo/sample-app",
        defaultBranch: "main",
        private: false,
    },
};

const pullRequest = (
    extra: Partial<CardPullRequest> = {}
): CardPullRequest => ({
    number: 12,
    url: "https://github.com/agent-board-demo/sample-app/pull/12",
    title: "Busca",
    draft: true,
    state: "open",
    headRef: "feat/search-cards",
    baseRef: "main",
    headSha: "sha-1",
    commits: 3,
    openedAt: "2026-11-27T09:00:00.000Z",
    openedByBoard: true,
    dispatchAs: OCTO,
    closedAt: null,
    closedByLogin: null,
    nodeId: null,
    mergeability: "unknown",
    behindBy: null,
    checks: [],
    reviews: [],
    commentRunsAt: [],
    unhandledCommentAt: null,
    ...extra,
});

let cards: FakeCardRepository;

const seed = (
    slug: string,
    extra: Record<string, unknown> = {},
    pr: CardPullRequest | null = pullRequest()
) =>
    cards.seed(BOARD_ID, slug, {
        lane: "stage",
        stageKey: "pr",
        state: "idle",
        activeRunId: null,
        pullRequest: pr === null ? null : pullRequestDocument(pr),
        ...extra,
    });

const succeededRun = (stageKey: string) => ({
    id: `run-${stageKey}`,
    stageKey,
    status: "finished",
    outcome: "success",
    endReason: null,
    stoppedByLogin: null,
    finishedAt: NOW.toISOString(),
});

beforeEach(() => {
    cards = createFakeCardRepository();
    cardStore.current = cards;
    calls.length = 0;
    for (const mock of [appendMock, ensureMock, finishMock, findRunMock]) {
        mock.mockReset();
    }
    findRunMock.mockResolvedValue({ id: "run-new" });
    appendMock.mockResolvedValue({ ok: true });
    ensureMock.mockResolvedValue({ ok: true });
});

const pendingDiscard = {
    reason: "Reprovada.",
    stageKey: "develop",
    by: { kind: "person", userId: "p-owner", login: "octo" },
    at: NOW,
    pending: true,
    recorded: null,
};

describe("settlePullRequest", () => {
    it("takes a merged card to Done, moved by the board", async () => {
        const id = seed("search-cards", {}, pullRequest({ state: "merged" }));

        await settlePullRequest(board, id);

        const card = await cards.repository.findById(id);
        expect(card).toMatchObject({ lane: "done", movedByUserId: null });
    });

    it("takes a card closed without merge to the end of Tasks", async () => {
        cards.seed(BOARD_ID, "other", { order: 4 });
        const id = seed("search-cards", {}, pullRequest({ state: "closed" }));

        await settlePullRequest(board, id);

        expect(await cards.repository.findById(id)).toMatchObject({
            lane: "tasks",
            order: 5,
        });
    });

    it("takes a discarding card to Discarded, recorded when the pull request merged", async () => {
        const id = seed(
            "search-cards",
            { discard: pendingDiscard },
            pullRequest({ state: "merged" })
        );

        await settlePullRequest(board, id);

        expect(await cards.repository.findById(id)).toMatchObject({
            lane: "discarded",
            discard: { pending: false, recorded: true },
        });
        expect(appendMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                markdown:
                    "Registro do descarte mergeado; o card foi para Descartados.",
            })
        );
    });

    it("takes a discarding card to Discarded without the record when the pull request closed", async () => {
        const id = seed(
            "search-cards",
            { discard: pendingDiscard },
            pullRequest({ state: "closed" })
        );

        await settlePullRequest(board, id);

        expect(await cards.repository.findById(id)).toMatchObject({
            lane: "discarded",
            discard: { pending: false, recorded: false },
        });
        expect(appendMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                markdown:
                    "PR fechada sem merge: o card foi para Descartados sem o registro.",
            })
        );
    });

    it("waits for a live run", async () => {
        const id = seed(
            "search-cards",
            { activeRunId: "run-1" },
            pullRequest({ state: "merged" })
        );

        await settlePullRequest(board, id);

        expect((await cards.repository.findById(id))?.lane).toBe("stage");
    });
});

describe("onPullRequestComment", () => {
    it("queues /mediate as the person who opened the stage", async () => {
        const id = seed("search-cards");

        await onPullRequestComment(board, id, NOW);

        expect(calls).toContain("enqueue:/mediate");
        const card = await cards.repository.findById(id);
        expect(card?.pullRequest?.commentRunsAt).toEqual([NOW.toISOString()]);
        expect(card?.state).toBe("queued");
    });

    it("keeps the comment waiting while a run is live", async () => {
        const id = seed("search-cards", { activeRunId: "run-1" });

        await onPullRequestComment(board, id, NOW);

        expect(calls).not.toContain("enqueue:/mediate");
        expect(
            (await cards.repository.findById(id))?.pullRequest
                ?.unhandledCommentAt
        ).toBe(NOW.toISOString());
        expect(appendMock).not.toHaveBeenCalled();
    });

    it("leaves no follow-up when the card's live run is a comment run that has not started", async () => {
        const id = seed("search-cards", {
            activeRunId: "run-1",
            activeRun: { id: "run-1", phase: "queued" },
        });
        findRunMock.mockResolvedValue({
            id: "run-1",
            trigger: "pr_comment",
            status: "queued",
        });

        await onPullRequestComment(board, id, NOW);

        expect(findRunMock).toHaveBeenCalledWith("run-1");
        expect(calls).not.toContain("enqueue:/mediate");
        expect(
            (await cards.repository.findById(id))?.pullRequest
                ?.unhandledCommentAt
        ).toBeNull();
    });

    it("keeps the comment waiting when the queued run is not a comment run", async () => {
        const id = seed("search-cards", {
            activeRunId: "run-1",
            activeRun: { id: "run-1", phase: "queued" },
        });
        findRunMock.mockResolvedValue({
            id: "run-1",
            trigger: "drag",
            status: "queued",
        });

        await onPullRequestComment(board, id, NOW);

        expect(
            (await cards.repository.findById(id))?.pullRequest
                ?.unhandledCommentAt
        ).toBe(NOW.toISOString());
    });

    it("keeps the comment waiting for a comment run that already started", async () => {
        const id = seed("search-cards", {
            activeRunId: "run-1",
            activeRun: { id: "run-1", phase: "running" },
        });

        await onPullRequestComment(board, id, NOW);

        expect(findRunMock).not.toHaveBeenCalled();
        expect(
            (await cards.repository.findById(id))?.pullRequest
                ?.unhandledCommentAt
        ).toBe(NOW.toISOString());
    });

    it("writes the limit on the timeline once and keeps the comment waiting", async () => {
        const id = seed(
            "search-cards",
            {},
            pullRequest({
                commentRunsAt: [
                    "2026-11-27T09:10:00.000Z",
                    "2026-11-27T09:20:00.000Z",
                    "2026-11-27T09:30:00.000Z",
                ],
            })
        );

        await onPullRequestComment(board, id, NOW);
        await onPullRequestComment(board, id, NOW);

        expect(calls).not.toContain("enqueue:/mediate");
        expect(appendMock).toHaveBeenCalledTimes(1);
        expect(appendMock.mock.calls[0][1].markdown).toContain(
            "Limite de 3 /mediate por hora"
        );
    });

    it("does nothing when the board turned the comment runs off", async () => {
        const id = seed("search-cards");

        await onPullRequestComment(
            {
                ...board,
                config: {
                    ...config,
                    limits: { ...config.limits, maxPrCommentRunsPerHour: 0 },
                },
            },
            id,
            NOW
        );

        expect(calls).toEqual([]);
        expect(
            (await cards.repository.findById(id))?.pullRequest
                ?.unhandledCommentAt
        ).toBeNull();
    });
});

describe("triggerStage", () => {
    it("opens the pull request when a person sends the card straight to the pull request stage", async () => {
        seed(
            "search-cards",
            { stageKey: "test", lastRun: succeededRun("test") },
            null
        );

        await triggerStage({
            board,
            slug: "search-cards",
            stageKey: "pr",
            by: OCTO,
            now: NOW,
        });

        expect(calls).toEqual(["enqueue:/observe", "ensure", "pump"]);
        expect(ensureMock).toHaveBeenCalledWith(
            expect.objectContaining({ board, dispatchAs: OCTO, now: NOW })
        );
    });

    it("does not open a pull request for a conflict run", async () => {
        seed("search-cards");

        await triggerStage({
            board,
            slug: "search-cards",
            stageKey: "pr",
            by: OCTO,
            trigger: "pr_conflict",
            now: NOW,
        });

        expect(calls).toEqual(["enqueue:/resolve-conflicts", "pump"]);
        expect(ensureMock).not.toHaveBeenCalled();
    });

    it("does not open a pull request for an earlier stage", async () => {
        seed(
            "search-cards",
            { stageKey: "review", lastRun: succeededRun("review") },
            null
        );

        await triggerStage({
            board,
            slug: "search-cards",
            stageKey: "test",
            by: OCTO,
            now: NOW,
        });

        expect(ensureMock).not.toHaveBeenCalled();
    });
});

describe("completeRun", () => {
    it("opens the pull request before the stage command starts, then settles", async () => {
        const id = seed("search-cards", { stageKey: "test" }, null);
        finishMock.mockResolvedValue({
            ignored: false,
            cycle: null,
            cardId: id,
            nextRunId: "run-pr",
            next: {
                id: "run-pr",
                stageKey: "pr",
                trigger: "transition",
                triggeredBy: OCTO,
            },
        });

        await completeRun({
            board,
            runId: "run-test",
            outcome: "success",
            endReason: "agent",
            now: NOW,
        });

        expect(calls).toEqual(["ensure", "pump"]);
        expect(ensureMock).toHaveBeenCalledWith({
            board,
            cardId: id,
            dispatchAs: OCTO,
            now: NOW,
        });
    });

    it("does not open a pull request for the next comment run", async () => {
        const id = seed("search-cards");
        finishMock.mockResolvedValue({
            ignored: false,
            cycle: null,
            cardId: id,
            nextRunId: "run-mediate",
            next: {
                id: "run-mediate",
                stageKey: "pr",
                trigger: "pr_comment",
                triggeredBy: OCTO,
            },
        });

        await completeRun({
            board,
            runId: "run-observe",
            outcome: "success",
            endReason: "agent",
            now: NOW,
        });

        expect(ensureMock).not.toHaveBeenCalled();
    });

    describe("checks report", () => {
        const unfixable = [
            {
                check: "Vercel – app",
                reason: "Limite de builds do plano",
                action: "Esperar a renovação da cota",
            },
        ];
        const closed = (id: string) => ({
            ignored: false,
            cycle: null,
            cardId: id,
            lane: "stage",
            stageKey: "pr",
            retries: 0,
            nextRunId: null,
            next: null,
        });
        const finishChecks = (
            id: string,
            extra: Partial<Parameters<typeof completeRun>[0]>
        ) => {
            finishMock.mockResolvedValue(closed(id));
            return completeRun({
                board,
                runId: "run-checks",
                outcome: "needs_input",
                endReason: "agent",
                trigger: "pr_checks",
                checksReport: { pushed: false, unfixable },
                now: NOW,
                ...extra,
            });
        };

        it("writes what could not be fixed on the timeline of a run that pushed nothing", async () => {
            const id = seed("search-cards");

            await finishChecks(id, {});

            expect(appendMock).toHaveBeenCalledTimes(1);
            const markdown = appendMock.mock.calls[0]?.[1]?.markdown;
            expect(markdown).toContain("Nenhuma falha dos checks da PR #12");
            expect(markdown).toContain("Vercel – app");
            expect(markdown).toContain("Limite de builds do plano");
            expect(markdown).toContain("Esperar a renovação da cota");
        });

        it("links a reported check that matches a head check, escaping brackets in the name", async () => {
            const check = {
                app: "vercel",
                name: "Vercel – app",
                conclusion: "failure",
                headSha: "sha-1",
                at: "2026-11-27T09:00:00.000Z",
            };
            const id = seed(
                "search-cards",
                {},
                pullRequest({
                    checks: [
                        { ...check, url: "https://vercel.com/acme/app/9xYz" },
                        {
                            ...check,
                            app: "lint[1]",
                            name: "lint[1]",
                            url: "https://github.com/acme/app/runs/2",
                        },
                        {
                            ...check,
                            app: "codecov",
                            name: "codecov",
                            url: null,
                        },
                    ],
                })
            );

            await finishChecks(id, {
                checksReport: {
                    pushed: false,
                    unfixable: [
                        { ...unfixable[0], check: "vercel – APP" },
                        { ...unfixable[0], check: "lint[1]" },
                        { ...unfixable[0], check: "codecov" },
                        { ...unfixable[0], check: "unknown" },
                    ],
                },
            });

            const markdown = appendMock.mock.calls[0]?.[1]?.markdown as string;
            expect(markdown).toContain(
                "- **[vercel – APP](<https://vercel.com/acme/app/9xYz>)**"
            );
            expect(markdown).toContain(
                "- **[lint\\[1\\]](<https://github.com/acme/app/runs/2>)**"
            );
            expect(markdown).toContain("- **codecov**");
            expect(markdown).toContain("- **unknown**");
        });

        it("tells the plan that the run found nothing to fix", async () => {
            const id = seed("search-cards");

            await finishChecks(id, {});

            const { plan } = finishMock.mock.calls[0]?.[0] as {
                plan: (...args: unknown[]) => { card: CardRecord };
            };
            const planned = plan(
                {
                    state: "running",
                    reworkLoops: 0,
                    retries: 0,
                    pullRequest: pullRequest({
                        checksAttempts: 1,
                        checksAttemptSha: "sha-1",
                    }),
                },
                { stageKey: "pr", trigger: "pr_checks" },
                null
            );
            expect(planned.card.pullRequest).toMatchObject({
                checksAttempts: 0,
                checksEscalatedSha: "sha-1",
            });
        });

        it.each([
            ["the run pushed", { checksReport: { pushed: true, unfixable } }],
            [
                "the report is empty",
                { checksReport: { pushed: false, unfixable: [] } },
            ],
            ["the run was not a checks run", { trigger: "transition" }],
            ["the run succeeded", { outcome: "success" as const }],
            ["there is no report", { checksReport: undefined }],
        ])("writes nothing to the timeline when %s", async (_name, extra) => {
            const id = seed("search-cards");

            await finishChecks(id, extra);

            expect(appendMock).not.toHaveBeenCalled();
        });

        it("writes nothing when the card has no pull request any more", async () => {
            const id = seed("search-cards", {}, null);

            await finishChecks(id, {});

            expect(appendMock).not.toHaveBeenCalled();
        });
    });

    it("moves a card merged during the run once the run ends", async () => {
        const id = seed("search-cards", {}, pullRequest({ state: "merged" }));
        finishMock.mockResolvedValue({
            ignored: false,
            cycle: null,
            cardId: id,
            nextRunId: null,
            next: null,
        });

        await completeRun({
            board,
            runId: "run-observe",
            outcome: "success",
            endReason: "agent",
            now: NOW,
        });

        expect((await cards.repository.findById(id))?.lane).toBe("done");
    });

    it.each([
        ["closed", "failed"],
        ["merged", "needs_input"],
    ] as const)(
        "keeps a card whose pull request was %s earlier on the stage it runs now",
        async (state, outcome) => {
            const id = seed(
                "search-cards",
                { stageKey: "develop", state: "failed" },
                pullRequest({ state })
            );
            finishMock.mockResolvedValue({
                ignored: false,
                cycle: null,
                cardId: id,
                nextRunId: null,
                next: null,
            });

            await completeRun({
                board,
                runId: "run-develop",
                outcome,
                endReason: "agent",
                now: NOW,
            });

            expect(await cards.repository.findById(id)).toMatchObject({
                lane: "stage",
                stageKey: "develop",
                state: "failed",
            });
        }
    );

    it("never fails because opening the pull request crashed", async () => {
        const id = seed("search-cards", { stageKey: "test" }, null);
        ensureMock.mockRejectedValue(new Error("firestore down"));
        finishMock.mockResolvedValue({
            ignored: false,
            cycle: null,
            cardId: id,
            nextRunId: "run-pr",
            next: {
                id: "run-pr",
                stageKey: "pr",
                trigger: "transition",
                triggeredBy: OCTO,
            },
        });
        vi.spyOn(console, "warn").mockImplementation(() => {
            // logged on purpose
        });

        await expect(
            completeRun({
                board,
                runId: "run-test",
                outcome: "success",
                endReason: "agent",
                now: NOW,
            })
        ).resolves.toEqual({ ignored: false });
    });
});
