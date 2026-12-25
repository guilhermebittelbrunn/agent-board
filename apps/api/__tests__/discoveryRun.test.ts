import { parseBoardConfig, RUNNER_CLAIM_GRACE_MS } from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import { FAKE_RUN_DURATION_MS } from "@/(shared)/lib/orchestrator/fake-executor";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { isoBefore, NOW, runFixture, TEN_MINUTES_MS } from "./runnerFixtures";

const ONE_SECOND_MS = 1000;
const REQUESTED = 3;

const { fake, store, finishDiscoveryMock, finishOnCardMock, fakeExecutor } =
    await vi.hoisted(async () => {
        const { createFakeFirestore } = await import("./fakeFirestore");
        return {
            fake: createFakeFirestore(),
            store: { runs: [] as RunRecord[] },
            finishDiscoveryMock: vi.fn(),
            finishOnCardMock: vi.fn(),
            fakeExecutor: {
                kind: "fake",
                dispatch: vi.fn(),
                cancel: vi.fn(),
                collect: vi.fn(),
            },
        };
    });

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));
vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    onCycleItemSettled: vi.fn(),
}));
vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        listActiveByBoard: () =>
            Promise.resolve(store.runs.filter((run) => run.active)),
        reconcileActiveCount: vi.fn(),
        finishDiscovery: (...args: unknown[]) => finishDiscoveryMock(...args),
        finishOnCard: (...args: unknown[]) => finishOnCardMock(...args),
        promote: () => Promise.resolve([]),
    },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findById: () => Promise.resolve(null) },
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: { appendAgentEvent: vi.fn() },
}));
vi.mock("@/(shared)/lib/backlog-audit/backlog-audit-pull-request", () => ({
    openAuditPullRequest: vi.fn(),
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    ensurePullRequest: vi.fn(),
}));
vi.mock("@/(shared)/lib/orchestrator/executor", () => ({
    getStageExecutor: (kind: string) => (kind === "fake" ? fakeExecutor : null),
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorsForRuns: () => Promise.resolve(new Map()),
    chooseExecutorFor: vi.fn(),
    ownersWaitingForSlot: () => Promise.resolve(new Set()),
}));

const { tick, endRun, completeDiscoveryRun } = await import(
    "@/(shared)/lib/orchestrator/orchestrator"
);
const { FAKE_DISCOVERY_PROPOSALS } = await import(
    "@/(shared)/lib/orchestrator/fake-discovery"
);

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (config === undefined) {
    throw new Error("sample board.yml must parse");
}
const board = {
    id: "b1",
    config,
    repository: { owner: "o", name: "n" },
    stageSettings: {},
} as unknown as Parameters<typeof tick>[0];

const discoveryRun = (overrides: Partial<RunRecord> = {}): RunRecord =>
    runFixture({
        id: "dr1",
        kind: "discovery",
        discoveryId: "d1",
        cardId: "",
        slug: "",
        stageKey: "spec",
        command: "/spec",
        executor: "fake",
        startedAt: isoBefore(FAKE_RUN_DURATION_MS + ONE_SECOND_MS),
        boardId: "b1",
        ...overrides,
    });

const seedDiscovery = (
    id: string,
    extra: Record<string, unknown> = {}
): void => {
    fake.seed(`discovery/${id}`, {
        boardId: "b1",
        status: "running",
        sources: ["code", "backlog", "web"],
        focus: "balanced",
        context: "",
        count: 5,
        requestedBy: { userId: "u1", login: "octo" },
        runId: "dr1",
        activeRunId: "dr1",
        proposals: [],
        createdAt: NOW,
        updatedAt: NOW,
        deletedAt: null,
        ...extra,
    });
};

beforeEach(() => {
    fake.reset();
    store.runs = [];
    for (const mock of [
        finishDiscoveryMock,
        finishOnCardMock,
        fakeExecutor.dispatch,
        fakeExecutor.collect,
    ]) {
        mock.mockReset();
    }
    finishDiscoveryMock.mockResolvedValue({
        ignored: false,
        discoveryId: "d1",
    });
    finishOnCardMock.mockResolvedValue({ ignored: true });
    fakeExecutor.collect.mockResolvedValue([]);
});

