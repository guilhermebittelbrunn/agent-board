import {
    type BoardActivityDetail,
    boardActivityDetailSchema,
    type CardAction,
    type RequestedExecutor,
    type RunModelChoice,
} from "@repo/kanban-contract";
import type { UserDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import type { BoardMemberRecord } from "../mappers/board-member.mapper";
import type { CardRecord } from "../mappers/card.mapper";
import { boardActivityRepository } from "../repositories/board-activity.repository";
import { cardEventRepository } from "../repositories/card-event.repository";

type Actor = {
    profile: Pick<UserDTO, "id">;
    member: Pick<BoardMemberRecord, "login">;
};

const personOf = (actor: Actor) => ({
    userId: actor.profile.id,
    login: actor.member.login,
});

// Both writers swallow failures: the person's action has already happened, and a 500 would
// make the app undo on screen a change that went through.

/** The card as it sits after the action: its lane and stage file the event under the right group. */
export async function recordCardAction(
    actor: Actor,
    card: Pick<CardRecord, "id" | "boardId" | "lane" | "stageKey">,
    action: CardAction,
    detail?: {
        requestedExecutor?: RequestedExecutor;
        modelOverride?: RunModelChoice | null;
        infraPendingText?: string;
        suggestion?: { title: string; draftSlug: string | null };
    }
): Promise<void> {
    try {
        await cardEventRepository.appendPersonAction({
            boardId: card.boardId,
            cardId: card.id,
            stageKey: card.stageKey,
            lane: card.lane,
            type: "action",
            author: { kind: "person", ...personOf(actor) },
            action,
            requestedExecutor:
                detail?.requestedExecutor === "auto"
                    ? null
                    : (detail?.requestedExecutor ?? null),
            modelOverride: detail?.modelOverride ?? null,
            ...(detail?.infraPendingText
                ? { infraPending: [detail.infraPendingText] }
                : {}),
            ...(detail?.suggestion ? { suggestion: detail.suggestion } : {}),
        });
    } catch (error) {
        // Only the error name: a Firestore message echoes document paths and payloads.
        logEvent("activity-log", "card-action-failed", {
            action,
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}

/** A detail carrying a field the contract does not know, a secret included, is never stored. */
export async function recordBoardActivity(
    actor: Actor & { boardId: string },
    detail: BoardActivityDetail,
    now: Date = new Date()
): Promise<void> {
    const parsed = boardActivityDetailSchema.safeParse(detail);
    if (!parsed.success) {
        logEvent("activity-log", "board-activity-invalid", {
            kind: detail.kind,
        });
        return;
    }
    try {
        await boardActivityRepository.append({
            boardId: actor.boardId,
            actor: personOf(actor),
            detail: parsed.data,
            now,
        });
    } catch (error) {
        logEvent("activity-log", "board-activity-failed", {
            kind: detail.kind,
            reason: error instanceof Error ? error.name : "unknown",
        });
    }
}
