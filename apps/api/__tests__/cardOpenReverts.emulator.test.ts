import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);

const BOARD_ID = `emu-reverts-${randomUUID()}`;
const OTHER_BOARD_ID = `${BOARD_ID}-other`;
const AT = new Date("2026-12-24T12:00:00.000Z");
const DELIVERY_NUMBER = 12;

const db = () => getFirestoreAdmin();

async function seedCard(
    slug: string,
    revertState: "open" | "closed" | "merged" | null,
    overrides: Record<string, unknown> = {}
) {
    const boardId = (overrides.boardId as string | undefined) ?? BOARD_ID;
    await db()
        .collection("card")
        .doc(`${boardId}__${slug}`)
        .set({
            boardId,
            slug,
            title: slug,
            lane: "done",
            pullRequest: { number: DELIVERY_NUMBER, state: "merged" },
            deliveryRevert: revertState && {
                deliveryNumber: DELIVERY_NUMBER,
                requestedAt: AT,
                pullRequest: { number: 15, state: revertState },
            },
            createdAt: AT,
            updatedAt: AT,
            deletedAt: null,
            ...overrides,
        });
}

afterAll(async () => {
    const snapshot = await db()
        .collection("card")
        .where("boardId", "in", [BOARD_ID, OTHER_BOARD_ID])
        .get();
    await Promise.all(snapshot.docs.map((doc) => doc.ref.delete()));
});

describe("card repository open reverts (emulator)", () => {
    it("returns only the live cards of the board with an open revert", async () => {
        await seedCard("open", "open");
        await seedCard("closed", "closed");
        await seedCard("merged", "merged");
        await seedCard("none", null);
        await seedCard("deleted", "open", { deletedAt: AT });
        await seedCard("replaced", "open", {
            pullRequest: { number: 99, state: "merged" },
        });
        await seedCard("elsewhere", "open", { boardId: OTHER_BOARD_ID });

        const cards = await cardRepository.listOpenReverts(BOARD_ID);

        expect(cards.map((card) => card.slug)).toEqual(["open"]);
    });
});
