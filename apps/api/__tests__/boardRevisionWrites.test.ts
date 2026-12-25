import { FieldValue } from "firebase-admin/firestore";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NewRun } from "@/(shared)/mappers/run.mapper";
import type { FakeWrite } from "./fakeFirestore";

const { fake } = await vi.hoisted(async () => {
    const { createFakeFirestore } = await import("./fakeFirestore");
    return { fake: createFakeFirestore() };
});

vi.mock("@/(shared)/infra/database", () => ({ default: fake.db }));
vi.mock("server-only", () => ({}));

const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);
const { boardRepository } = await import(
    "@/(shared)/repositories/board.repository"
);
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);
const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);

const BOARD_ID = "b1";
const BOARD_PATH = `board/${BOARD_ID}`;
const AT = new Date("2026-11-29T20:00:00.000Z");

const cardPath = (slug: string) => `card/${BOARD_ID}__${slug}`;

function seedCard(slug: string, extra: Record<string, unknown> = {}) {
    fake.seed(cardPath(slug), {
        boardId: BOARD_ID,
        slug,
        title: slug,
        lane: "tasks",
        stageKey: null,
        state: "idle",
        activeRunId: null,
        cycleId: null,
        pendingAsk: null,
        createdAt: AT,
        updatedAt: AT,
        deletedAt: null,
        ...extra,
    });
}

const boardWrites = (): FakeWrite[] =>
    fake.writes.filter((write) => write.path === BOARD_PATH);

const revised = (write: FakeWrite | undefined) =>
    write?.data.revision instanceof FieldValue &&
    write.data.revision.isEqual(FieldValue.increment(1));

const activeRunDelta = (write: FakeWrite | undefined): number => {
    const value = write?.data.activeRunCount;
    for (const delta of [-1, 1]) {
        if (
            value instanceof FieldValue &&
            value.isEqual(FieldValue.increment(delta))
        ) {
            return delta;
        }
    }
    return 0;
};

beforeEach(() => {
    fake.reset();
    fake.seed(BOARD_PATH, { name: "board" });
});

describe("card writes move the board revision in the same commit", () => {
    it("revises on a move, merged so a card write never fails on the counter", async () => {
        seedCard("a");

        await cardRepository.move(`${BOARD_ID}__a`, {
            lane: "done",
            movedByUserId: "u1",
        });

        const [board] = boardWrites();
        expect(revised(board)).toBe(true);
        expect(board).toMatchObject({ via: "transaction", merge: true });
    });

    it("does not revise a refused move", async () => {
        seedCard("a", { activeRunId: "r1" });

        await cardRepository.move(`${BOARD_ID}__a`, {
            lane: "done",
            movedByUserId: "u1",
        });

        expect(boardWrites()).toEqual([]);
    });

    it("revises a discarded draft, whose deletedAt also moves updatedAt", async () => {
        seedCard("draft", { lane: "drafts" });

        await cardRepository.discardDraft(`${BOARD_ID}__draft`, AT);

        expect(revised(boardWrites()[0])).toBe(true);
        expect(fake.documents.get(cardPath("draft"))).toMatchObject({
            deletedAt: AT,
            updatedAt: AT,
        });
    });

    it("revises once per sync batch and once per relocation applied", async () => {
        seedCard("tasks-card");

        await cardRepository.applySync(BOARD_ID, [
            {
                kind: "create",
                id: `${BOARD_ID}__new-a`,
                document: { boardId: BOARD_ID, slug: "new-a" },
            },
            {
                kind: "create",
                id: `${BOARD_ID}__new-b`,
                document: { boardId: BOARD_ID, slug: "new-b" },
            },
            {
                kind: "relocate",
                id: `${BOARD_ID}__tasks-card`,
                expectedLane: "tasks",
                patch: { lane: "done", doneBySync: true, updatedAt: AT },
            },
        ]);

        const writes = boardWrites();
        expect(writes.map((write) => write.via)).toEqual([
            "batch",
            "transaction",
        ]);
        expect(writes.every(revised)).toBe(true);
    });

    it("writes nothing to the board for an empty sync", async () => {
        await cardRepository.applySync(BOARD_ID, []);

        expect(boardWrites()).toEqual([]);
    });

    it("revises once per reorder batch", async () => {
        seedCard("a");
        seedCard("b");

        await cardRepository.reorder(BOARD_ID, ["b", "a"]);

        expect(boardWrites()).toHaveLength(1);
    });
});