describe("completeDiscoveryRun and endRun", () => {
    it("closes a discovery run through finishDiscovery, never through the card", async () => {
        await completeDiscoveryRun({
            board,
            runId: "dr1",
            outcome: "success",
            endReason: "agent",
            summary: "5 propostas enviadas.",
            now: NOW,
        });

        expect(finishDiscoveryMock).toHaveBeenCalledWith(
            expect.objectContaining({
                runId: "dr1",
                summary: "5 propostas enviadas.",
                close: expect.objectContaining({
                    status: "finished",
                    outcome: "success",
                    endReason: "agent",
                }),
            })
        );
        expect(finishOnCardMock).not.toHaveBeenCalled();
    });

    it("answers ignored for a run that already ended", async () => {
        finishDiscoveryMock.mockResolvedValue({ ignored: true });

        expect(
            await completeDiscoveryRun({
                board,
                runId: "dr1",
                outcome: "failed",
                endReason: "timeout",
                summary: null,
                now: NOW,
            })
        ).toEqual({ ignored: true });
    });

    it("picks the discovery close for a discovery run and the card close otherwise", async () => {
        await endRun({
            board,
            run: discoveryRun(),
            outcome: "failed",
            endReason: "timeout",
            now: NOW,
        });
        expect(finishDiscoveryMock).toHaveBeenCalledTimes(1);
        expect(finishOnCardMock).not.toHaveBeenCalled();

        await endRun({
            board,
            run: runFixture(),
            outcome: "failed",
            endReason: "timeout",
            now: NOW,
        });
        expect(finishOnCardMock).toHaveBeenCalledTimes(1);
        expect(finishDiscoveryMock).toHaveBeenCalledTimes(1);
    });
});

describe("tick with a discovery run", () => {
    it("ends with timeout a discovery run past its deadline", async () => {
        store.runs = [
            discoveryRun({
                deadlineAt: isoBefore(ONE_SECOND_MS),
                executor: "local",
                runnerId: "runnerA",
            }),
        ];

        await tick(board, NOW);

        expect(finishDiscoveryMock).toHaveBeenCalledWith(
            expect.objectContaining({
                close: expect.objectContaining({
                    outcome: "failed",
                    endReason: "timeout",
                }),
            })
        );
        expect(finishOnCardMock).not.toHaveBeenCalled();
    });

    it("ends with no_runner a discovery run nobody claimed in time", async () => {
        store.runs = [
            discoveryRun({
                executor: "local",
                startedAt: isoBefore(RUNNER_CLAIM_GRACE_MS + TEN_MINUTES_MS),
            }),
        ];

        await tick(board, NOW);

        expect(finishDiscoveryMock).toHaveBeenCalledWith(
            expect.objectContaining({
                close: expect.objectContaining({ endReason: "no_runner" }),
            })
        );
    });

    it("keeps a discovery run out of the card executor's collect", async () => {
        store.runs = [discoveryRun({ startedAt: isoBefore(1) })];

        await tick(board, NOW);

        expect(fakeExecutor.collect).not.toHaveBeenCalled();
    });
});

describe("the test executor's discovery", () => {
    it("waits for the usual delay before sending anything", async () => {
        seedDiscovery("d1");
        store.runs = [discoveryRun({ startedAt: isoBefore(ONE_SECOND_MS) })];

        await tick(board, NOW);

        expect(fake.documents.get("discovery/d1")?.proposals).toEqual([]);
        expect(finishDiscoveryMock).not.toHaveBeenCalled();
    });

    it("sends proposals up to the requested count and closes with success", async () => {
        seedDiscovery("d1", { count: REQUESTED });
        store.runs = [discoveryRun()];

        await tick(board, NOW);

        const proposals = fake.documents.get("discovery/d1")?.proposals as {
            slug: string;
        }[];
        expect(proposals.map((proposal) => proposal.slug)).toEqual(
            FAKE_DISCOVERY_PROPOSALS.slice(0, REQUESTED).map(
                (proposal) => proposal.slug
            )
        );
        expect(finishDiscoveryMock).toHaveBeenCalledWith(
            expect.objectContaining({
                summary: "3 propostas enviadas.",
                close: expect.objectContaining({ outcome: "success" }),
            })
        );
    });

    it("skips what the board already discarded or accepted", async () => {
        const [first, second] = FAKE_DISCOVERY_PROPOSALS;
        seedDiscovery("d1", { count: REQUESTED });
        seedDiscovery("old", {
            status: "done",
            proposals: [
                {
                    id: "p1",
                    slug: "unrelated-slug",
                    title: first?.title,
                    status: "discarded",
                    discardReason: "fora",
                    evidence: [],
                    proposedAt: NOW,
                },
                {
                    id: "p2",
                    slug: second?.slug,
                    title: "Outro título",
                    status: "accepted",
                    evidence: [],
                    proposedAt: NOW,
                },
            ],
        });
        store.runs = [discoveryRun()];

        await tick(board, NOW);

        const slugs = (
            fake.documents.get("discovery/d1")?.proposals as { slug: string }[]
        ).map((proposal) => proposal.slug);
        expect(slugs).toHaveLength(REQUESTED);
        expect(slugs).not.toContain(first?.slug);
        expect(slugs).not.toContain(second?.slug);
    });

    it("leaves the web evidence out when the discovery did not search the web", async () => {
        seedDiscovery("d1", { count: REQUESTED, sources: ["code"] });
        store.runs = [discoveryRun()];

        await tick(board, NOW);

        const proposals = fake.documents.get("discovery/d1")?.proposals as {
            evidence: { kind: string }[];
        }[];
        expect(proposals).toHaveLength(REQUESTED);
        expect(
            proposals.every((proposal) =>
                proposal.evidence.every((evidence) => evidence.kind !== "web")
            )
        ).toBe(true);
    });
});
