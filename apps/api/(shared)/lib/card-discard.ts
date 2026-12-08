import {
    type CardDiscard,
    cardDiscardRefusal,
    findDiscardStage,
    type RunPerson,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordDiscardEvent } from "@/(shared)/lib/card-discard-events";
import { onCycleItemSettled } from "@/(shared)/lib/orchestrator/cycle";
import {
    type Board,
    triggerStage,
} from "@/(shared)/lib/orchestrator/orchestrator";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";

export type DiscardCardResult =
    | { ok: true; card: CardRecord }
    | { ok: false; code: string; status: number };

const REFUSAL_STATUS = HTTP_STATUS.CONFLICT;

/**
 * Takes the card out of the flow on a person's word: straight to Discarded, or through the
 * `discard.via` stage when the board records discards. The refusal rules run again inside the
 * transaction that writes the card.
 */
export async function discardCardByPerson(input: {
    board: Board;
    card: CardRecord;
    reason: string;
    by: RunPerson;
    now: Date;
}): Promise<DiscardCardResult> {
    const { board, card, by, now } = input;
    const refusal = cardDiscardRefusal(card);
    if (refusal !== null) {
        return { ok: false, code: refusal, status: REFUSAL_STATUS };
    }
    const via = findDiscardStage(board.config);
    const discard: CardDiscard = {
        reason: input.reason,
        stageKey: card.lane === "stage" ? card.stageKey : null,
        by: { kind: "person", userId: by.userId, login: by.login },
        at: now.toISOString(),
        pending: via !== undefined,
        recorded: null,
    };

    let stored: CardRecord;
    if (via === undefined) {
        const result = await cardRepository.discard(card.id, {
            discard,
            movedByUserId: by.userId,
        });
        if (!result.ok) {
            return {
                ok: false,
                code: result.code,
                status:
                    result.code === "CARD_NOT_FOUND"
                        ? HTTP_STATUS.NOT_FOUND
                        : REFUSAL_STATUS,
            };
        }
        stored = result.card;
    } else {
        const result = await triggerStage({
            board,
            slug: card.slug,
            stageKey: via.key,
            by,
            trigger: "discard",
            discard,
            now,
        });
        if (!result.ok) {
            return result;
        }
        stored = result.card;
    }

    await recordDiscardEvent({
        card: stored,
        author: { kind: "person", userId: by.userId, login: by.login },
        reason: input.reason,
        via: via?.key ?? null,
    });
    if (card.cycleId !== null) {
        await onCycleItemSettled(board, {
            cycleId: card.cycleId,
            cardId: card.id,
            result: "stopped",
            now,
        });
    }
    return { ok: true, card: stored };
}
