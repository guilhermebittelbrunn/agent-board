/** biome-ignore-all lint/style/noMagicNumbers: dates and counts of fixtures */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { runRepository } = await import(
    "@/(shared)/repositories/run.repository"
);
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);
const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);

const BOARD_ID = `emu-flow-metrics-${randomUUID()}`;
const OTHER_BOARD_ID = `${BOARD_ID}-other`;
const SINCE = new Date("2026-12-01T00:00:00.000Z");
const BEFORE = new Date("2026-11-20T10:00:00.000Z");
const day = (n: number) => new Date(`2026-12-0${n}T10:00:00.000Z`);

const db = () => getFirestoreAdmin();

const runDoc = (boardId: string, finishedAt: Date | null) => ({
    boardId,
    kind: "card",
    cardId: `${boardId}__card`,
    stageKey: "analyze",
    trigger: "drag",
    status: finishedAt ? "finished" : "running",
    outcome: finishedAt ? "success" : null,
    endReason: finishedAt ? "agent" : null,
    createdAt: finishedAt ?? day(1),
    startedAt: finishedAt ?? day(1),
    finishedAt,
});

const eventDoc = (boardId: string, type: string, createdAt: Date) => ({
    boardId,
    cardId: `${boardId}__card`,
    type,
    action: type === "action" ? "trigger" : null,
    createdAt,
    deletedAt: null,
});

const cardDoc = (boardId: string, lane: string, movedAt: Date) => ({
    boardId,
    slug: randomUUID(),
    title: "Card",
    lane,
    movedAt,
    createdAt: movedAt,
    updatedAt: movedAt,
    deletedAt: null,
});

afterAll(async () => {
    for (const table of ["run", "cardEvent", "card"]) {
        for (const boardId of [BOARD_ID, OTHER_BOARD_ID]) {
            const snapshot = await db()
                .collection(table)
                .where("boardId", "==", boardId)
                .get();
            await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
        }
    }
});

describe("flow metrics queries against the emulator", () => {
    it("lists finished runs since the cutoff, newest first, without live runs or other boards", async () => {
        await Promise.all([
            db()
                .collection("run")
                .add(runDoc(BOARD_ID, day(2))),
            db()
                .collection("run")
                .add(runDoc(BOARD_ID, day(4))),
            db().collection("run").add(runDoc(BOARD_ID, BEFORE)),
            db().collection("run").add(runDoc(BOARD_ID, null)),
            db()
                .collection("run")
                .add(runDoc(OTHER_BOARD_ID, day(3))),
        ]);

        const runs = await runRepository.listFinishedSince(BOARD_ID, SINCE, 10);

        expect(runs.map((run) => run.finishedAt)).toEqual([
            day(4).toISOString(),
            day(2).toISOString(),
        ]);
    });

    it("cuts runs by the most recent when the limit is hit", async () => {
        const runs = await runRepository.listFinishedSince(BOARD_ID, SINCE, 1);

        expect(runs.map((run) => run.finishedAt)).toEqual([
            day(4).toISOString(),
        ]);
    });

    it("lists only action and answer events since the cutoff, newest first", async () => {
        await Promise.all([
            db()
                .collection("cardEvent")
                .add(eventDoc(BOARD_ID, "action", day(2))),
            db()
                .collection("cardEvent")
                .add(eventDoc(BOARD_ID, "answer", day(3))),
            db()
                .collection("cardEvent")
                .add(eventDoc(BOARD_ID, "comment", day(3))),
            db()
                .collection("cardEvent")
                .add(eventDoc(BOARD_ID, "action", BEFORE)),
            db()
                .collection("cardEvent")
                .add(eventDoc(OTHER_BOARD_ID, "action", day(3))),
        ]);

        const events = await cardEventRepository.listPersonEventsSince(
            BOARD_ID,
            SINCE,
            10
        );

        expect(events.map((event) => event.type)).toEqual(["answer", "action"]);
    });

    it("lists cards moved to Done since the cutoff, newest first, and no other lane or board", async () => {
        await Promise.all([
            db()
                .collection("card")
                .add(cardDoc(BOARD_ID, "done", day(2))),
            db()
                .collection("card")
                .add(cardDoc(BOARD_ID, "done", day(5))),
            db()
                .collection("card")
                .add(cardDoc(BOARD_ID, "done", BEFORE)),
            db()
                .collection("card")
                .add(cardDoc(BOARD_ID, "analyze", day(3))),
            db()
                .collection("card")
                .add(cardDoc(OTHER_BOARD_ID, "done", day(3))),
        ]);

        const cards = await cardRepository.listDoneSince(BOARD_ID, SINCE, 10);

        expect(cards.map((card) => card.movedAt)).toEqual([
            day(5).toISOString(),
            day(2).toISOString(),
        ]);
    });
});
