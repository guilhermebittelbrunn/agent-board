import {
    parseBoardConfig,
    RUN_HEARTBEAT_LOST_MS,
    RUNNER_CLAIM_GRACE_MS,
} from "@repo/kanban-contract";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SAMPLE_BOARD_CONFIGS } from "@/(shared)/lib/github/github-sample-repositories";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import {
    isoBefore,
    NOW,
    RECENT_MS,
    runFixture,
    TEN_MINUTES_MS,
} from "./runnerFixtures";

const {
    store,
    fake,
    local,
    cloud,
    executorsMock,
    listActiveMock,
    reconcileMock,
    waitingOwnersMock,
    setSessionUrlMock,
    storedBoard,
} = vi.hoisted(() => ({
    waitingOwnersMock: vi.fn(),
    storedBoard: { dispatchPause: null as unknown },
    setSessionUrlMock: vi.fn(),
    cloud: { kind: "cloud", dispatch: vi.fn(), cancel: vi.fn() },
    listActiveMock: vi.fn(),
    reconcileMock: vi.fn(),
    store: {
        runs: [] as RunRecord[],
        closed: [] as { id: string; endReason: string }[],
    },
    fake: {
        kind: "fake",
        dispatch: vi.fn(),
        cancel: vi.fn(),
        collect: vi.fn(),
    },
    local: { kind: "local", dispatch: vi.fn(), cancel: vi.fn() },
    executorsMock: vi.fn(),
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

vi.mock("@/(shared)/repositories/run.repository", () => ({
    runRepository: {
        listActiveByBoard: (...args: unknown[]) => {
            listActiveMock(...args);
            return Promise.resolve(store.runs.filter((run) => run.active));
        },
        reconcileActiveCount: (...args: unknown[]) => reconcileMock(...args),
        setSessionUrl: (...args: unknown[]) => setSessionUrlMock(...args),
        finishOnCard: (input: {
            runId: string;
            close: { endReason: string };
        }) => {
            const run = store.runs.find(
                (candidate) => candidate.id === input.runId
            );
            if (!run?.active) {
                return Promise.resolve({ ignored: true });
            }
            run.active = false;
            store.closed.push({ id: run.id, endReason: input.close.endReason });
            return Promise.resolve({
                ignored: false,
                cardId: run.cardId,
                nextRunId: null,
                next: null,
                cycle: null,
            });
        },
        promote: (input: {
            pick: (
                runs: RunRecord[],
                stored: unknown,
                held: { pausedCycleId: string | null }
            ) => RunRecord[];
            executorFor: (run: RunRecord) => RunRecord["executor"];
        }) => {
            const picked = new Set(
                input
                    .pick(
                        store.runs.filter((run) => run.active),
                        {
                            stageSettings: {},
                            dispatchPause: storedBoard.dispatchPause,
                        },
                        { pausedCycleId: null }
                    )
                    .map((run) => run.id)
            );
            const started = store.runs
                .filter((run) => picked.has(run.id))
                .map((run) => {
                    run.status = "running";
                    run.executor = input.executorFor(run);
                    run.startedAt = NOW.toISOString();
                    return { ...run };
                });
            return Promise.resolve(started);
        },
    },
}));

vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { findById: () => Promise.resolve(null) },
}));

vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: { appendAgentEvent: vi.fn() },
}));

vi.mock("@/(shared)/lib/pull-request/pull-request-open", () => ({
    ensurePullRequest: vi.fn(),
}));

vi.mock("@/(shared)/lib/orchestrator/executor", () => ({
    getStageExecutor: (kind: string) =>
        ({ fake, local, cloud })[kind as "fake" | "local" | "cloud"] ?? null,
}));

vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    executorsForRuns: (...args: unknown[]) => executorsMock(...args),
    chooseExecutorFor: vi.fn(),
    ownersWaitingForSlot: (...args: unknown[]) => waitingOwnersMock(...args),
}));

const { pumpBoard, tick } = await import(
    "@/(shared)/lib/orchestrator/orchestrator"
);

