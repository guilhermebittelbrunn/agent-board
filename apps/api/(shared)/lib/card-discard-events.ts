import { logEvent } from "@repo/shared/utils/helpers/log";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";

/** Writes the timeline entry of a discard; a failure here must not undo the discard itself. */
export async function recordDiscardEvent(input: {
    card: Pick<CardRecord, "id" | "boardId" | "lane" | "stageKey">;
    author:
        | { kind: "person"; userId: string; login: string }
        | { kind: "agent"; name: string };
    reason: string;
    via: string | null;
}): Promise<void> {
    try {
        await cardEventRepository.appendAgentEvent(input.card, {
            boardId: input.card.boardId,
            cardId: input.card.id,
            stageKey: input.card.stageKey,
            lane: input.card.lane,
            type: "discarded",
            author: input.author,
            reason: input.reason,
            via: input.via,
        });
    } catch (error) {
        logEvent("activity-log", "discard-event-failed", {
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}

export async function recordReopenEvent(input: {
    card: Pick<CardRecord, "id" | "boardId" | "lane" | "stageKey">;
    author: { kind: "person"; userId: string; login: string };
    target: "stage" | "tasks";
}): Promise<void> {
    try {
        await cardEventRepository.appendAgentEvent(input.card, {
            boardId: input.card.boardId,
            cardId: input.card.id,
            stageKey: input.card.stageKey,
            lane: input.card.lane,
            type: "reopened",
            author: input.author,
            target: input.target,
        });
    } catch (error) {
        logEvent("activity-log", "reopen-event-failed", {
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}
