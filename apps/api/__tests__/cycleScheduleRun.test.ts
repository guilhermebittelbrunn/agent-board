/** biome-ignore-all lint/style/noMagicNumbers: orders, days and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { beforeEach, describe, expect, it, vi } from "vitest";

const {
    claimMock,
    recordMock,
    disableMock,
    findActiveMock,
    recordCheckMock,
    listMembersMock,
    listCardsMock,
    listCyclesMock,
    createCycleMock,
    notifyMock,
    githubRoleMock,
} = vi.hoisted(() => ({
    claimMock: vi.fn(),
    recordMock: vi.fn(),
    disableMock: vi.fn(),
    findActiveMock: vi.fn(),
    recordCheckMock: vi.fn(),
    listMembersMock: vi.fn(),
    listCardsMock: vi.fn(),
    listCyclesMock: vi.fn(),
    createCycleMock: vi.fn(),
    notifyMock: vi.fn(),
    githubRoleMock: vi.fn(),
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: {
        claimCycleScheduleSlot: claimMock,
        recordCycleScheduleRun: recordMock,
        disableCycleSchedule: disableMock,
    },
}));
vi.mock("@/(shared)/repositories/board-member.repository", () => ({
    boardMemberRepository: {
        findActive: findActiveMock,
        recordCheck: recordCheckMock,
        listByBoard: listMembersMock,
    },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { listByBoard: listCardsMock },
}));
vi.mock("@/(shared)/repositories/cycle.repository", () => ({
    cycleRepository: { listByBoard: listCyclesMock },
}));
vi.mock("@/(shared)/lib/board-notifications", () => ({
    notifyBoardQuietly: notifyMock,
}));
vi.mock("@/(shared)/lib/github/github-client", () => ({
    getGithubClient: () => ({ getCollaboratorRole: githubRoleMock }),
}));
vi.mock("@/(shared)/lib/orchestrator/cycle", () => ({
    createCycle: createCycleMock,
    isCycleCandidate: (candidate: {
        lane: string;
        ready: boolean;
        orphan: boolean;
        activeRunId: string | null;
        cycleId: string | null;
    }) =>
        candidate.lane === "tasks" &&
        candidate.ready &&
        !candidate.orphan &&
        candidate.activeRunId === null &&
        candidate.cycleId === null,
}));

const { runDueCycleSchedule } = await import(
    "@/(shared)/lib/orchestrator/cycle-schedule"
);
const { GithubApiError } = await import("@/(shared)/lib/github/github-errors");

const SLOT = new Date("2026-12-09T01:00:00.000Z");
const NOW = new Date("2026-12-09T01:05:00.000Z");
const OWNER = { userId: "u1", login: "octo", githubId: "7" };

const schedule = (overrides: Record<string, unknown> = {}) => ({
    enabled: true,
    time: "22:00",
    days: [1, 2, 3, 4, 5],
    specCount: 2,
    timeZone: "America/Sao_Paulo",
    options: { until: "pull_request", concurrency: 1, onFailure: "skip" },
    ownerUserId: "u1",
    ownerLogin: "octo",
    armedAt: "2026-12-07T12:00:00.000Z",
    disabledReason: null,
    lastRun: null,
    nextRunAt: null,
    updatedAt: "2026-12-07T12:00:00.000Z",
    ...overrides,
});

const board = (cycleSchedule: unknown = schedule()) =>
    ({
        id: "b1",
        name: "Board",
        config: {},
        repository: {},
        stageSettings: {},
        cycleSchedule,
    }) as unknown as Parameters<typeof runDueCycleSchedule>[0];

const card = (
    slug: string,
    order: number,
    patch: Record<string, unknown> = {}
) => ({
    slug,
    order,
    lane: "tasks",
    movedAt: null,
    ready: true,
    orphan: false,
    activeRunId: null,
    cycleId: null,
    ...patch,
});

const cycle = (patch: Record<string, unknown>) => ({
    origin: "manual",
    status: "running",
    items: [],
    ...patch,
});

beforeEach(() => {
    for (const mock of [
        claimMock,
        recordMock,
        disableMock,
        findActiveMock,
        recordCheckMock,
        listMembersMock,
        listCardsMock,
        listCyclesMock,
        createCycleMock,
        notifyMock,
        githubRoleMock,
    ]) {
        mock.mockReset();
    }
    claimMock.mockResolvedValue({ schedule: schedule(), owner: OWNER });
    findActiveMock.mockResolvedValue({
        id: "m1",
        login: "octo",
        role: "maintainer",
    });
    githubRoleMock.mockResolvedValue("maintain");
    listMembersMock.mockResolvedValue([
        { userId: "u1", role: "maintainer" },
        { userId: "u2", role: "operator" },
        { userId: null, role: "owner" },
    ]);
    listCyclesMock.mockResolvedValue([]);
    listCardsMock.mockResolvedValue([card("a", 0), card("b", 1), card("c", 2)]);
    createCycleMock.mockResolvedValue({
        ok: true,
        cycle: { id: "c1", status: "running" },
    });
});

describe("runDueCycleSchedule", () => {
    it("reads nothing while no slot is due", async () => {
        const early = new Date("2026-12-08T00:30:00.000Z");
        const withLast = board(
            schedule({ lastRun: { slot: SLOT.toISOString() } })
        );

        expect(await runDueCycleSchedule(board(null), NOW)).toBeNull();
        expect(await runDueCycleSchedule(board(), early)).toBeNull();
        expect(await runDueCycleSchedule(withLast, NOW)).toBeNull();
        expect(claimMock).not.toHaveBeenCalled();
    });

    it("does nothing when another clock took the slot", async () => {
        claimMock.mockResolvedValue(null);

        expect(await runDueCycleSchedule(board(), NOW)).toBeNull();
        expect(createCycleMock).not.toHaveBeenCalled();
        expect(recordMock).not.toHaveBeenCalled();
    });

    it("records a slot later than the catch-up window as missed, with no cycle", async () => {
        const late = new Date(SLOT.getTime() + 4 * 3_600_000);

        expect(await runDueCycleSchedule(board(), late)).toBe("missed");
        expect(createCycleMock).not.toHaveBeenCalled();
        expect(recordMock).toHaveBeenCalledWith(
            "b1",
            SLOT,
            { outcome: "missed" },
            late
        );
    });

    it("starts a cycle with the first N ready specs in board order, on the owner's credential", async () => {
        listCardsMock.mockResolvedValue([
            card("d", 5),
            card("busy", 0, { activeRunId: "r1" }),
            card("a", 1),
            card("orphan", 2, { orphan: true }),
            card("queued-manual", 3),
            card("not-ready", 4, { ready: false }),
            card("b", 6),
        ]);
        listCyclesMock.mockResolvedValue([
            cycle({ status: "queued", items: [{ slug: "queued-manual" }] }),
        ]);

        expect(await runDueCycleSchedule(board(), NOW)).toBe("started");

        expect(createCycleMock).toHaveBeenCalledWith(
            expect.objectContaining({
                input: {
                    slugs: ["a", "d"],
                    options: {
                        until: "pull_request",
                        concurrency: 1,
                        onFailure: "skip",
                        requestedExecutor: "auto",
                    },
                },
                by: { userId: "u1", login: "octo" },
                origin: "schedule",
            })
        );
        expect(recordMock).toHaveBeenCalledWith(
            "b1",
            SLOT,
            { outcome: "started", cycleId: "c1" },
            NOW
        );
    });

    it("takes a spec removed from an active cycle, not one of a queued cycle", async () => {
        listCyclesMock.mockResolvedValue([
            cycle({
                items: [
                    { slug: "a", status: "removed" },
                    { slug: "b", status: "running" },
                ],
            }),
            cycle({ status: "queued", items: [{ slug: "c" }] }),
        ]);

        await runDueCycleSchedule(board(), NOW);

        expect(createCycleMock.mock.calls[0]?.[0].input.slugs).toEqual(["a"]);
    });

    it("records queued when the board already runs a manual cycle", async () => {
        listCyclesMock.mockResolvedValue([cycle({ origin: "manual" })]);
        createCycleMock.mockResolvedValue({
            ok: true,
            cycle: { id: "c2", status: "queued" },
        });

        expect(await runDueCycleSchedule(board(), NOW)).toBe("queued");
    });

    it("does not stack a second scheduled cycle", async () => {
        listCyclesMock.mockResolvedValue([
            cycle({ origin: "schedule", status: "paused" }),
        ]);

        expect(await runDueCycleSchedule(board(), NOW)).toBe("previous_active");
        expect(createCycleMock).not.toHaveBeenCalled();
    });

    it("records no_specs without notifying when Tasks has no ready spec", async () => {
        listCardsMock.mockResolvedValue([card("x", 0, { ready: false })]);

        expect(await runDueCycleSchedule(board(), NOW)).toBe("no_specs");
        expect(createCycleMock).not.toHaveBeenCalled();
        expect(notifyMock).not.toHaveBeenCalled();
    });

    it("records the refusal code and notifies the owner when the cycle is refused", async () => {
        createCycleMock.mockResolvedValue({
            ok: false,
            code: "RUN_EXECUTOR_UNAVAILABLE",
            status: 503,
        });

        expect(await runDueCycleSchedule(board(), NOW)).toBe("refused");

        expect(recordMock).toHaveBeenCalledWith(
            "b1",
            SLOT,
            { outcome: "refused", code: "RUN_EXECUTOR_UNAVAILABLE" },
            NOW
        );
        expect(notifyMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                type: "cycle_schedule_failed",
                recipientIds: ["u1"],
                params: expect.objectContaining({ reason: "refused" }),
            })
        );
    });

    it("turns the schedule off and tells the managers when the owner is no longer a member", async () => {
        findActiveMock.mockResolvedValue(null);

        expect(await runDueCycleSchedule(board(), NOW)).toBe("owner_lost");

        expect(disableMock).toHaveBeenCalledWith("b1", "owner_lost", NOW);
        expect(notifyMock).toHaveBeenCalledWith(
            expect.anything(),
            expect.objectContaining({
                recipientIds: ["u1"],
                params: expect.objectContaining({ reason: "owner_lost" }),
            })
        );
        expect(createCycleMock).not.toHaveBeenCalled();
    });

    it("turns the schedule off when the owner's repository role cannot trigger stages", async () => {
        githubRoleMock.mockResolvedValue("read");

        expect(await runDueCycleSchedule(board(), NOW)).toBe("owner_lost");
        expect(disableMock).toHaveBeenCalled();
    });

    it("keeps the schedule on when GitHub fails", async () => {
        githubRoleMock.mockRejectedValue(new GithubApiError("unavailable"));

        expect(await runDueCycleSchedule(board(), NOW)).toBe("refused");

        expect(disableMock).not.toHaveBeenCalled();
        expect(recordMock).toHaveBeenCalledWith(
            "b1",
            SLOT,
            { outcome: "refused", code: "GITHUB_UNAVAILABLE" },
            NOW
        );
    });
});
