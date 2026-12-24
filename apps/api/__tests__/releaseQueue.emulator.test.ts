/** biome-ignore-all lint/style/noMagicNumbers: attempts and waits are the fixtures of this case. */
import { randomUUID } from "node:crypto";
import { afterAll, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/env", () => ({ env: {} }));

const { getFirestoreAdmin } = await import("@repo/auth/server");
const { boardRepository } = await import(
    "@/(shared)/repositories/board.repository"
);
const { cardRepository } = await import(
    "@/(shared)/repositories/card.repository"
);

const RUN_ID = randomUUID();
const BOARD_ID = `emu-release-${RUN_ID}`;
const CARD_ID = `${BOARD_ID}__alpha`;
const NOW = new Date("2026-12-24T12:00:00.000Z");

const db = () => getFirestoreAdmin();
const board = () => db().collection("board").doc(BOARD_ID);
const queue = async () => (await board().get()).data()?.releaseQueue;

const merge = () =>
    cardRepository.updatePullRequest(CARD_ID, () => ({
        pullRequest: {
            number: 1,
            state: "merged",
            openedAt: NOW.toISOString(),
            closedAt: NOW.toISOString(),
            checks: [],
            reviews: [],
            commentRunsAt: [],
            unhandledCommentAt: null,
        } as never,
    }));

afterAll(async () => {
    await board().delete();
    await db().collection("card").doc(CARD_ID).delete();
});

describe("release queue against the Firestore emulator", () => {
    it("queues a merge once, gives the lease to one claim and resets on a new delivery", async () => {
        await board().set({ name: "Board", deletedAt: null });
        await db()
            .collection("card")
            .doc(CARD_ID)
            .set({ boardId: BOARD_ID, slug: "alpha", deletedAt: null });

        await merge();
        await merge();

        expect((await queue()).slugs).toEqual(["alpha"]);

        const claims = await Promise.all([
            boardRepository.claimReleaseQueue(BOARD_ID, NOW),
            boardRepository.claimReleaseQueue(BOARD_ID, NOW),
        ]);
        expect(claims.filter((claim) => claim !== null)).toHaveLength(1);

        await boardRepository.requestRelease(BOARD_ID, "beta");
        expect(await queue()).toMatchObject({
            slugs: ["alpha", "beta"],
            attempts: 0,
        });

        await expect(
            boardRepository.finishReleaseQueue(BOARD_ID, ["alpha"])
        ).resolves.toBe(true);
        await expect(
            boardRepository.finishReleaseQueue(BOARD_ID, ["beta"])
        ).resolves.toBe(false);
        expect(await queue()).toBeUndefined();
    });

    it("clears only the mark it was asked about", async () => {
        const ref = db().collection("card").doc(CARD_ID);
        await ref.set({
            boardId: BOARD_ID,
            slug: "alpha",
            deletedAt: null,
            startOnRelease: {
                userId: "u1",
                login: "octo",
                githubId: "7",
                at: NOW,
            },
        });
        const mark = async () => (await ref.get()).data()?.startOnRelease;

        await cardRepository.clearStartOnRelease(
            CARD_ID,
            "2026-12-24T11:00:00.000Z"
        );
        expect(await mark()).toMatchObject({ userId: "u1" });

        await cardRepository.clearStartOnRelease(CARD_ID, NOW.toISOString());
        expect(await mark()).toBeNull();
    });

    it("does not make a delivery that arrived during a try wait for the backoff", async () => {
        await board().set({ name: "Board", deletedAt: null });
        await boardRepository.requestRelease(BOARD_ID, "alpha");
        await boardRepository.claimReleaseQueue(BOARD_ID, NOW);
        const later = new Date(NOW.getTime() + 30_000);

        await expect(
            boardRepository.postponeReleaseQueue(BOARD_ID, ["alpha"], later)
        ).resolves.toBe(false);
        expect((await queue()).nextAttemptAt).not.toBeNull();

        await boardRepository.requestRelease(BOARD_ID, "beta");
        await expect(
            boardRepository.postponeReleaseQueue(BOARD_ID, ["alpha"], later)
        ).resolves.toBe(true);
        expect((await queue()).nextAttemptAt).toBeNull();
    });
});
