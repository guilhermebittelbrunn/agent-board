"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    type BoardConfig,
    backlogApprovalRefusal,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BacklogApproveButtonProps = {
    card: CardDTO;
    backlog: Pick<BoardConfig["backlog"], "approvableStatus">;
    canApprove: boolean;
    isApproving: boolean;
    boardsDictionary: BoardsDictionary;
    /** Id of the element that says why the button is disabled. */
    reasonId: string;
    onApprove: (card: CardDTO) => void;
};

/** Whether the card is one the panel could approve once its blocker is gone. */
export function isApprovableFromPanel(
    card: CardDTO,
    backlog: Pick<BoardConfig["backlog"], "approvableStatus">
): boolean {
    return (
        card.lane === "tasks" &&
        !card.orphan &&
        card.specApproval === null &&
        (card.spec.status === backlog.approvableStatus ||
            card.blockers[0]?.reason === "frontmatter_invalid")
    );
}

/** "Approve" for a backlog spec: enabled when the API would accept it, disabled next to its reason otherwise. */
export function BacklogApproveButton({
    card,
    backlog,
    canApprove,
    isApproving,
    boardsDictionary,
    reasonId,
    onApprove,
}: BacklogApproveButtonProps) {
    if (!(canApprove && isApprovableFromPanel(card, backlog))) {
        return null;
    }
    const notReadyCopy = boardsDictionary.board.notReady;
    const blocked = backlogApprovalRefusal(card, backlog) !== null;

    return (
        <Button
            aria-describedby={blocked ? reasonId : undefined}
            aria-label={fillMessage(notReadyCopy.approveAria, {
                title: card.title,
            })}
            disabled={blocked}
            loading={isApproving}
            onClick={() => onApprove(card)}
            size="sm"
            type="button"
        >
            {notReadyCopy.approve}
        </Button>
    );
}
