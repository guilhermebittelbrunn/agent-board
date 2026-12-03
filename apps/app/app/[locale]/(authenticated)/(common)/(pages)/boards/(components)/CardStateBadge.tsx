import { Badge } from "@repo/design-system/components/ui/badge";
import type { CardState } from "@repo/kanban-contract";
import type { ComponentProps } from "react";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { TurnActorIcon } from "./TurnActorIcon";
import { cardStateActor } from "./turnActor";

type CardStateBadgeProps = {
    state: CardState;
    boardsDictionary: BoardsDictionary;
};

const VARIANT_OF: Record<CardState, ComponentProps<typeof Badge>["variant"]> = {
    idle: "neutral",
    queued: "neutral",
    running: "info",
    waiting_input: "warning",
    failed: "destructive",
};

export function CardStateBadge({
    state,
    boardsDictionary,
}: CardStateBadgeProps) {
    return (
        <Badge
            data-card-state={state}
            dot={state !== "idle"}
            pulse={state === "running"}
            variant={VARIANT_OF[state]}
        >
            <TurnActorIcon actor={cardStateActor(state)} />
            {boardsDictionary.board.card.states[state]}
        </Badge>
    );
}
