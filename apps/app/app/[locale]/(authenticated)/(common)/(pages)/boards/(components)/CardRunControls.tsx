"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import {
    type CardContinueRefusal,
    cardContinueRefusal,
    cardRunActions,
    effectiveLimits,
    pullRequestRequiresChecks,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardFailureNotice } from "./CardFailureNotice";
import { CardTurnBadge } from "./CardTurnBadge";
import { cardFailureOf } from "./cardFailure";
import { cardRunReason } from "./cardRunReason";

export type CardRunCommand =
    | "rerun"
    | "approve"
    | "revise"
    | "stop"
    | "run_now"
    | "continue";

type CardRunControlsProps = {
    card: CardDTO;
    board: Pick<BoardViewDTO, "config" | "executor"> &
        Partial<Pick<BoardViewDTO, "flowSettings">>;
    /** The person can trigger stages on this board. */
    canTrigger: boolean;
    /** Tells a failure of the person's own runner or credential from someone else's. */
    currentUserId?: string;
    boardsDictionary: BoardsDictionary;
    onCommand: (card: CardDTO, command: CardRunCommand) => void;
    /** The card detail already shows the orphan badge next to the column. */
    showOrphan?: boolean;
    /** A spec draft shows its own writing status instead of the card state. */
    showState?: boolean;
    /** Badges and buttons share one right-aligned row, with the reason under it. */
    inline?: boolean;
};

type RunActionsCopy = BoardsDictionary["board"]["card"]["runActions"];

/** While a usage limit wait lasts, "Parar" reads as cancelling the wait and "Rodar agora" appears. */
function runButtons(
    actions: ReturnType<typeof cardRunActions>,
    actionsCopy: RunActionsCopy,
    waitsForUsageLimit: boolean,
    continueRefusal: CardContinueRefusal | null
) {
    return [
        actions.rerun && continueRefusal !== "not_continuable"
            ? {
                  command: "continue" as const,
                  label: actionsCopy.continue,
                  aria: actionsCopy.continueAria,
                  variant: "default" as const,
                  disabled: continueRefusal !== null,
              }
            : null,
        actions.approve
            ? {
                  command: "approve" as const,
                  label: actionsCopy.approve,
                  aria: actionsCopy.approveAria,
                  variant: "default" as const,
              }
            : null,
        actions.rerun
            ? {
                  command: "rerun" as const,
                  label: actionsCopy.rerun,
                  aria: actionsCopy.rerunAria,
                  variant: "outline" as const,
              }
            : null,
        actions.stop && waitsForUsageLimit
            ? {
                  command: "run_now" as const,
                  label: actionsCopy.runNow,
                  aria: actionsCopy.runNowAria,
                  variant: "default" as const,
              }
            : null,
        actions.stop
            ? {
                  command: "stop" as const,
                  label: waitsForUsageLimit
                      ? actionsCopy.cancelWait
                      : actionsCopy.stop,
                  aria: waitsForUsageLimit
                      ? actionsCopy.cancelWaitAria
                      : actionsCopy.stopAria,
                  variant: "outline" as const,
              }
            : null,
    ].filter((button) => button !== null);
}

function RunBadges({
    card,
    board,
    boardsDictionary,
    showOrphan,
    showState,
}: Pick<CardRunControlsProps, "card" | "board" | "boardsDictionary"> & {
    showOrphan: boolean;
    showState: boolean;
}) {
    const cardCopy = boardsDictionary.board.card;
    return (
        <>
            {showState ? (
                <CardTurnBadge
                    boardsDictionary={boardsDictionary}
                    card={card}
                    requireChecks={pullRequestRequiresChecks(board.config)}
                />
            ) : null}
            {card.lane === "stage" && card.reworkLoops > 0 ? (
                <Badge className="tabular-nums" variant="neutral">
                    {fillMessage(cardCopy.reworkLoop, {
                        loop: card.reworkLoops,
                        max: board.config.limits.maxReworkLoops,
                    })}
                </Badge>
            ) : null}
            {card.retries > 0 && card.activeRunId !== null ? (
                <Badge className="tabular-nums" variant="neutral">
                    {fillMessage(cardCopy.retryAttempt, {
                        attempt: card.retries + 1,
                        max: effectiveLimits(board).maxStageRetries + 1,
                    })}
                </Badge>
            ) : null}
            {showOrphan && card.orphan ? (
                <Badge variant="outline">{cardCopy.orphan}</Badge>
            ) : null}
        </>
    );
}

/** State, rework loop, why the card stopped and the run buttons, on the board and the card. */
export function CardRunControls({
    card,
    board,
    canTrigger,
    currentUserId,
    boardsDictionary,
    onCommand,
    showOrphan = true,
    showState = true,
    inline = false,
}: CardRunControlsProps) {
    const cardCopy = boardsDictionary.board.card;
    const actionsCopy = cardCopy.runActions;
    const actions = cardRunActions(card, {
        canTrigger,
        executorAvailable: board.executor !== null,
    });
    const failure = cardFailureOf(card, board.config, boardsDictionary, {
        canRerun: actions.rerun,
        currentUserId,
    });
    const reason = failure
        ? null
        : cardRunReason(card, board.config, boardsDictionary);
    const now = new Date();
    const waitsForUsageLimit =
        card.activeRun?.waitsForUsageLimit === true &&
        card.activeRun.notBefore !== null &&
        Date.parse(card.activeRun.notBefore) > now.getTime();
    const buttons = runButtons(
        actions,
        actionsCopy,
        waitsForUsageLimit,
        cardContinueRefusal(card, now)
    );

    const badges = (
        <RunBadges
            board={board}
            boardsDictionary={boardsDictionary}
            card={card}
            showOrphan={showOrphan}
            showState={showState}
        />
    );
    const notice = failure ? (
        <CardFailureNotice
            boardsDictionary={boardsDictionary}
            buttons={buttons}
            card={card}
            className={inline ? "w-full md:max-w-md" : undefined}
            failure={failure}
            onCommand={(command) => onCommand(card, command)}
        />
    ) : null;
    const buttonRow =
        buttons.length > 0 && !failure ? (
            <div
                className={cn(
                    "flex flex-wrap gap-1.5",
                    inline && "max-md:w-full max-md:*:flex-1 md:justify-end"
                )}
                data-run-controls={card.id}
            >
                {buttons.map((button) => (
                    <Button
                        aria-label={fillMessage(button.aria, {
                            title: card.title,
                        })}
                        disabled={"disabled" in button && button.disabled}
                        key={button.command}
                        onClick={() => onCommand(card, button.command)}
                        size="sm"
                        type="button"
                        variant={button.variant}
                    >
                        {button.label}
                    </Button>
                ))}
            </div>
        ) : null;
    const reasonText = reason ? (
        <p
            className={cn(
                "text-pretty text-muted-foreground text-xs leading-snug",
                inline && "md:max-w-xs md:text-right"
            )}
        >
            {reason}
        </p>
    ) : null;

    if (inline) {
        return (
            <div className="flex flex-col items-stretch gap-2 md:items-end">
                <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
                    {badges}
                    {buttonRow}
                </div>
                {notice}
                {reasonText}
            </div>
        );
    }

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1">{badges}</div>
            {notice}
            {reasonText}
            {buttonRow}
        </div>
    );
}
