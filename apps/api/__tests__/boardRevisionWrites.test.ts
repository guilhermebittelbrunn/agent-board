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
