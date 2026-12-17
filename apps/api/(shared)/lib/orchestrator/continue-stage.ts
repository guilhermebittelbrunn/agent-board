import { cardContinueRefusal, type RunPerson } from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { isRunnerAvailable } from "@/(shared)/lib/runner/runner-claim";
import { cardIdFor } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { runnerRepository } from "@/(shared)/repositories/runner.repository";
import { continueRefusalCode, planContinue } from "./decide";
import {
    type Board,
    pumpBoard,
    readBack,
    type TriggerResult,
} from "./orchestrator";

const refuse = (code: string, status: number): TriggerResult => ({
    ok: false,
    code,
    status,
});

/**
 * Queues a new run of the stage that hit the turn limit, tied to the runner that kept its
 * session. The runner's owner is checked before its availability, so nobody learns whether
 * another person's runner is online.
 */
export async function continueStage(input: {
    board: Board;
    slug: string;
    by: RunPerson;
    now?: Date;
}): Promise<TriggerResult> {
    const now = input.now ?? new Date();
    const cardId = cardIdFor(input.board.id, input.slug);
    const notFound = refuse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    const card = await cardRepository.findById(cardId);
    if (card === null || card.boardId !== input.board.id) {
        return notFound;
    }
    if (card.activeRunId !== null) {
        return refuse("CARD_RUN_ACTIVE", HTTP_STATUS.CONFLICT);
    }
    const refusal = cardContinueRefusal(card, now);
    if (refusal !== null) {
        return refuse(continueRefusalCode(refusal), HTTP_STATUS.CONFLICT);
    }
    const previous = card.lastRun
        ? await runRepository.findById(card.lastRun.id)
        : null;
    if (previous?.runnerId == null) {
        return refuse("CARD_CONTINUE_UNAVAILABLE", HTTP_STATUS.CONFLICT);
    }
    const runner = await runnerRepository.findById(previous.runnerId);
    if (runner !== null && runner.userId !== input.by.userId) {
        return refuse("CARD_CONTINUE_NOT_OWNED", HTTP_STATUS.FORBIDDEN);
    }
    if (runner === null || !isRunnerAvailable(runner, now)) {
        return refuse("CARD_CONTINUE_RUNNER_UNAVAILABLE", HTTP_STATUS.CONFLICT);
    }
    const queued = await runRepository.enqueueOnCard(cardId, (current) =>
        planContinue(current, {
            previous,
            config: input.board.config,
            by: input.by,
            now,
        })
    );
    if (!queued.ok) {
        return queued;
    }
    await pumpBoard(input.board, now);
    const stored = await readBack(queued.cardId, queued.runId);
    return stored ? { ok: true, ...stored } : notFound;
}
