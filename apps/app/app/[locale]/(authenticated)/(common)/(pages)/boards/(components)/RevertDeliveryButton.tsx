"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    canOfferDeliveryRevert,
    canTriggerStages,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { useState } from "react";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { RevertDeliveryDialog } from "./RevertDeliveryDialog";

type RevertDeliveryButtonProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
};

export function RevertDeliveryButton({
    board,
    card,
    boardsDictionary,
}: RevertDeliveryButtonProps) {
    const [open, setOpen] = useState(false);
    const offered =
        canTriggerStages(board.access.effectiveRole) &&
        canOfferDeliveryRevert(card);
    // An open dialog outlives the offer, so a refetch in the middle of a request keeps the reason.
    if (!(offered || open)) {
        return null;
    }
    return (
        <>
            <Button
                className="w-fit"
                onClick={() => setOpen(true)}
                size="sm"
                type="button"
                variant="outline"
            >
                {boardsDictionary.cardDetail.pullRequest.revert.action}
            </Button>
            {open ? (
                <RevertDeliveryDialog
                    board={board}
                    boardsDictionary={boardsDictionary}
                    card={card}
                    onClose={() => setOpen(false)}
                />
            ) : null}
        </>
    );
}