describe("agent events", () => {
    const update = {
        boardId: BOARD_ID,
        cardId: `${BOARD_ID}__a`,
        stageKey: "analyze",
        lane: "stage" as const,
        type: "update" as const,
        author: { kind: "agent" as const, name: "planejador-tarefa" },
        markdown: "progress",
        runId: "r1",
        cycleId: null,
    };

    it("moves the card's updatedAt and the revision on a plain update", async () => {
        seedCard("a", { activeRunId: "r1" });

        const result = await cardEventRepository.appendAgentEvent(
            { id: `${BOARD_ID}__a` },
            update
        );

        expect(result.ok).toBe(true);
        expect(
            (fake.documents.get(cardPath("a"))?.updatedAt as Date).getTime()
        ).toBeGreaterThan(AT.getTime());
        expect(fake.documents.get(cardPath("a"))?.pendingAsk).toBeNull();
        expect(revised(boardWrites()[0])).toBe(true);
    });

    it("still refuses a question from a run the card no longer runs, writing nothing", async () => {
        seedCard("a", { activeRunId: "r2" });

        const result = await cardEventRepository.appendAgentEvent(
            { id: `${BOARD_ID}__a` },
            {
                ...update,
                type: "question",
                questions: [],
            }
        );

        expect(result).toEqual({ ok: false, code: "AGENT_RUN_CLOSED" });
        expect(fake.writes).toEqual([]);
    });
});

describe("live run count", () => {
    const plan = () => ({
        ok: true as const,
        run: {
            boardId: BOARD_ID,
            cardId: `${BOARD_ID}__a`,
            active: true,
            status: "queued",
        } as unknown as NewRun,
        card: { state: "queued", updatedAt: AT },
    });

    it("counts one more live run on a trigger", async () => {
        seedCard("a");

        await runRepository.enqueueOnCard(`${BOARD_ID}__a`, () => plan());

        const [board] = boardWrites();
        expect(revised(board)).toBe(true);
        expect(activeRunDelta(board)).toBe(1);
    });

    it("counts one less on a stop of a live run, and none for a run already closed", async () => {
        seedCard("a", { activeRunId: "r1", stageKey: "analyze" });
        fake.seed("run/r1", { boardId: BOARD_ID, active: true });

        await runRepository.stopOnCard(
            `${BOARD_ID}__a`,
            { userId: "u1", login: "octo" },
            AT
        );
        expect(activeRunDelta(boardWrites()[0])).toBe(-1);

        fake.writes.length = 0;
        seedCard("b", { activeRunId: "r2", stageKey: "analyze" });
        fake.seed("run/r2", { boardId: BOARD_ID, active: false });
        await runRepository.stopOnCard(
            `${BOARD_ID}__b`,
            { userId: "u1", login: "octo" },
            AT
        );
        expect(activeRunDelta(boardWrites()[0])).toBe(0);
        expect(revised(boardWrites()[0])).toBe(true);
    });

    it("counts one less, without revising, when a run ends on a card that moved on", async () => {
        seedCard("a", { activeRunId: "another" });
        fake.seed("run/r1", {
            boardId: BOARD_ID,
            cardId: `${BOARD_ID}__a`,
            active: true,
            stageKey: "analyze",
        });

        await runRepository.finishOnCard({
            runId: "r1",
            close: {
                status: "finished",
                outcome: "failed",
                endReason: "timeout",
                stoppedBy: null,
            },
            plan: () => {
                throw new Error("not planned for a card that moved on");
            },
            config: {} as never,
            now: AT,
        });

        const [board] = boardWrites();
        expect(activeRunDelta(board)).toBe(-1);
        expect(board?.data.revision).toBeUndefined();
    });

    it("sets the count from the live runs when reconciling", async () => {
        fake.seed("run/r1", { boardId: BOARD_ID, active: true });
        fake.seed("run/r2", { boardId: BOARD_ID, active: true });
        fake.seed("run/r3", { boardId: BOARD_ID, active: false });

        expect(await runRepository.reconcileActiveCount(BOARD_ID)).toBe(2);
        expect(fake.documents.get(BOARD_PATH)?.activeRunCount).toBe(2);
    });
});

