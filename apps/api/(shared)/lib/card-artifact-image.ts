import type { ArtifactImageType } from "@repo/kanban-contract";
import type { CardDTO, CardEventDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { type CardRecord, toCardDTO } from "@/(shared)/mappers/card.mapper";
import { ARTIFACT_IMAGE_EXTENSION, commentAttachmentPath } from "./object-path";
import { isStorageConfigured, signReadUrl } from "./storage";

const MS_PER_HOUR = 3_600_000;
const PREVIEW_TTL_HOURS = 12;

/**
 * The board keeps a card it already read until the card changes, so a finished card can sit
 * on an open screen for hours with the link it got: 15 minutes, as other bucket links get,
 * would leave broken pictures behind. These are screenshots of the app under work.
 */
const PREVIEW_TTL_MS = PREVIEW_TTL_HOURS * MS_PER_HOUR;

/** Derived from ids the API chose, so nothing the agent sends reaches the path. */
export const artifactImagePath = (input: {
    boardId: string;
    cardId: string;
    eventId: string;
    contentType: ArtifactImageType;
}): string =>
    `boards/${input.boardId}/cards/${input.cardId}/artifacts/${input.eventId}.${ARTIFACT_IMAGE_EXTENSION[input.contentType]}`;

export const artifactImageExtension = (contentType: ArtifactImageType) =>
    ARTIFACT_IMAGE_EXTENSION[contentType];

/** A bucket that refuses to sign costs the screen a picture, never the response. */
async function signPreview(path: string): Promise<string | null> {
    if (!isStorageConfigured()) {
        return null;
    }
    try {
        const { url } = await signReadUrl(path, PREVIEW_TTL_MS);
        return url;
    } catch {
        logEvent("storage", "sign-url-failed", { resource: "artifact" });
        return null;
    }
}

export async function presentCard(card: CardRecord): Promise<CardDTO> {
    const cover = card.coverImage ?? null;
    if (cover === null) {
        return toCardDTO(card);
    }
    const url = await signPreview(
        artifactImagePath({
            boardId: card.boardId,
            cardId: card.id,
            eventId: cover.eventId,
            contentType: cover.contentType,
        })
    );
    return toCardDTO(card, url);
}

export const presentCards = (cards: CardRecord[]): Promise<CardDTO[]> =>
    Promise.all(cards.map(presentCard));

async function withCommentPreviews<
    T extends Extract<CardEventDTO, { type: "comment" }>,
>(event: T): Promise<T> {
    if (event.author.kind !== "person" || event.attachments.length === 0) {
        return event;
    }
    const { userId } = event.author;
    const attachments = await Promise.all(
        event.attachments.map(async (attachment) =>
            attachment.expiredAt === null
                ? {
                      ...attachment,
                      previewUrl: await signPreview(
                          commentAttachmentPath({
                              authorId: userId,
                              id: attachment.id,
                              contentType: attachment.contentType,
                          })
                      ),
                  }
                : attachment
        )
    );
    return { ...event, attachments };
}

/** Fills `previewUrl` on the picture and comment events; every other event goes out as it came. */
export function withArtifactPreviews<T extends CardEventDTO>(
    events: T[]
): Promise<T[]> {
    return Promise.all(
        events.map(async (event) => {
            if (event.type === "comment") {
                return (await withCommentPreviews(event)) as T;
            }
            if (
                event.type !== "artifact" ||
                event.artifact.kind !== "image" ||
                event.artifact.expiredAt !== null
            ) {
                return event;
            }
            const previewUrl = await signPreview(
                artifactImagePath({
                    boardId: event.boardId,
                    cardId: event.cardId,
                    eventId: event.id,
                    contentType: event.artifact.contentType,
                })
            );
            return { ...event, artifact: { ...event.artifact, previewUrl } };
        })
    );
}
