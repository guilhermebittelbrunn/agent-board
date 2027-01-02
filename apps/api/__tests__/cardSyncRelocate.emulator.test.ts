import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);

const BOARD_ID = `emu-relocate-${randomUUID()}`;
const AT = new Date("2026-11-27T09:00:00.000Z");
let count = 0;
const ONE_SECOND_MS = 1000;

const db = () => getFirestoreAdmin();

async function seedCard(overrides: Record<string, unknown> = {}) {
    count += 1;
    const slug = `card-${count}`;
    const id = `${BOARD_ID}__${slug}`;
    await db()
        .collection("card")
        .doc(id)
        .set({
            boardId: BOARD_ID,
            slug,
            title: slug,
            spec: {
                path: `specs/features/${slug}.md`,
                sha: "s",
                status: "done",
            },
            ready: false,
            orphan: false,
            lane: "tasks",
            doneBySync: false,
            stageKey: null,
            state: "idle",
            activeRunId: null,
            cycleId: null,
            reworkLoops: 0,
            order: 0,
            branch: `feat/${slug}`,
            movedAt: null,
            movedByUserId: null,
            syncedAt: AT,
            createdAt: AT,
            updatedAt: AT,
            deletedAt: null,
            ...overrides,
        });
    return id;
}

const read = async (id: string) =>
    (await db().collection("card").doc(id).get()).data();

const toDone = (id: string, expectedLane: "tasks" | "done" = "tasks") => ({
    kind: "relocate" as const,
    id,
    expectedLane,
    patch: { lane: "done", doneBySync: true, movedAt: AT, updatedAt: AT },
});

afterAll(async () => {
    const snapshot = await db()
        .collection("card")
        .where("boardId", "==", BOARD_ID)
        .get();
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
    await db().collection("board").doc(BOARD_ID).delete();
});

describe("card repository sync relocation (emulator)", () => {
    it("moves a card still in the lane the sync read", async () => {
        const id = await seedCard();

        await cardRepository.applySync(BOARD_ID, [toDone(id)]);

        expect(await read(id)).toMatchObject({
            lane: "done",
            doneBySync: true,
        });
    });

    it("skips a card that left the lane after the read", async () => {
        const id = await seedCard({ lane: "stage", stageKey: "develop" });

        await cardRepository.applySync(BOARD_ID, [toDone(id)]);

        expect(await read(id)).toMatchObject({
            lane: "stage",
            doneBySync: false,
        });
    });

    it("skips a card with a live run or a cycle", async () => {
        const running = await seedCard({ activeRunId: "run-1" });
        const cycling = await seedCard({ cycleId: "c1" });

        await cardRepository.applySync(BOARD_ID, [
            toDone(running),
            toDone(cycling),
        ]);

        expect((await read(running))?.lane).toBe("tasks");
        expect((await read(cycling))?.lane).toBe("tasks");
    });

    it("skips a card integrated into a cycle branch", async () => {
        const id = await seedCard({ cycleWork: { state: "integrated" } });

        await cardRepository.applySync(BOARD_ID, [toDone(id)]);

        expect((await read(id))?.lane).toBe("tasks");
    });

    it("keeps in done a card the sync did not put there", async () => {
        const id = await seedCard({ lane: "done", doneBySync: false });

        await cardRepository.applySync(BOARD_ID, [
            {
                kind: "relocate",
                id,
                expectedLane: "done",
                patch: { lane: "tasks", doneBySync: false, updatedAt: AT },
            },
        ]);

        expect(await read(id)).toMatchObject({
            lane: "done",
            doneBySync: false,
        });
    });

    it("returns to tasks a card the sync put in done", async () => {
        const id = await seedCard({ lane: "done", doneBySync: true });

        await cardRepository.applySync(BOARD_ID, [
            {
                kind: "relocate",
                id,
                expectedLane: "done",
                patch: { lane: "tasks", doneBySync: false, updatedAt: AT },
            },
        ]);

        expect(await read(id)).toMatchObject({
            lane: "tasks",
            doneBySync: false,
        });
    });

    it("clears doneBySync when a person moves the card", async () => {
        const id = await seedCard({ lane: "done", doneBySync: true });

        await cardRepository.move(id, { lane: "tasks", movedByUserId: "p1" });

        expect(await read(id)).toMatchObject({
            lane: "tasks",
            doneBySync: false,
        });
    });
});

describe("board revision and changed cards (emulator)", () => {
    const revisionOf = async () =>
        (await db().collection("board").doc(BOARD_ID).get()).data()?.revision as
            | number
            | undefined;

    it("moves the revision once per sync batch, not once per card", async () => {
        const before = (await revisionOf()) ?? 0;
        const first = `${BOARD_ID}__batch-a`;
        const second = `${BOARD_ID}__batch-b`;

        await cardRepository.applySync(BOARD_ID, [
            {
                kind: "create",
                id: first,
                document: { boardId: BOARD_ID, slug: "batch-a", updatedAt: AT },
            },
            {
                kind: "create",
                id: second,
                document: { boardId: BOARD_ID, slug: "batch-b", updatedAt: AT },
            },
        ]);

        expect(await revisionOf()).toBe(before + 1);
    });

    it("lists the cards written after the instant, deleted ones as removed", async () => {
        const since = new Date();
        const later = new Date(since.getTime() + ONE_SECOND_MS);
        const changed = await seedCard({ updatedAt: later });
        const deleted = await seedCard({ updatedAt: later, deletedAt: later });
        const untouched = await seedCard({ updatedAt: AT });

        const changes = await cardRepository.listChangedSince(BOARD_ID, since);

        expect(changes?.live.map((card) => card.id)).toEqual([changed]);
        expect(changes?.removedSlugs).toEqual([deleted.split("__")[1]]);
        expect(changes?.live.map((card) => card.id)).not.toContain(untouched);
    });
});