describe("pull request check writes", () => {
    const SYNC_FLOOR_MS = 5000;
    const WITHIN_FLOOR_MS = 2000;
    const PAST_FLOOR_MS = 6000;
    const BOARD_INTERVAL_MS = 60_000;
    const WITHIN_INTERVAL_MS = 30_000;
    const PAST_INTERVAL_MS = 61_000;
    const OPEN_PULL_REQUEST = {
        number: 12,
        state: "open",
        title: "Busca",
        draft: true,
        headRef: "feat/a",
        baseRef: "main",
        openedAt: AT,
    };
    const id = `${BOARD_ID}__a`;

    it("revises when the update carries the synced instant", async () => {
        seedCard("a", { lane: "stage", stageKey: "pr" });
        const syncedAt = new Date("2026-11-30T10:00:00.000Z");

        await cardRepository.updatePullRequest(id, () => ({
            pullRequestSyncedAt: syncedAt,
        }));

        expect(revised(boardWrites()[0])).toBe(true);
        expect(fake.documents.get(cardPath("a"))).toMatchObject({
            pullRequestSyncedAt: syncedAt,
        });
        expect(
            (fake.documents.get(cardPath("a"))?.updatedAt as Date).getTime()
        ).toBeGreaterThan(AT.getTime());
    });

    it("claims the card check without touching updatedAt or the revision", async () => {
        seedCard("a", { lane: "stage", stageKey: "pr" });
        const now = new Date("2026-11-30T10:00:00.000Z");

        expect(
            await cardRepository.claimPullRequestSync(id, now, SYNC_FLOOR_MS)
        ).toBe(true);
        expect(
            await cardRepository.claimPullRequestSync(
                id,
                new Date(now.getTime() + WITHIN_FLOOR_MS),
                SYNC_FLOOR_MS
            )
        ).toBe(false);
        expect(
            await cardRepository.claimPullRequestSync(
                id,
                new Date(now.getTime() + PAST_FLOOR_MS),
                SYNC_FLOOR_MS
            )
        ).toBe(true);

        expect(boardWrites()).toEqual([]);
        expect(fake.documents.get(cardPath("a"))?.updatedAt).toEqual(AT);
    });

    it("marks a batch of cards as checked without touching the board or updatedAt", async () => {
        seedCard("a", { lane: "stage", stageKey: "pr" });
        seedCard("b", { lane: "stage", stageKey: "pr" });
        const now = new Date("2026-11-30T10:00:00.000Z");

        await cardRepository.markPullRequestChecked(
            [id, `${BOARD_ID}__b`],
            now
        );

        expect(boardWrites()).toEqual([]);
        for (const slug of ["a", "b"]) {
            expect(fake.documents.get(cardPath(slug))).toMatchObject({
                pullRequestCheckedAt: now,
                updatedAt: AT,
            });
        }
    });

    it("lists the live cards of one stage lane", async () => {
        seedCard("a", {
            lane: "stage",
            stageKey: "pr",
            pullRequest: OPEN_PULL_REQUEST,
        });
        seedCard("b", { lane: "stage", stageKey: "pr", deletedAt: AT });
        seedCard("c", { lane: "stage", stageKey: "review" });

        const listed = await cardRepository.listByStage(BOARD_ID, "pr");

        expect(listed.map((card) => card.slug)).toEqual(["a"]);
    });

    it("claims the board interval once, never moving the revision", async () => {
        const now = new Date("2026-11-30T10:00:00.000Z");

        expect(
            await boardRepository.claimPullRequestCheck(
                BOARD_ID,
                now,
                BOARD_INTERVAL_MS
            )
        ).toBe(true);
        expect(
            await boardRepository.claimPullRequestCheck(
                BOARD_ID,
                new Date(now.getTime() + WITHIN_INTERVAL_MS),
                BOARD_INTERVAL_MS
            )
        ).toBe(false);
        expect(
            await boardRepository.claimPullRequestCheck(
                BOARD_ID,
                new Date(now.getTime() + PAST_INTERVAL_MS),
                BOARD_INTERVAL_MS
            )
        ).toBe(true);

        expect(
            boardWrites().every((write) => write.data.revision === undefined)
        ).toBe(true);
        expect(fake.documents.get(BOARD_PATH)?.pullRequestCheckedAt).toEqual(
            new Date(now.getTime() + PAST_INTERVAL_MS)
        );
    });

    it("claims the board clock once an interval, never moving the revision or updatedAt", async () => {
        const now = new Date("2026-11-30T10:00:00.000Z");
        const claimAt = (ms: number) =>
            boardRepository.claimClock(
                BOARD_ID,
                new Date(now.getTime() + ms),
                BOARD_INTERVAL_MS
            );

        expect(await claimAt(0)).toBe(true);
        expect(await claimAt(WITHIN_INTERVAL_MS)).toBe(false);
        expect(await claimAt(PAST_INTERVAL_MS)).toBe(true);

        expect(boardWrites().map((write) => write.data)).toEqual([
            { clockMovedAt: now },
            { clockMovedAt: new Date(now.getTime() + PAST_INTERVAL_MS) },
        ]);

        fake.seed(BOARD_PATH, { name: "board", deletedAt: AT });
        expect(await claimAt(PAST_INTERVAL_MS + BOARD_INTERVAL_MS)).toBe(false);
    });

    it("lists only live boards counted with a live run", async () => {
        fake.seed("board/busy", { name: "busy", activeRunCount: 2 });
        fake.seed("board/idle", { name: "idle", activeRunCount: 0 });
        fake.seed("board/uncounted", {
            name: "uncounted",
            activeRunCount: null,
        });
        fake.seed("board/gone", {
            name: "gone",
            activeRunCount: 1,
            deletedAt: AT,
        });

        const listed = await boardRepository.listWithActiveRuns();

        expect(listed.map(({ board }) => board.id)).toEqual(["busy"]);
        expect(listed[0]?.sync).toMatchObject({
            activeRunCount: 2,
            clockMovedAt: null,
        });
    });
});