const config = parseBoardConfig(SAMPLE_BOARD_CONFIGS.valid).data;
if (config === undefined) {
    throw new Error("sample board.yml must parse");
}
const board = {
    id: "agent-board-demo--sample-app",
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
} as unknown as Parameters<typeof tick>[0];

beforeEach(() => {
    storedBoard.dispatchPause = null;
    store.runs = [];
    store.closed = [];
    for (const mock of [
        fake.dispatch,
        fake.collect,
        local.dispatch,
        cloud.dispatch,
        setSessionUrlMock,
        executorsMock,
        listActiveMock,
        reconcileMock,
        waitingOwnersMock,
    ]) {
        mock.mockReset();
    }
    fake.collect.mockResolvedValue([]);
    waitingOwnersMock.mockResolvedValue(new Set());
    local.dispatch.mockResolvedValue({ ok: true, sessionUrl: null });
    fake.dispatch.mockResolvedValue({ ok: true, sessionUrl: null });
});

describe("tick with local and fake runs", () => {
    it("never hands a local run to the fake executor's collect", async () => {
        store.runs = [
            runFixture({ id: "local", executor: "local" }),
            runFixture({ id: "fake", executor: "fake" }),
        ];

        await tick(board, NOW);

        expect(fake.collect).toHaveBeenCalledTimes(1);
        const [views] = fake.collect.mock.calls[0] as [{ runId: string }[]];
        expect(views.map((view) => view.runId)).toEqual(["fake"]);
        expect(store.closed).toEqual([]);
    });

    it("ends with no_runner a local run nobody claimed within the claim window", async () => {
        store.runs = [
            runFixture({
                id: "late",
                startedAt: isoBefore(RUNNER_CLAIM_GRACE_MS),
            }),
            runFixture({
                id: "claimed",
                startedAt: isoBefore(TEN_MINUTES_MS),
                runnerId: "runnerA",
            }),
        ];

        await tick(board, NOW);

        expect(store.closed).toEqual([{ id: "late", endReason: "no_runner" }]);
    });

    it("keeps a late run waiting while its owner's runners are online and full, and ends it once they are gone", async () => {
        store.runs = [
            runFixture({
                id: "waiting",
                startedAt: isoBefore(TEN_MINUTES_MS),
            }),
        ];
        waitingOwnersMock.mockResolvedValue(new Set(["u1:card"]));

        await tick(board, NOW);
        expect(store.closed).toEqual([]);

        waitingOwnersMock.mockResolvedValue(new Set());
        await tick(board, NOW);
        expect(store.closed).toEqual([
            { id: "waiting", endReason: "no_runner" },
        ]);
    });

    it("keeps a late continuation waiting while its own runner is online and full", async () => {
        const continued = () =>
            runFixture({
                id: "continued",
                startedAt: isoBefore(TEN_MINUTES_MS),
                continuation: {
                    fromRunId: "prev",
                    runnerId: "runnerA",
                    sessionId: "sess-1",
                    worktreeId: "prev",
                    number: 1,
                    runnerName: "laptop",
                    reason: "turn_limit",
                },
            });

        store.runs = [continued()];
        waitingOwnersMock.mockResolvedValue(new Set(["u1:card"]));
        await tick(board, NOW);
        expect(store.closed).toEqual([
            { id: "continued", endReason: "no_runner" },
        ]);

        store.closed = [];
        store.runs = [continued()];
        waitingOwnersMock.mockResolvedValue(new Set(["runner:runnerA"]));
        await tick(board, NOW);
        expect(store.closed).toEqual([]);

        waitingOwnersMock.mockResolvedValue(new Set());
        await tick(board, NOW);
        expect(store.closed).toEqual([
            { id: "continued", endReason: "no_runner" },
        ]);
    });

    it("ends with runner_lost only the claimed run whose runner went silent", async () => {
        const claimed = {
            startedAt: isoBefore(TEN_MINUTES_MS),
            runnerId: "runnerA",
            claimedAt: isoBefore(TEN_MINUTES_MS),
            updatedAt: isoBefore(TEN_MINUTES_MS),
        };
        store.runs = [
            runFixture({
                ...claimed,
                id: "silent",
                lastHeartbeatAt: isoBefore(RUN_HEARTBEAT_LOST_MS + 1),
            }),
            runFixture({
                ...claimed,
                id: "alive",
                lastHeartbeatAt: isoBefore(RECENT_MS),
            }),
        ];

        await tick(board, NOW);

        expect(store.closed).toEqual([
            { id: "silent", endReason: "runner_lost" },
        ]);
    });

    it("answers the live runs it read minus the ones it closed", async () => {
        const claimed = {
            runnerId: "runnerA",
            claimedAt: isoBefore(TEN_MINUTES_MS),
            updatedAt: isoBefore(TEN_MINUTES_MS),
        };
        store.runs = [
            runFixture({
                ...claimed,
                id: "silent",
                lastHeartbeatAt: isoBefore(RUN_HEARTBEAT_LOST_MS + 1),
            }),
            runFixture({
                ...claimed,
                id: "late",
                deadlineAt: isoBefore(1),
                lastHeartbeatAt: isoBefore(RECENT_MS),
            }),
            runFixture({
                ...claimed,
                id: "alive",
                lastHeartbeatAt: isoBefore(RECENT_MS),
            }),
        ];

        const live = await tick(board, NOW);

        expect(live.map((run) => run.id)).toEqual(["alive"]);
    });

    it("closes a silent run past its deadline once, as a timeout", async () => {
        store.runs = [
            runFixture({
                id: "both",
                startedAt: isoBefore(TEN_MINUTES_MS),
                deadlineAt: isoBefore(1),
                runnerId: "runnerA",
                claimedAt: isoBefore(TEN_MINUTES_MS),
                lastHeartbeatAt: isoBefore(TEN_MINUTES_MS),
            }),
        ];

        await tick(board, NOW);

        expect(store.closed).toEqual([{ id: "both", endReason: "timeout" }]);
    });
});

