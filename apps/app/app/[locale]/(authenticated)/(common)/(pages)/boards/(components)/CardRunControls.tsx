"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { cardRunActions, effectiveLimits } from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardTurnBadge } from "./CardTurnBadge";
import { cardRunReason } from "./cardRunReason";

export type CardRunCommand = "rerun" | "approve" | "stop";

type CardRunControlsProps = {
    card: CardDTO;
    board: Pick<BoardViewDTO, "config" | "executor"> &
        Partial<Pick<BoardViewDTO, "flowSettings">>;
    /** The person can trigger stages on this board. */
    canTrigger: boolean;
    boardsDictionary: BoardsDictionary;
    onCommand: (card: CardDTO, command: CardRunCommand) => void;
    /** The card detail already shows the orphan badge next to the column. */
    showOrphan?: boolean;
    /** A spec draft shows its own writing status instead of the card state. */
    showState?: boolean;
};

/** State, rework loop, why the card stopped and the run buttons, on the board and the card. */
export function CardRunControls({
    card,
    board,
    canTrigger,
    boardsDictionary,
    onCommand,
    showOrphan = true,
    showState = true,
}: CardRunControlsProps) {
    const cardCopy = boardsDictionary.board.card;
    const actionsCopy = cardCopy.runActions;
    const actions = cardRunActions(card, {
        canTrigger,
        executorAvailable: board.executor !== null,
    });
    const reason = cardRunReason(card, board.config, boardsDictionary);
    const buttons = [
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
        actions.stop
            ? {
                  command: "stop" as const,
                  label: actionsCopy.stop,
                  aria: actionsCopy.stopAria,
                  variant: "outline" as const,
              }
            : null,
    ].filter((button) => button !== null);

    return (
        <div className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-1">
                {showState ? (
                    <CardTurnBadge
                        boardsDictionary={boardsDictionary}
                        card={card}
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
            </div>
            {reason ? (
                <p className="text-pretty text-muted-foreground text-xs leading-snug">
                    {reason}
                </p>
            ) : null}
            {buttons.length > 0 ? (
                <div
                    className="flex flex-wrap gap-1.5"
                    data-run-controls={card.id}
                >
                    {buttons.map((button) => (
                        <Button
                            aria-label={fillMessage(button.aria, {
                                title: card.title,
                            })}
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
            ) : null}
        </div>
    );
}
