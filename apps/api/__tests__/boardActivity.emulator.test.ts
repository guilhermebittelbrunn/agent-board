import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { boardActivityRepository } = await import(
    "@/(shared)/repositories/board-activity.repository"
);
const { cardEventRepository } = await import(
    "@/(shared)/repositories/card-event.repository"
);

const BOARD_ID = `emu-activity-${randomUUID()}`;
const CARD_ID = `${BOARD_ID}__search-cards`;
const MS_PER_DAY = 86_400_000;
const RETENTION_DAYS = 180;
const RETENTION_MS = RETENTION_DAYS * MS_PER_DAY;
const TIED_ROWS = 3;
const LATER_ROWS = 2;
const TOTAL_ROWS = TIED_ROWS + LATER_ROWS + 1;
const PAGE_SIZE = 2;
const PAGES_NEEDED = TOTAL_ROWS / PAGE_SIZE;
const ONE_SECOND_MS = 1000;
const actor = { userId: "p-owner", login: "octo" };
const detail = { kind: "credential_remove", stageKey: "develop" } as const;

const db = () => getFirestoreAdmin();

afterAll(async () => {
    for (const table of ["boardActivity", "cardEvent"]) {
        const snapshot = await db()
            .collection(table)
            .where("boardId", "==", BOARD_ID)
            .get();
        await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
    }
    await db().collection("card").doc(CARD_ID).delete();
    await db().collection("board").doc(BOARD_ID).delete();
});

describe("board activity repository (emulator)", () => {
    it("stores the row with expiresAt 180 days after createdAt", async () => {
        const now = new Date("2026-12-02T15:40:00.000Z");

        await boardActivityRepository.append({
            boardId: BOARD_ID,
            actor,
            detail,
            now,
        });

        const snapshot = await db()
            .collection("boardActivity")
            .where("boardId", "==", BOARD_ID)
            .get();
        const stored = snapshot.docs[0]?.data();
        expect(snapshot.size).toBe(1);
        expect(stored?.createdAt.toDate().getTime()).toBe(now.getTime());
        expect(stored?.expiresAt.toDate().getTime()).toBe(
            now.getTime() + RETENTION_MS
        );
        expect(stored?.detail).toEqual(detail);
    });

    it("pages newest first without repeating a row, ties on the same millisecond included", async () => {
        const tied = new Date("2026-12-03T10:00:00.000Z");
        for (let index = 0; index < TIED_ROWS + LATER_ROWS; index += 1) {
            await boardActivityRepository.append({
                boardId: BOARD_ID,
                actor,
                detail,
                now:
                    index < TIED_ROWS
                        ? tied
                        : new Date(tied.getTime() + index * ONE_SECOND_MS),
            });
        }
        await boardActivityRepository.append({
            boardId: `${BOARD_ID}-other`,
            actor,
            detail,
            now: tied,
        });

        const seen: string[] = [];
        let cursorId: string | null = null;
        let pages = 0;
        do {
            const page = await boardActivityRepository.listByBoard(BOARD_ID, {
                limit: PAGE_SIZE,
                cursorId,
            });
            seen.push(...page.items.map((item) => item.id));
            cursorId = page.nextCursorId;
            pages += 1;
        } while (cursorId && pages < 10);

        expect(seen).toHaveLength(TOTAL_ROWS);
        expect(new Set(seen).size).toBe(TOTAL_ROWS);
        expect(pages).toBe(PAGES_NEEDED);
        const all = await boardActivityRepository.listByBoard(BOARD_ID, {
            limit: 10,
            cursorId: null,
        });
        const times = all.items.map((item) => Date.parse(item.createdAt));
        expect(times).toEqual([...times].sort((a, b) => b - a));
        expect(all.items.every((item) => item.boardId === BOARD_ID)).toBe(true);
    });

    it("never reads back the expiresAt", async () => {
        const page = await boardActivityRepository.listByBoard(BOARD_ID, {
            limit: 1,
            cursorId: null,
        });

        expect(page.items[0]).not.toHaveProperty("expiresAt");
    });
});

describe("card event repository person action (emulator)", () => {
    it("writes the action with expiresAt and moves the card updatedAt in the same step", async () => {
        const before = new Date("2026-01-01T00:00:00.000Z");
        await db().collection("card").doc(CARD_ID).set({
            boardId: BOARD_ID,
            slug: "search-cards",
            updatedAt: before,
        });

        const event = await cardEventRepository.appendPersonAction({
            boardId: BOARD_ID,
            cardId: CARD_ID,
            stageKey: null,
            lane: "done",
            type: "action",
            author: { kind: "person", userId: "p-owner", login: "octo" },
            action: "move",
        });

        const stored = (
            await db().collection("cardEvent").doc(event.id).get()
        ).data();
        const card = (await db().collection("card").doc(CARD_ID).get()).data();
        const createdAt = stored?.createdAt.toDate().getTime();
        expect(stored?.action).toBe("move");
        expect(stored?.expiresAt.toDate().getTime() - createdAt).toBe(
            RETENTION_MS
        );
        expect(card?.updatedAt.toDate().getTime()).toBe(createdAt);
        expect(card?.updatedAt.toDate().getTime()).toBeGreaterThan(
            before.getTime()
        );
        const board = (
            await db().collection("board").doc(BOARD_ID).get()
        ).data();
        expect(board?.revision).toBe(1);
    });

    it("leaves expiresAt null on events that are not actions", async () => {
        const event = await cardEventRepository.appendComment(
            {
                id: CARD_ID,
                boardId: BOARD_ID,
                stageKey: null,
                lane: "done",
            } as Parameters<typeof cardEventRepository.appendComment>[0],
            { kind: "person", userId: "p-owner", login: "octo" },
            "ok"
        );

        const stored = (
            await db().collection("cardEvent").doc(event.id).get()
        ).data();
        expect(stored?.expiresAt).toBeNull();
    });
});