describe("promotion picks the executor of whoever triggered", () => {
    it("ends with no_runner a queued run whose person has no executor", async () => {
        store.runs = [
            runFixture({
                id: "q",
                status: "queued",
                executor: null,
                startedAt: null,
            }),
        ];
        executorsMock.mockResolvedValue(
            new Map([["q", { ok: false, refusal: "no_executor" }]])
        );

        await tick(board, NOW);

        expect(executorsMock).toHaveBeenCalledWith(
            [expect.objectContaining({ id: "q" })],
            board.config,
            NOW,
            board.id
        );
        expect(store.closed).toEqual([{ id: "q", endReason: "no_runner" }]);
        expect(local.dispatch).not.toHaveBeenCalled();
    });

    it.each([
        ["local", "no_runner"],
        ["cloud", "no_credential"],
    ] as const)(
        "ends a run that asked for %s and lost it with %s",
        async (requestedExecutor, endReason) => {
            store.runs = [
                runFixture({
                    id: "q",
                    status: "queued",
                    executor: null,
                    startedAt: null,
                    requestedExecutor,
                }),
            ];
            executorsMock.mockResolvedValue(
                new Map([["q", { ok: false, refusal: "choice_unavailable" }]])
            );

            await tick(board, NOW);

            expect(store.closed).toEqual([{ id: "q", endReason }]);
        }
    );

    it("ends with no_credential a queued run whose stage nothing of the person serves", async () => {
        store.runs = [
            runFixture({
                id: "q",
                status: "queued",
                executor: null,
                startedAt: null,
            }),
        ];
        executorsMock.mockResolvedValue(
            new Map([["q", { ok: false, refusal: "stage_not_served" }]])
        );

        await tick(board, NOW);

        expect(store.closed).toEqual([{ id: "q", endReason: "no_credential" }]);
        expect(local.dispatch).not.toHaveBeenCalled();
    });

    it("ends with runner_outdated a run only an older runner of the person could take", async () => {
        store.runs = [
            runFixture({
                id: "q",
                status: "queued",
                executor: null,
                startedAt: null,
            }),
        ];
        executorsMock.mockResolvedValue(
            new Map([["q", { ok: false, refusal: "runner_outdated" }]])
        );

        await tick(board, NOW);

        expect(store.closed).toEqual([
            { id: "q", endReason: "runner_outdated" },
        ]);
        expect(local.dispatch).not.toHaveBeenCalled();
    });

    it("leaves queued a run that was queued after the pump read the board", async () => {
        store.runs = [
            runFixture({
                id: "q",
                status: "queued",
                executor: null,
                startedAt: null,
            }),
        ];
        executorsMock.mockImplementation(() => {
            store.runs.push(
                runFixture({
                    id: "late",
                    cardId: "other-card",
                    status: "queued",
                    executor: null,
                    startedAt: null,
                })
            );
            return Promise.resolve(
                new Map([["q", { ok: true, executor: "local" }]])
            );
        });

        await tick(board, NOW);

        const late = store.runs.find((run) => run.id === "late");
        expect(late).toMatchObject({ status: "queued", active: true });
        expect(store.closed).toEqual([]);
        expect(local.dispatch).toHaveBeenCalledTimes(1);
        expect(local.dispatch).toHaveBeenCalledWith(
            expect.objectContaining({ runId: "q" })
        );
    });

    it("dispatches to the local executor for a person with a runner online", async () => {
        store.runs = [
            runFixture({
                id: "q",
                status: "queued",
                executor: null,
                startedAt: null,
            }),
            runFixture({
                id: "q2",
                status: "queued",
                executor: null,
                startedAt: null,
                triggeredBy: { userId: "u2", login: "other" },
            }),
        ];
        executorsMock.mockResolvedValue(
            new Map([
                ["q", { ok: true, executor: "local" }],
                ["q2", { ok: true, executor: "fake" }],
            ])
        );

        await tick(board, NOW);

        expect(store.runs.map((run) => run.executor)).toEqual([
            "local",
            "fake",
        ]);
        expect(local.dispatch).toHaveBeenCalledWith(
            expect.objectContaining({ runId: "q" })
        );
        expect(fake.dispatch).toHaveBeenCalledWith(
            expect.objectContaining({ runId: "q2" })
        );
        expect(store.closed).toEqual([]);
    });
});

