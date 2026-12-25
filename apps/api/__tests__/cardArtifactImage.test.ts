import { beforeEach, describe, expect, it, vi } from "vitest";
import {
    cardMapper,
    coverAfterUpload,
    toCardDTO,
} from "@/(shared)/mappers/card.mapper";
import { cardEventMapper } from "@/(shared)/mappers/card-event.mapper";

const { storageOnMock, signReadUrlMock } = vi.hoisted(() => ({
    storageOnMock: vi.fn(),
    signReadUrlMock: vi.fn(),
}));

// Not `importActual`: the real module reaches Firebase Admin, which needs credentials.
vi.mock("@/(shared)/lib/storage", () => ({
    isStorageConfigured: () => storageOnMock(),
    signReadUrl: (...args: unknown[]) => signReadUrlMock(...args),
}));

const { presentCard, withArtifactPreviews } = await import(
    "@/(shared)/lib/card-artifact-image"
);

const BOARD_ID = "b";
const CARD_ID = "b__search-cards";
const SIGNED = "https://storage.example/signed";
const SHA = "3f2a9c1e7b4d5a6f8e9c0b1a2d3e4f5a6b7c8d9e";

const eventRow = (artifact: unknown, id = "e1") => ({
    id,
    boardId: BOARD_ID,
    cardId: CARD_ID,
    stageKey: "test",
    lane: "stage",
    type: "artifact",
    author: { kind: "agent", name: "analista-qa" },
    artifact,
});

beforeEach(() => {
    storageOnMock.mockReset().mockReturnValue(true);
    signReadUrlMock
        .mockReset()
        .mockResolvedValue({ url: SIGNED, expiresAt: "2099-01-01" });
});

describe("artifact events", () => {
    it("reads an artifact stored before kinds existed as a committed file", () => {
        const event = cardEventMapper.toDTO(
            eventRow({ path: "docs/plan.md", commitSha: SHA })
        );

        expect(event.type === "artifact" && event.artifact).toEqual({
            kind: "file",
            path: "docs/plan.md",
            commitSha: SHA,
            summary: null,
        });
    });

    it("signs the preview of a picture and leaves committed files alone", async () => {
        const events = [
            cardEventMapper.toDTO(
                eventRow(
                    {
                        kind: "image",
                        contentType: "image/webp",
                        label: "Lista",
                    },
                    "img1"
                )
            ),
            cardEventMapper.toDTO(
                eventRow(
                    {
                        kind: "file",
                        path: "docs/plan.md",
                        commitSha: "a",
                        summary: null,
                    },
                    "file1"
                )
            ),
        ];

        const [image, file] = await withArtifactPreviews(events);

        expect(image?.type === "artifact" && image.artifact).toEqual({
            kind: "image",
            contentType: "image/webp",
            label: "Lista",
            previewUrl: SIGNED,
            expiredAt: null,
        });
        expect(file).toBe(events[1]);
        expect(signReadUrlMock).toHaveBeenCalledTimes(1);
        expect(signReadUrlMock.mock.calls[0]?.[0]).toBe(
            `boards/${BOARD_ID}/cards/${CARD_ID}/artifacts/img1.webp`
        );
    });

    it("keeps the event with no preview when the bucket refuses to sign", async () => {
        signReadUrlMock.mockRejectedValue(new Error("no key"));
        const [image] = await withArtifactPreviews([
            cardEventMapper.toDTO(
                eventRow({ kind: "image", contentType: "image/png" })
            ),
        ]);

        expect(image?.type === "artifact" && image.artifact).toMatchObject({
            kind: "image",
            label: null,
            previewUrl: null,
        });
    });
});

describe("expired pictures", () => {
    it("leaves an expired picture without a link and signs nothing", async () => {
        const expired = cardEventMapper.toDTO(
            eventRow({
                kind: "image",
                contentType: "image/png",
                expiredAt: new Date("2026-12-17T04:00:00.000Z"),
            })
        );

        const [event] = await withArtifactPreviews([expired]);

        expect(event).toBe(expired);
        expect(event?.type === "artifact" && event.artifact).toMatchObject({
            previewUrl: null,
            expiredAt: "2026-12-17T04:00:00.000Z",
        });
        expect(signReadUrlMock).not.toHaveBeenCalled();
    });
});

describe("card cover", () => {
    const cardRow = (extra: Record<string, unknown> = {}) =>
        cardMapper.toDTO({
            id: CARD_ID,
            boardId: BOARD_ID,
            slug: "search-cards",
            ...extra,
        });

    it("leaves the card without a cover and signs nothing when it has no picture", async () => {
        const card = await presentCard(cardRow());

        expect(card.coverImage).toBeNull();
        expect(signReadUrlMock).not.toHaveBeenCalled();
    });

    it("signs the stored cover and keeps the upload counter inside the API", async () => {
        const card = await presentCard(
            cardRow({
                coverImage: {
                    eventId: "img9",
                    contentType: "image/jpeg",
                    label: "Detalhe do card",
                },
                artifactUploads: { runId: "r1", count: 3 },
            })
        );

        expect(card.coverImage).toEqual({
            eventId: "img9",
            label: "Detalhe do card",
            url: SIGNED,
        });
        expect(signReadUrlMock.mock.calls[0]?.[0]).toBe(
            `boards/${BOARD_ID}/cards/${CARD_ID}/artifacts/img9.jpg`
        );
        expect(card).not.toHaveProperty("artifactUploads");
    });

    it("drops the cover when storage is off", async () => {
        storageOnMock.mockReturnValue(false);
        const card = await presentCard(
            cardRow({
                coverImage: { eventId: "img9", contentType: "image/png" },
            })
        );

        expect(card.coverImage).toBeNull();
    });

    it("ignores a stored cover with an unknown type", () => {
        expect(
            cardRow({ coverImage: { eventId: "x", contentType: "image/gif" } })
                .coverImage
        ).toBeNull();
        expect(toCardDTO(cardRow()).coverImage).toBeNull();
    });

    describe("coverAfterUpload", () => {
        const uploaded = {
            eventId: "new",
            contentType: "image/png" as const,
            label: null,
        };

        it("takes the upload when the card has no cover", () => {
            expect(coverAfterUpload(undefined, uploaded)).toEqual(uploaded);
            expect(coverAfterUpload(null, uploaded)).toEqual(uploaded);
        });

        it("keeps a valid cover", () => {
            expect(
                coverAfterUpload(
                    { eventId: "old", contentType: "image/jpeg" },
                    uploaded
                )
            ).toBeNull();
        });

        it("replaces a cover with an unknown type or no event id", () => {
            expect(
                coverAfterUpload(
                    { eventId: "old", contentType: "image/gif" },
                    uploaded
                )
            ).toEqual(uploaded);
            expect(
                coverAfterUpload({ contentType: "image/png" }, uploaded)
            ).toEqual(uploaded);
        });
    });
});
