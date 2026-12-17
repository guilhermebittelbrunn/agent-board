import {
    imageRetentionCutoff,
    imageRetentionDays,
} from "@repo/kanban-contract";
import type { CardEventDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { isFirestoreQuotaError } from "@/(shared)/infra/firestore-errors";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { boardRepository } from "@/(shared)/repositories/board.repository";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { artifactImagePath } from "./card-artifact-image";
import { deleteObjects } from "./storage";

export const ARTIFACT_RETENTION_CARDS_PER_RUN = 50;

const LANES_OUT_OF_FLOW = ["done", "discarded"] as const;

export type RetentionResult = {
    boards: number;
    cards: number;
    images: number;
    failed: number;
};

type ImageEvent = Extract<CardEventDTO, { type: "artifact" }> & {
    artifact: { kind: "image" };
};

const isImageEvent = (event: CardEventDTO): event is ImageEvent =>
    event.type === "artifact" && event.artifact.kind === "image";

/**
 * Each step is safe to repeat: objects already gone count as deleted, and the cover leaves
 * last, so a card that failed halfway still has one and comes back on the next run.
 */
async function expireCardImages(
    card: CardRecord & { coverImage: NonNullable<CardRecord["coverImage"]> },
    now: Date
): Promise<number> {
    const pending = (await cardEventRepository.listByCard(card.id))
        .filter(isImageEvent)
        .filter((event) => event.artifact.expiredAt === null);
    await deleteObjects(
        pending.map((event) =>
            artifactImagePath({
                boardId: card.boardId,
                cardId: card.id,
                eventId: event.id,
                contentType: event.artifact.contentType,
            })
        )
    );
    await cardEventRepository.markImagesExpired(
        pending.map((event) => event.id),
        now
    );
    await cardRepository.clearCover(card.id, card.coverImage.eventId, now);
    return pending.length;
}

type LaneSweep = {
    boardId: string;
    lane: (typeof LANES_OUT_OF_FLOW)[number];
    cutoff: Date;
};

async function expireLane(
    { boardId, lane, cutoff }: LaneSweep,
    now: Date,
    result: RetentionResult
): Promise<void> {
    const candidates = await cardRepository.listLeftFlowBefore(
        boardId,
        lane,
        cutoff
    );
    for (const card of candidates) {
        if (card.deletedAt !== null || card.coverImage == null) {
            continue;
        }
        if (result.cards + result.failed >= ARTIFACT_RETENTION_CARDS_PER_RUN) {
            return;
        }
        try {
            result.images += await expireCardImages(
                { ...card, coverImage: card.coverImage },
                now
            );
            result.cards += 1;
        } catch (error) {
            if (isFirestoreQuotaError(error)) {
                throw error;
            }
            result.failed += 1;
            logEvent("storage", "artifact_retention_failed", {
                cardId: card.id,
                name: error instanceof Error ? error.name : "unknown",
            });
        }
    }
}

/** Deletes the pictures of cards that left the flow before their board's retention cutoff. */
export async function expireArtifactImages(
    now: Date
): Promise<RetentionResult> {
    const result: RetentionResult = {
        boards: 0,
        cards: 0,
        images: 0,
        failed: 0,
    };
    for (const board of await boardRepository.findAll()) {
        const cutoff = imageRetentionCutoff(
            imageRetentionDays(board.config),
            now
        );
        if (cutoff === null) {
            continue;
        }
        result.boards += 1;
        for (const lane of LANES_OUT_OF_FLOW) {
            await expireLane({ boardId: board.id, lane, cutoff }, now, result);
        }
    }
    return result;
}