describe("dispatch of a cloud run", () => {
    const queuedCloudRun = () => [
        runFixture({
            id: "q",
            status: "queued",
            executor: null,
            startedAt: null,
        }),
    ];

    beforeEach(() => {
        executorsMock.mockResolvedValue(
            new Map([["q", { ok: true, executor: "cloud" }]])
        );
    });

    it("keeps the session url on the run and leaves it running", async () => {
        store.runs = queuedCloudRun();
        cloud.dispatch.mockResolvedValue({
            ok: true,
            sessionUrl: "https://claude.ai/code/session_1",
        });

        await tick(board, NOW);

        expect(setSessionUrlMock).toHaveBeenCalledWith(
            "q",
            "https://claude.ai/code/session_1"
        );
        expect(store.closed).toEqual([]);
    });

    it("does not write a session url the executor did not return", async () => {
        store.runs = queuedCloudRun();
        cloud.dispatch.mockResolvedValue({ ok: true, sessionUrl: null });

        await tick(board, NOW);

        expect(setSessionUrlMock).not.toHaveBeenCalled();
        expect(store.closed).toEqual([]);
    });

    it.each(["cloud_unauthorized", "cloud_rate_limited"] as const)(
        "ends the run with the %s the executor reports",
        async (endReason) => {
            store.runs = queuedCloudRun();
            cloud.dispatch.mockResolvedValue({
                ok: false,
                reason: "x",
                endReason,
            });

            await tick(board, NOW);

            expect(store.closed).toEqual([{ id: "q", endReason }]);
        }
    );

    it("ends as dispatch_failed when the executor gives no reason or throws", async () => {
        store.runs = queuedCloudRun();
        cloud.dispatch.mockResolvedValueOnce({ ok: false, reason: "x" });
        await tick(board, NOW);
        expect(store.closed).toEqual([
            { id: "q", endReason: "dispatch_failed" },
        ]);

        store.runs = queuedCloudRun();
        store.closed = [];
        cloud.dispatch.mockRejectedValueOnce(new Error("boom"));
        await tick(board, NOW);
        expect(store.closed).toEqual([
            { id: "q", endReason: "dispatch_failed" },
        ]);
    });
});

