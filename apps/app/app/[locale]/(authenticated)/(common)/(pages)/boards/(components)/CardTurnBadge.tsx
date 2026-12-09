"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { displayCardState } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { GitPullRequestIcon, PauseIcon } from "lucide-react";
import { useNow } from "@/shared/hooks/useNow";
import { useFormatDisplayTime } from "@/shared/lib/formatDisplayDateTime";
import { useBoardDispatchPause } from "../(hooks)/useBoardDispatchPause";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardStateBadge } from "./CardStateBadge";
import {
    type CardTurnStatus,
    cardTurnStatus,
    needsClock,
    retryWhen,
} from "./cardTurnStatus";
import { TurnActorIcon } from "./TurnActorIcon";
import { cardTurnActor } from "./turnActor";

const RETRY_TICK_MS = 5000;

type CardTurnBadgeProps = {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    requireChecks: boolean;
};

function waitingLabel(
    status: Extract<
        CardTurnStatus,
        { kind: "retry" | "queued" | "waiting_runner" }
    >,
    boardsDictionary: BoardsDictionary
): string {
    const cardCopy = boardsDictionary.board.card;
    if (status.kind === "retry") {
        return fillMessage(cardCopy.turn.retry, {
            when: retryWhen(status.inMs, boardsDictionary),
        });
    }
    return status.kind === "queued"
        ? cardCopy.states.queued
        : cardCopy.turn.waitingRunner;
}

/** The card state told as whose move it is: the runner's, a runner yet to come, or yours. */
export function CardTurnBadge({
    card,
    boardsDictionary,
    requireChecks,
}: CardTurnBadgeProps) {
    const now = useNow(needsClock(card) ? RETRY_TICK_MS : null);
    const formatTime = useFormatDisplayTime();
    const dispatchPaused = useBoardDispatchPause(card.boardId) !== null;
    const status = cardTurnStatus(card, now, { dispatchPaused, requireChecks });
    const cardCopy = boardsDictionary.board.card;
    const dataAttributes = {
        "data-card-state": displayCardState(card),
        "data-card-turn": status.kind,
    };

    switch (status.kind) {
        case "running":
            return (
                <Badge
                    {...dataAttributes}
                    className="max-w-full"
                    dot
                    pulse
                    variant="info"
                >
                    <TurnActorIcon actor={cardTurnActor(status.kind)} />
                    <span className="truncate">
                        {status.runnerName
                            ? fillMessage(cardCopy.turn.running, {
                                  runner: status.runnerName,
                              })
                            : cardCopy.states.running}
                    </span>
                </Badge>
            );
        case "usage_limit":
            return (
                <Badge {...dataAttributes} variant="warning">
                    <TurnActorIcon actor={cardTurnActor(status.kind)} />
                    <span suppressHydrationWarning>
                        {fillMessage(cardCopy.turn.usageLimit, {
                            time: formatTime(status.resumeAt),
                        })}
                    </span>
                </Badge>
            );
        case "dispatch_paused":
            return (
                <Badge {...dataAttributes} variant="warning">
                    <PauseIcon aria-hidden />
                    <span>{cardCopy.turn.dispatchPaused}</span>
                </Badge>
            );
        case "retry":
        case "queued":
        case "waiting_runner":
            return (
                <Badge {...dataAttributes} variant="neutral">
                    <TurnActorIcon actor={cardTurnActor(status.kind)} />
                    <span suppressHydrationWarning>
                        {waitingLabel(status, boardsDictionary)}
                    </span>
                </Badge>
            );
        case "your_turn":
            return (
                <Badge
                    {...dataAttributes}
                    className="font-semibold"
                    dot
                    variant="warning"
                >
                    <TurnActorIcon actor={cardTurnActor(status.kind)} />
                    {cardCopy.turn.yourTurn}
                </Badge>
            );
        case "pull_request_open":
            return (
                <Badge {...dataAttributes} dot variant="neutral">
                    <GitPullRequestIcon aria-hidden />
                    {cardCopy.turn.pullRequestOpen}
                </Badge>
            );
        case "failed":
            return (
                <CardStateBadge
                    boardsDictionary={boardsDictionary}
                    state="failed"
                />
            );
        default:
            return (
                <CardStateBadge
                    boardsDictionary={boardsDictionary}
                    state={status.state}
                />
            );
    }
}
