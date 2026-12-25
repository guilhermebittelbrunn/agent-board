/** biome-ignore-all lint/style/noMagicNumbers: statuses and attempts are the fixtures of these cases. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    claimMock,
    finishMock,
    postponeMock,
    listCardsMock,
    cyclesMock,
    syncMock,
    emitMock,
    logMock,
} = vi.hoisted(() => ({
    claimMock: vi.fn(),
    finishMock: vi.fn(),
    postponeMock: vi.fn(),
    listCardsMock: vi.fn(),
    cyclesMock: vi.fn(),
    syncMock: vi.fn(),
    emitMock: vi.fn(),
    logMock: vi.fn(),
}));

vi.mock("@/(shared)/lib/orchestrator/absent-trigger", () => ({
    checkAbsentTrigger: vi.fn(),
}));
vi.mock("@/(shared)/lib/orchestrator/executor-choice", () => ({
    chooseExecutorFor: vi.fn(),
}));
vi.mock("@/(shared)/lib/orchestrator/orchestrator", () => ({
    triggerStage: vi.fn(),
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({
    emitBoardNotifications: emitMock,
}));
vi.mock("@/(shared)/lib/pull-request/pull-request-events", () => ({
    appendBoardUpdate: vi.fn(),
}));
vi.mock("@/(shared)/lib/backlog-sync", () => ({ syncBacklog: syncMock }));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => ({}),
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        claimReleaseQueue: claimMock,
        finishReleaseQueue: finishMock,
        postponeReleaseQueue: postponeMock,
    },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { listByBoard: listCardsMock },
}));
vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: { listByBoard: cyclesMock },
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({ logEvent: logMock }));

const { processReleaseQueue } = await import(
    "@/(shared)/lib/orchestrator/release"
);

const board = { id: "b1", name: "Board", config: { baseBranch: "main" } };
const claim = (attempt = 1) => ({ board, slugs: ["a"], attempt });

const dependency = { reason: "dependency_pending", slug: "a", status: "x" };
const card = (slug: string, patch: Record<string, unknown> = {}) => ({
    id: `b1__${slug}`,
    slug,
    lane: "tasks",
    orphan: false,
    ready: false,
    activeRunId: null,
    cycleId: null,
    blockers: [],
    discard: null,
    pullRequest: null,
    spec: { dependsOn: [] },
    ...patch,
});
const merged = (patch: Record<string, unknown> = {}) =>
    card("a", {
        lane: "done",
        pullRequest: { state: "merged", baseRef: "main" },
        ...patch,
    });
const dependent = (blockers: unknown[] = [dependency]) =>
    card("b", { spec: { dependsOn: ["a"] }, blockers });

const synced = (after: unknown[]) => ({
    ok: true,
    before: [merged(), dependent()],
    cards: after,
    indexSha: "idx",
});

beforeEach(() => {
    for (const mock of [
        claimMock,
        finishMock,
        postponeMock,
        listCardsMock,
        cyclesMock,
        syncMock,
        emitMock,
        logMock,
    ]) {
        mock.mockReset();
    }
    claimMock.mockResolvedValue(claim());
    finishMock.mockResolvedValue(false);
    postponeMock.mockResolvedValue(false);
    cyclesMock.mockResolvedValue([]);
    listCardsMock.mockResolvedValue([merged(), dependent()]);
    syncMock.mockResolvedValue(synced([merged(), dependent([])]));
});

describe("processReleaseQueue", () => {
    it("does nothing when another process holds the queue", async () => {
        claimMock.mockResolvedValue(null);

        await processReleaseQueue("b1");

        expect(listCardsMock).not.toHaveBeenCalled();
    });

    it("syncs, notifies and empties the queue", async () => {
        await processReleaseQueue("b1");

        expect(syncMock).toHaveBeenCalledTimes(1);
        expect(emitMock).toHaveBeenCalledTimes(1);
        expect(finishMock).toHaveBeenCalledWith("b1", ["a"]);
        expect(postponeMock).not.toHaveBeenCalled();
    });

    it.each([
        ["nobody depends on it", [merged(), card("b")]],
        [
            "the base is another branch",
            [
                merged({
                    pullRequest: { state: "merged", baseRef: "release" },
                }),
                dependent(),
            ],
        ],
        [
            "it recorded a discard",
            [merged({ discard: { reason: "x" } }), dependent()],
        ],
        [
            "the delivery was reverted",
            [
                merged({
                    deliveryRevert: { pullRequest: { state: "merged" } },
                }),
                dependent(),
            ],
        ],
    ])("reads no backlog when %s", async (_label, cards) => {
        listCardsMock.mockResolvedValue(cards);

        await processReleaseQueue("b1");

        expect(syncMock).not.toHaveBeenCalled();
        expect(finishMock).toHaveBeenCalled();
    });

    it("waits and retries while the dependent is still blocked", async () => {
        syncMock.mockResolvedValue(synced([merged(), dependent()]));

        await processReleaseQueue("b1");

        expect(postponeMock).toHaveBeenCalledWith(
            "b1",
            ["a"],
            expect.any(Date)
        );
        expect(finishMock).not.toHaveBeenCalled();
    });

    it("gives up on the fourth attempt", async () => {
        claimMock.mockResolvedValue(claim(4));
        syncMock.mockResolvedValue({ ok: false, response: { status: 502 } });

        await processReleaseQueue("b1");

        expect(postponeMock).not.toHaveBeenCalled();
        expect(finishMock).toHaveBeenCalled();
        expect(logMock).toHaveBeenCalledWith(
            "orchestrator",
            "release_gave_up",
            { boardId: "b1" }
        );
    });

    it("stops at once on a refusal that will not change", async () => {
        syncMock.mockResolvedValue({ ok: false, response: { status: 409 } });

        await processReleaseQueue("b1");

        expect(postponeMock).not.toHaveBeenCalled();
        expect(finishMock).toHaveBeenCalled();
    });

    it("does not start a due mark while the backlog cannot be read", async () => {
        listCardsMock.mockResolvedValue([
            merged(),
            card("c", { ready: true, startOnRelease: { userId: "u1" } }),
        ]);
        syncMock.mockResolvedValue({ ok: false, response: { status: 502 } });

        await processReleaseQueue("b1");

        expect(cyclesMock).not.toHaveBeenCalled();
        expect(postponeMock).toHaveBeenCalledTimes(1);
    });

    it("runs again for a delivery that arrived meanwhile", async () => {
        finishMock.mockResolvedValueOnce(true);
        claimMock.mockResolvedValueOnce(claim()).mockResolvedValueOnce(null);

        await processReleaseQueue("b1");

        expect(claimMock).toHaveBeenCalledTimes(2);
    });

    it("never throws", async () => {
        syncMock.mockRejectedValue(new Error("boom"));

        await expect(processReleaseQueue("b1")).resolves.toBeUndefined();
        expect(logMock).toHaveBeenCalledWith(
            "orchestrator",
            "release_failed",
            expect.objectContaining({ boardId: "b1" })
        );
    });
});
