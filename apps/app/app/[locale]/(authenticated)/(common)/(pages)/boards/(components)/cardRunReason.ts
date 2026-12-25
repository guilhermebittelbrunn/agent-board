import {
    type BoardConfig,
    type CardLastRun,
    cardContinueRefusal,
    describeFailure,
    type FailureCause,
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
    return PHRASE_OF_CAUSE[describeFailure(lastRun).cause]({
        card,
        lastRun,
        config,
        boardsDictionary,
        reasonCopy,
    });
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

type PhraseContext = {
    card: CardDTO;
    lastRun: CardLastRun;
    config: Pick<BoardConfig, "limits" | "stages">;
    boardsDictionary: BoardsDictionary;
    reasonCopy: BoardsDictionary["board"]["card"]["runReason"];
};

const withColumn = (
    message: string,
    { config, lastRun, boardsDictionary }: PhraseContext
) =>
    fillMessage(message, {
        column: columnOf(config, lastRun, boardsDictionary),
    });

const PHRASE_OF_CAUSE = {
    stage_failed: ({ lastRun }) => runSummaryHeadline(lastRun.summary),
    claude_unavailable: ({ reasonCopy }) => reasonCopy.claudeUnavailable,
    output_limit: ({ reasonCopy }) => reasonCopy.outputLimit,
    claude_login: ({ reasonCopy }) => reasonCopy.claudeLogin,
    claude_error: ({ reasonCopy, lastRun }) =>
        lastRun.cliError === "unknown"
            ? reasonCopy.claudeErrorUnnamed
            : fillMessage(reasonCopy.claudeError, {
                  code: lastRun.cliError ?? "",
              }),
    timeout: ({ reasonCopy, config }) =>
        fillMessage(reasonCopy.timeout, {
            minutes: config.limits.stageTimeoutMinutes,
        }),
    dispatch_failed: ({ reasonCopy }) => reasonCopy.dispatchFailed,
    stopped: ({ reasonCopy, lastRun }) =>
        fillMessage(reasonCopy.stopped, {
            login: lastRun.stoppedByLogin ?? "",
        }),
    no_runner: ({ reasonCopy }) => reasonCopy.noRunner,
    no_credential: (context) =>
        withColumn(context.reasonCopy.noCredential, context),
    turn_limit: ({ card, lastRun, config, boardsDictionary, reasonCopy }) => {
        const base = fillMessage(reasonCopy.turnLimit, {
            turns: config.limits.maxTurnsPerStage,
        });
        const extra = continueReason(card, lastRun, boardsDictionary);
        return extra === null ? base : `${base} ${extra}`;
    },
    runner_outdated: ({ reasonCopy }) => reasonCopy.runnerOutdated,
    cloud_unauthorized: (context) =>
        withColumn(context.reasonCopy.cloudUnauthorized, context),
    cloud_rate_limited: (context) =>
        withColumn(context.reasonCopy.cloudRateLimited, context),
    runner_lost: ({ reasonCopy }) => reasonCopy.runnerLost,
    usage_limited: ({ reasonCopy }) => reasonCopy.usageLimited,
    sandbox_unavailable: ({ reasonCopy }) => reasonCopy.sandboxUnavailable,
    unknown: ({ reasonCopy }) => reasonCopy.unknown,
} satisfies Record<FailureCause, (context: PhraseContext) => string | null>;
