import {
    type BoardConfig,
    type CardContinueRefusal,
    type CardLastRun,
    cardContinueRefusal,
    describeFailure,
    type FailureAction,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { RUN_SESSION_RETENTION_MS, runOutcomeLabel } from "./cardRunLabels";
import { cardRunReason } from "./cardRunReason";

export type CardFailure = {
    runId: string;
    title: string;
    body: string | null;
    /** The action worth highlighting for this person; `null` when none of them would help. */
    suggested: FailureAction | null;
};

type OfferContext = {
    lastRun: CardLastRun;
    canRerun: boolean;
    isMine: boolean;
    continueRefusal: CardContinueRefusal | null;
    now: Date;
};

/** A cloud or fake run records no session, and neither does one that never started. */
function mayHaveSessionLog(lastRun: CardLastRun, now: Date): boolean {
    const { executor, finishedAt } = lastRun;
    const recorded = executor === undefined || executor === "local";
    return (
        recorded &&
        (finishedAt === null ||
            now.getTime() - Date.parse(finishedAt) <= RUN_SESSION_RETENTION_MS)
    );
}

function offeredAction(
    action: FailureAction,
    context: OfferContext
): FailureAction | null {
    switch (action) {
        case "rerun":
            return context.canRerun ? "rerun" : null;
        case "continue":
            return context.canRerun &&
                context.isMine &&
                context.continueRefusal === null
                ? "continue"
                : offeredAction("open_log", context);
        case "open_log":
            return mayHaveSessionLog(context.lastRun, context.now)
                ? "open_log"
                : null;
        case "open_runners":
        case "open_scheduled_tasks":
            return context.isMine ? action : null;
        default:
            return action;
    }
}

/** What a failed card explains and suggests; `null` for a card that shows no failure. */
export function cardFailureOf(
    card: CardDTO,
    config: Pick<BoardConfig, "limits" | "stages">,
    boardsDictionary: BoardsDictionary,
    person: { canRerun: boolean; currentUserId: string | undefined }
): CardFailure | null {
    const { lastRun } = card;
    if (
        card.state !== "failed" ||
        card.activeRunId !== null ||
        !(card.lane === "stage" || card.lane === "drafts") ||
        lastRun === null ||
        lastRun.stageKey !== card.stageKey
    ) {
        return null;
    }
    const now = new Date();
    const { action } = describeFailure(lastRun);
    const { triggeredBy } = lastRun;
    // Without both ids (an older run, an account still loading) the person is taken as the owner.
    const isMine =
        !(triggeredBy && person.currentUserId) ||
        triggeredBy.userId === person.currentUserId;
    const fixedByOwner =
        action === "open_runners" || action === "open_scheduled_tasks";
    return {
        runId: lastRun.id,
        title: runOutcomeLabel(lastRun, boardsDictionary.cardDetail.runs),
        body:
            fixedByOwner && !isMine
                ? fillMessage(
                      boardsDictionary.board.card.runReason.ownedByOther,
                      { login: triggeredBy?.login ?? "" }
                  )
                : cardRunReason(card, config, boardsDictionary),
        suggested: offeredAction(action, {
            lastRun,
            canRerun: person.canRerun,
            isMine,
            continueRefusal: cardContinueRefusal(card, now),
            now,
        }),
    };
}
