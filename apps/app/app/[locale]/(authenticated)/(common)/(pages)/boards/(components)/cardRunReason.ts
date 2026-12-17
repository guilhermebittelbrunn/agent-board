import {
    type BoardConfig,
    type CardLastRun,
    cardContinueRefusal,
    isAwaitingApproval,
    RUN_CONTINUE_WINDOW_MS,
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
    if (card.state !== "failed") {
        return null;
    }
    return failureReason(card, lastRun, config, boardsDictionary);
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

const MS_PER_HOUR = 3_600_000;

/** What "Continuar" means for this card; `null` when the card has no kept session to continue. */
function continueReason(
    card: CardDTO,
    lastRun: CardLastRun,
    boardsDictionary: BoardsDictionary
): string | null {
    const reasonCopy = boardsDictionary.board.card.runReason;
    const refusal = cardContinueRefusal(card, new Date());
    if (refusal === "limit_reached") {
        return reasonCopy.continueLimit;
    }
    if (refusal === "expired") {
        return fillMessage(reasonCopy.continueExpired, {
            hours: RUN_CONTINUE_WINDOW_MS / MS_PER_HOUR,
        });
    }
    if (refusal !== null || !lastRun.continuation) {
        return null;
    }
    return fillMessage(reasonCopy.continueOn, {
        runner: lastRun.continuation.runnerName,
        login: lastRun.continuation.ownerLogin,
    });
}

function failureReason(
    card: CardDTO,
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
        const base = fillMessage(reasonCopy.turnLimit, {
            turns: config.limits.maxTurnsPerStage,
        });
        const extra = continueReason(card, lastRun, boardsDictionary);
        return extra === null ? base : `${base} ${extra}`;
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
    if (lastRun.endReason === "sandbox_unavailable") {
        return reasonCopy.sandboxUnavailable;
    }
    if (lastRun.endReason === "no_credential") {
        return fillMessage(reasonCopy.noCredential, {
            column: columnOf(config, lastRun, boardsDictionary),
        });
    }
    return null;
}
