import { afterEach, describe, expect, it, vi } from "vitest";

const { readMock, planMock, listMock, applyMock, recordMock } = vi.hoisted(
    () => ({
        readMock: vi.fn(),
        planMock: vi.fn(),
        listMock: vi.fn(),
        applyMock: vi.fn(),
        recordMock: vi.fn(),
    })
);

vi.mock("@/(shared)/lib/backlog-read", () => ({
    BACKLOG_SYNC_MAX_FILES: 200,
    readBacklog: readMock,
}));
vi.mock("@/(shared)/lib/card-sync", () => ({ planBacklogSync: planMock }));
vi.mock("@repo/kanban-contract", () => ({
    backlogSuspects: () => ({ suspects: [], total: 0 }),
}));
vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: { recordBacklogSync: recordMock },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: { listByBoard: listMock, applySync: applyMock },
}));

const { syncBacklog } = await import("@/(shared)/lib/backlog-sync");

afterEach(() => {
    vi.useRealTimers();
});

describe("syncBacklog", () => {
    it("stamps the writes with the time GitHub finished answering", async () => {
        const askedAt = new Date("2026-12-24T12:00:00.000Z");
        const answeredAt = new Date("2026-12-24T12:02:00.000Z");
        vi.useFakeTimers({ now: askedAt });
        readMock.mockImplementation(() => {
            vi.setSystemTime(answeredAt);
            return Promise.resolve({
                ok: true,
                specs: [],
                skipped: [],
                index: { path: "specs/BACKLOG.md", sha: "s", ref: "main" },
            });
        });
        listMock.mockResolvedValue([]);
        planMock.mockReturnValue({
            writes: [],
            skipped: [],
            summary: {},
            specCount: 0,
        });

        await syncBacklog(
            {} as Parameters<typeof syncBacklog>[0],
            { id: "b1", config: {} } as Parameters<typeof syncBacklog>[1]
        );

        expect(planMock.mock.calls[0]?.[0].now).toEqual(answeredAt);
        expect(recordMock.mock.calls[0]?.[1].syncedAt).toEqual(answeredAt);
    });
});
