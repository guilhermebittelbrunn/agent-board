/** biome-ignore-all lint/style/noMagicNumbers: counts and day offsets are the fixtures of these cases. */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { firestoreQuotaError } from "./firestoreFixtures";

const mocks = vi.hoisted(() => ({
    findAll: vi.fn(),
    listLeftFlowBefore: vi.fn(),
    clearCover: vi.fn(),
    listByCard: vi.fn(),
    markImagesExpired: vi.fn(),
    markAttachmentsExpired: vi.fn(),
    clearAttachmentMarker: vi.fn(),
    deleteObjects: vi.fn(),
}));

vi.mock("@/(shared)/repositories/board.repository", () => ({
    boardRepository: { findAll: mocks.findAll },
}));
vi.mock("@/(shared)/repositories/card.repository", () => ({
    cardRepository: {
        listLeftFlowBefore: mocks.listLeftFlowBefore,
        clearCover: mocks.clearCover,
        clearAttachmentMarker: mocks.clearAttachmentMarker,
    },
}));
vi.mock("@/(shared)/repositories/card-event.repository", () => ({
    cardEventRepository: {
        listByCard: mocks.listByCard,
        markImagesExpired: mocks.markImagesExpired,
        markAttachmentsExpired: mocks.markAttachmentsExpired,
    },
}));
vi.mock("@/(shared)/lib/storage", () => ({
    deleteObjects: mocks.deleteObjects,
    isStorageConfigured: () => true,
    signReadUrl: vi.fn(),
}));
vi.mock("@repo/shared/utils/helpers/log", () => ({ logEvent: vi.fn() }));

const { ARTIFACT_RETENTION_CARDS_PER_RUN, expireArtifactImages } = await import(
    "@/(shared)/lib/artifact-retention"
);

const NOW = new Date("2026-12-16T04:00:00.000Z");
const DAY_MS = 86_400_000;

const board = (id: string, imageDays?: number) => ({
    id,
    config: imageDays === undefined ? {} : { retention: { imageDays } },
});

const card = (id: string, extra: Record<string, unknown> = {}) => ({
    id,
    boardId: "b1",
    deletedAt: null,
    coverImage: {
        eventId: `${id}-cover`,
        contentType: "image/png",
        label: null,
    },
    ...extra,
});

const imageEvent = (id: string, expiredAt: string | null = null) => ({
    id,
    type: "artifact",
    artifact: { kind: "image", contentType: "image/png", expiredAt },
});

beforeEach(() => {
    for (const mock of Object.values(mocks)) {
        mock.mockReset();
    }
    mocks.findAll.mockResolvedValue([board("b1", 90)]);
    mocks.listLeftFlowBefore.mockImplementation((_b, lane) =>
        Promise.resolve(lane === "done" ? [card("c1")] : [])
    );
    mocks.listByCard.mockResolvedValue([imageEvent("e1"), imageEvent("e2")]);
    mocks.deleteObjects.mockResolvedValue(undefined);
    mocks.markImagesExpired.mockResolvedValue(undefined);
    mocks.clearCover.mockResolvedValue(undefined);
});

