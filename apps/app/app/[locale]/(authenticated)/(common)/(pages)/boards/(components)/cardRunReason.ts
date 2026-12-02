import {
    type BoardConfig,
    type CardLastRun,
    findPullRequestStage,
    isAwaitingApproval,
    runSummaryHeadline,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { stageColumnName } from "./stageColumnName";

/** Why the card is where it is, from its last run; `null` when the state says enough. */
export function cardRunReason(
    card: CardDTO,
    config: Pick<BoardConfig, "limits" | "stages">,
    boardsDictionary: BoardsDictionary
): string | null {
    const reasonCopy = boardsDictionary.board.card.runReason;
    const { lastRun } = card;
    if (
        card.activeRunId !== null ||
        lastRun === null ||
        !(card.lane === "stage" || card.lane === "drafts")
    ) {
        return null;
    }
    if (isAwaitingApproval(card)) {
        return reasonCopy.awaitingApproval;
    }
    if (lastRun.stageKey !== card.stageKey) {
        return null;
    }
    if (lastRun.endReason === "stopped") {
        return fillMessage(reasonCopy.stopped, {
            login: lastRun.stoppedByLogin ?? "",
        });
    }
    const waitsForMerge =
        card.state === "idle" &&
        lastRun.outcome === "success" &&
        card.pullRequest?.state === "open" &&
        card.stageKey === findPullRequestStage(config)?.key;
    if (waitsForMerge) {
        return reasonCopy.awaitingMerge;
    }
    if (card.state !== "failed") {
        return null;
    }
    return failureReason(lastRun, config, boardsDictionary);
}

function columnOf(
    config: Pick<BoardConfig, "stages">,
    lastRun: CardLastRun,
    boardsDictionary: BoardsDictionary
): string {
    return (
        stageColumnName(config, lastRun.stageKey, boardsDictionary) ??
        lastRun.stageKey
    );
}

function failureReason(
    lastRun: CardLastRun,
    config: Pick<BoardConfig, "limits" | "stages">,
    boardsDictionary: BoardsDictionary
): string | null {
    const reasonCopy = boardsDictionary.board.card.runReason;
    if (lastRun.endReason === "timeout") {
        return fillMessage(reasonCopy.timeout, {
            minutes: config.limits.stageTimeoutMinutes,
        });
    }
    if (lastRun.endReason === "turn_limit") {
        return fillMessage(reasonCopy.turnLimit, {
            turns: config.limits.maxTurnsPerStage,
        });
    }
    if (lastRun.endReason === "dispatch_failed") {
        return reasonCopy.dispatchFailed;
    }
    if (lastRun.endReason === "no_runner") {
        return reasonCopy.noRunner;
    }
    if (lastRun.endReason === "runner_lost") {
        return reasonCopy.runnerLost;
    }
    if (lastRun.endReason === "runner_outdated") {
        return reasonCopy.runnerOutdated;
    }
    if (lastRun.endReason === "cloud_unauthorized") {
        return fillMessage(reasonCopy.cloudUnauthorized, {
            column: columnOf(config, lastRun, boardsDictionary),
        });
    }
    if (lastRun.endReason === "cloud_rate_limited") {
        return fillMessage(reasonCopy.cloudRateLimited, {
            column: columnOf(config, lastRun, boardsDictionary),
        });
    }
    if (lastRun.endReason === "agent") {
        return runSummaryHeadline(lastRun.summary);
    }
    if (lastRun.endReason === "usage_limited") {
        return reasonCopy.usageLimited;
    }
    if (lastRun.endReason === "no_credential") {
        return fillMessage(reasonCopy.noCredential, {
            column: columnOf(config, lastRun, boardsDictionary),
        });
    }
    return null;
}
