import { effectiveConfig, type RunPerson } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { cardIdFor } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { type Board, pumpBoard, type StopResult } from "./orchestrator";

/**
 * Starts now a run that waits for its time, the usage limit's or a retry's. Only the person
 * who triggered it may, because it also lifts the hold on that person's runners.
 */
export async function runWaitingStageNow(input: {
    board: Board;
    slug: string;
    by: RunPerson;
    now?: Date;
}): Promise<StopResult> {
    const now = input.now ?? new Date();
    const cardId = cardIdFor(input.board.id, input.slug);
    const card = await cardRepository.findById(cardId);
    if (card === null || card.boardId !== input.board.id) {
        return {
            ok: false,
            code: "CARD_NOT_FOUND",
            status: HTTP_STATUS.NOT_FOUND,
        };
    }
    const run =
        card.activeRunId === null
            ? null
            : await runRepository.findById(card.activeRunId);
    if (run === null || !run.active) {
        return {
            ok: false,
            code: "CARD_RUN_NOT_ACTIVE",
            status: HTTP_STATUS.CONFLICT,
        };
    }
    if (run.triggeredBy.userId !== input.by.userId) {
        return {
            ok: false,
            code: "CARD_RUN_NOT_OWNED",
            status: HTTP_STATUS.FORBIDDEN,
        };
    }
    await runnerRepository.clearUsageHold(input.by.userId, now);
    const started = await runRepository.startNow({
        cardId,
        by: input.by,
        now,
        stageTimeoutMinutes: effectiveConfig(input.board).limits
            .stageTimeoutMinutes,
    });
    if (!started.ok) {
        return started;
    }
    if (started.queued) {
        await pumpBoard(input.board, now);
    }
    const stored = await cardRepository.findById(cardId);
    return stored
        ? { ok: true, card: stored }
        : { ok: false, code: "CARD_NOT_FOUND", status: HTTP_STATUS.NOT_FOUND };
}
