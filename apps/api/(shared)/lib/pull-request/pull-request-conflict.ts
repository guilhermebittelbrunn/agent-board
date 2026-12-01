import {
    autoConflictHead,
    autoResolvesConflicts,
    findPullRequestStage,
    pruneConflictRuns,
    stageRunnersOf,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { chooseExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { triggerStage } from "@/(shared)/lib/orchestrator/orchestrator";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { appendBoardUpdate, pullRequestEventText } from "./pull-request-events";

export type ConflictBoard = Pick<
    BoardDTO,
    "id" | "config" | "repository" | "stageSettings"
> &
    Partial<Pick<BoardDTO, "flowSettings">>;

/**
 * Runs the conflict command on a pull request that conflicts with the base, once per head and at
 * most `MAX_AUTO_CONFLICT_RUNS` times a day. The head is marked and the run counted before the
 * run starts, so a run that fails does not start again on the same head. With no runner to take it, nothing is marked and the next check tries again. A card
 * inside a cycle is left alone: starting a run outside the cycle would take it out.
 */
export async function resolveConflictsAutomatically(
    board: ConflictBoard,
    card: CardRecord,
    now: Date
): Promise<boolean> {
    const stage = findPullRequestStage(board.config);
    const pullRequest = card.pullRequest;
    if (
        stage === undefined ||
        pullRequest === null ||
        card.lane !== "stage" ||
        card.stageKey !== stage.key ||
        card.cycleId !== null
    ) {
        return false;
    }
    const head = autoConflictHead({
        pullRequest,
        activeRunId: card.activeRunId,
        conflictCommand: stage.onConflict,
        enabled: autoResolvesConflicts(board),
        now,
    });
    if (head === null || stage.onConflict === undefined) {
        return false;
    }
    const choice = await chooseExecutorFor(
        pullRequest.dispatchAs.userId,
        now,
        stageRunnersOf(board.config, stage.key),
        { boardId: board.id, stageKey: stage.key }
    );
    if (!choice.ok) {
        return false;
    }
    let marked = false;
    await cardRepository.updatePullRequest(card.id, (stored) => {
        const current = stored.pullRequest;
        marked =
            current !== null &&
            autoConflictHead({
                pullRequest: current,
                activeRunId: stored.activeRunId,
                conflictCommand: stage.onConflict,
                enabled: true,
                now,
            }) === head;
        return marked && current !== null
            ? {
                  pullRequest: {
                      ...current,
                      conflictAttemptSha: head,
                      conflictRunsAt: [
                          ...pruneConflictRuns(
                              current.conflictRunsAt ?? [],
                              now
                          ),
                          now.toISOString(),
                      ],
                  },
              }
            : null;
    });
    if (!marked) {
        return false;
    }
    const started = await triggerStage({
        board,
        slug: card.slug,
        stageKey: stage.key,
        by: pullRequest.dispatchAs,
        trigger: "pr_conflict",
        now,
    });
    if (!started.ok) {
        logEvent("github", "pull-request-conflict-run-refused", {
            boardId: board.id,
            cardId: card.id,
            code: started.code,
        });
        return false;
    }
    await appendBoardUpdate(
        started.card,
        pullRequestEventText.conflictAuto(
            pullRequest.number,
            stage.onConflict,
            pullRequest.baseRef
        )
    );
    return true;
}