describe("tick with the board counters", () => {
    it("does not query the runs of a board with no live run", async () => {
        store.runs = [runFixture({ id: "stale" })];

        await tick(board, NOW, {
            revision: 3,
            activeRunCount: 0,
            pullRequestCheckedAt: null,
            clockMovedAt: null,
            releaseQueue: null,
        });

        expect(listActiveMock).not.toHaveBeenCalled();
        expect(reconcileMock).not.toHaveBeenCalled();
    });

    it("queries the runs when the board has live runs, and leaves a matching count alone", async () => {
        store.runs = [runFixture({ id: "live" })];

        await tick(board, NOW, {
            revision: 3,
            activeRunCount: 1,
            pullRequestCheckedAt: null,
            clockMovedAt: null,
            releaseQueue: null,
        });

        expect(listActiveMock).toHaveBeenCalledTimes(1);
        expect(reconcileMock).not.toHaveBeenCalled();
    });

    it("queries the runs of a board written before the count, and writes it back", async () => {
        store.runs = [];

        await tick(board, NOW, {
            revision: null,
            activeRunCount: null,
            pullRequestCheckedAt: null,
            clockMovedAt: null,
            releaseQueue: null,
        });

        expect(listActiveMock).toHaveBeenCalledTimes(1);
        expect(reconcileMock).toHaveBeenCalledWith(board.id);
    });

    it("writes back a count that disagrees with the runs read", async () => {
        store.runs = [runFixture({ id: "a" }), runFixture({ id: "b" })];

        await tick(board, NOW, {
            revision: 7,
            activeRunCount: 1,
            pullRequestCheckedAt: null,
            clockMovedAt: null,
            releaseQueue: null,
        });

        expect(reconcileMock).toHaveBeenCalledWith(board.id);
    });

    it("keeps querying when called without the counters", async () => {
        await tick(board, NOW);

        expect(listActiveMock).toHaveBeenCalledTimes(1);
        expect(reconcileMock).not.toHaveBeenCalled();
    });
});

describe("pumpBoard with a paused board", () => {
    const queuedRun = () =>
        runFixture({
            id: "q",
            status: "queued",
            executor: null,
            startedAt: null,
        });
    const pause = {
        pausedAt: NOW.toISOString(),
        pausedBy: { userId: "u1", login: "octo" },
    };

    it("reads no runs and picks no executor when the board it was given is paused", async () => {
        store.runs = [queuedRun()];

        await pumpBoard({ ...board, dispatchPause: pause }, NOW);

        expect(listActiveMock).not.toHaveBeenCalled();
        expect(executorsMock).not.toHaveBeenCalled();
        expect(store.runs[0]?.status).toBe("queued");
    });

    it("starts nothing when the board it was given is stale but the stored one is paused", async () => {
        store.runs = [queuedRun()];
        storedBoard.dispatchPause = pause;
        executorsMock.mockResolvedValue(
            new Map([["q", { ok: true, executor: "local" }]])
        );

        await pumpBoard(board, NOW);

        expect(executorsMock).toHaveBeenCalledTimes(1);
        expect(store.runs[0]?.status).toBe("queued");
        expect(local.dispatch).not.toHaveBeenCalled();
    });

    it("starts the queued run once the stored board is not paused", async () => {
        store.runs = [queuedRun()];
        executorsMock.mockResolvedValue(
            new Map([["q", { ok: true, executor: "local" }]])
        );

        await pumpBoard(board, NOW);

        expect(store.runs[0]?.status).toBe("running");
        expect(local.dispatch).toHaveBeenCalledTimes(1);
    });
});