describe("expireArtifactImages", () => {
    it("does not read cards for a board with retention off", async () => {
        mocks.findAll.mockResolvedValue([board("b1", 0)]);

        const result = await expireArtifactImages(NOW);

        expect(result).toEqual({ boards: 0, cards: 0, images: 0, failed: 0 });
        expect(mocks.listLeftFlowBefore).not.toHaveBeenCalled();
    });

    it("cuts at the board's own days and defaults to 90 without the block", async () => {
        mocks.findAll.mockResolvedValue([board("b1", 30), board("b2")]);

        await expireArtifactImages(NOW);

        const cutoffOf = (boardId: string) =>
            mocks.listLeftFlowBefore.mock.calls.find(
                (call) => call[0] === boardId
            )?.[2] as Date;
        expect(cutoffOf("b1").getTime()).toBe(NOW.getTime() - 30 * DAY_MS);
        expect(cutoffOf("b2").getTime()).toBe(NOW.getTime() - 90 * DAY_MS);
        expect(mocks.listLeftFlowBefore.mock.calls.map((c) => c[1])).toEqual([
            "done",
            "discarded",
            "done",
            "discarded",
        ]);
    });

    it("skips a card without a cover and a deleted one", async () => {
        mocks.listLeftFlowBefore.mockImplementation((_b, lane) =>
            Promise.resolve(
                lane === "done"
                    ? [
                          card("bare", { coverImage: null }),
                          card("gone", { deletedAt: "2026-01-01" }),
                      ]
                    : []
            )
        );

        const result = await expireArtifactImages(NOW);

        expect(result.cards).toBe(0);
        expect(mocks.listByCard).not.toHaveBeenCalled();
    });

    it("deletes the paths of the listed picture events, marks them and clears the cover last", async () => {
        const order: string[] = [];
        mocks.deleteObjects.mockImplementation(() => {
            order.push("delete");
            return Promise.resolve();
        });
        mocks.markImagesExpired.mockImplementation(() => {
            order.push("mark");
            return Promise.resolve();
        });
        mocks.clearCover.mockImplementation(() => {
            order.push("cover");
            return Promise.resolve();
        });

        const result = await expireArtifactImages(NOW);

        expect(result).toEqual({ boards: 1, cards: 1, images: 2, failed: 0 });
        expect(mocks.deleteObjects).toHaveBeenCalledWith([
            "boards/b1/cards/c1/artifacts/e1.png",
            "boards/b1/cards/c1/artifacts/e2.png",
        ]);
        expect(mocks.markImagesExpired).toHaveBeenCalledWith(["e1", "e2"], NOW);
        expect(mocks.clearCover).toHaveBeenCalledWith("c1", "c1-cover", NOW);
        expect(order).toEqual(["delete", "mark", "cover"]);
    });

    it("leaves the card untouched when deleting the objects fails", async () => {
        mocks.deleteObjects.mockRejectedValue(new Error("bucket down"));

        const result = await expireArtifactImages(NOW);

        expect(result).toMatchObject({ cards: 0, images: 0, failed: 1 });
        expect(mocks.markImagesExpired).not.toHaveBeenCalled();
        expect(mocks.clearCover).not.toHaveBeenCalled();
    });

    it("keeps the cover when marking the events fails", async () => {
        mocks.markImagesExpired.mockRejectedValue(new Error("write failed"));

        const result = await expireArtifactImages(NOW);

        expect(result.failed).toBe(1);
        expect(mocks.clearCover).not.toHaveBeenCalled();
    });

    it("only clears the cover on a second run over events already marked", async () => {
        mocks.listByCard.mockResolvedValue([
            imageEvent("e1", "2026-12-15T04:00:00.000Z"),
        ]);

        const result = await expireArtifactImages(NOW);

        expect(result).toMatchObject({ cards: 1, images: 0 });
        expect(mocks.deleteObjects).toHaveBeenCalledWith([]);
        expect(mocks.clearCover).toHaveBeenCalledTimes(1);
    });

    it("ignores events that are not pictures", async () => {
        mocks.listByCard.mockResolvedValue([
            { id: "f1", type: "artifact", artifact: { kind: "file" } },
            { id: "u1", type: "update" },
            imageEvent("e1"),
        ]);

        await expireArtifactImages(NOW);

        expect(mocks.deleteObjects).toHaveBeenCalledWith([
            "boards/b1/cards/c1/artifacts/e1.png",
        ]);
    });

    it("stops at the per-run card limit", async () => {
        const many = Array.from(
            { length: ARTIFACT_RETENTION_CARDS_PER_RUN + 5 },
            (_, i) => card(`c${i}`)
        );
        mocks.listLeftFlowBefore.mockImplementation((_b, lane) =>
            Promise.resolve(lane === "done" ? many : [])
        );

        const result = await expireArtifactImages(NOW);

        expect(result.cards).toBe(ARTIFACT_RETENTION_CARDS_PER_RUN);
        expect(mocks.clearCover).toHaveBeenCalledTimes(
            ARTIFACT_RETENTION_CARDS_PER_RUN
        );
    });

    it("processes no card in later lanes and boards once the limit is reached in the first lane", async () => {
        const many = Array.from(
            { length: ARTIFACT_RETENTION_CARDS_PER_RUN },
            (_, i) => card(`c${i}`)
        );
        mocks.findAll.mockResolvedValue([board("b1", 90), board("b2", 90)]);
        mocks.listLeftFlowBefore.mockImplementation((boardId, lane) =>
            Promise.resolve(
                boardId === "b1" && lane === "done"
                    ? many
                    : [card(`late-${boardId}-${lane}`)]
            )
        );

        const result = await expireArtifactImages(NOW);

        expect(result.cards).toBe(ARTIFACT_RETENTION_CARDS_PER_RUN);
        expect(result.boards).toBe(2);
        const cleared = mocks.clearCover.mock.calls.map((call) => call[0]);
        expect(cleared).toHaveLength(ARTIFACT_RETENTION_CARDS_PER_RUN);
        expect(cleared.some((id) => String(id).startsWith("late-"))).toBe(
            false
        );
    });

    it("goes on with the next card when one fails", async () => {
        mocks.listLeftFlowBefore.mockImplementation((_b, lane) =>
            Promise.resolve(lane === "done" ? [card("c1"), card("c2")] : [])
        );
        mocks.deleteObjects.mockRejectedValueOnce(new Error("boom"));

        const result = await expireArtifactImages(NOW);

        expect(result).toMatchObject({ cards: 1, failed: 1 });
    });

    it("lets a Firestore quota error out", async () => {
        mocks.markImagesExpired.mockRejectedValue(firestoreQuotaError());

        await expect(expireArtifactImages(NOW)).rejects.toThrow();
    });
});

describe("expireArtifactImages with comment pictures", () => {
    const commentEvent = {
        id: "m1",
        type: "comment",
        author: { kind: "person", userId: "u1", login: "octo" },
        attachments: [{ id: "f1", contentType: "image/png", expiredAt: null }],
    };

    it("reaches a card without a cover through its marker and clears it last", async () => {
        mocks.listLeftFlowBefore.mockImplementation((_b, lane) =>
            Promise.resolve(
                lane === "done"
                    ? [
                          card("c1", {
                              coverImage: null,
                              attachmentEventId: "m1",
                          }),
                      ]
                    : []
            )
        );
        mocks.listByCard.mockResolvedValue([commentEvent]);

        const result = await expireArtifactImages(NOW);

        expect(result).toMatchObject({ cards: 1, images: 1 });
        expect(mocks.deleteObjects).toHaveBeenCalledWith(["uploads/u1/f1.png"]);
        expect(mocks.markAttachmentsExpired).toHaveBeenCalledWith(["m1"], NOW);
        expect(mocks.clearAttachmentMarker).toHaveBeenCalledWith("c1", "m1");
        expect(mocks.clearCover).not.toHaveBeenCalled();
    });
});
