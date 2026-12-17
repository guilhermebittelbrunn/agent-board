"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    canTriggerStages,
    cardReopenRefusal,
    findStageConfig,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO } from "@repo/sdk/src/types";
import { Trash2Icon } from "lucide-react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { useCardDiscardDialogs } from "./useCardDiscardDialogs";

type CardDiscardBannerProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
};

/** Why the card left the flow, who did it, and the way back for who can trigger a stage. */
export function CardDiscardBanner({
    board,
    card,
    boardsDictionary,
}: CardDiscardBannerProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const { onReopen, dialogs } = useCardDiscardDialogs({
        board,
        boardsDictionary,
    });
    const { discard } = card;
    if (discard === null) {
        return null;
    }
    const copy = boardsDictionary.cardDetail.discard;
    const date = formatDateTime(discard.at);
    const stageName = (key: string) =>
        findStageConfig(board.config, key)?.column ?? key;
    const origin =
        discard.by.kind === "agent"
            ? fillMessage(copy.byAgent, {
                  stage: stageName(discard.by.stageKey),
                  date,
              })
            : fillMessage(copy.byPerson, { login: discard.by.login, date });
    const canReopen =
        canTriggerStages(board.access.effectiveRole) &&
        cardReopenRefusal(card) === null;

    return (
        <section
            aria-label={discard.pending ? copy.pendingTitle : copy.title}
            className="flex flex-wrap items-start gap-x-3 gap-y-2 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm"
        >
            <Trash2Icon
                aria-hidden
                className="mt-0.5 size-4 shrink-0 text-muted-foreground"
            />
            <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <p className="font-medium">
                    {discard.pending ? copy.pendingTitle : copy.title}
                </p>
                <p className="text-pretty break-words">
                    {fillMessage(copy.reason, { reason: discard.reason })}
                </p>
                <p
                    className="text-muted-foreground text-xs"
                    suppressHydrationWarning
                >
                    {origin}
                </p>
                {discard.pending ? (
                    <p className="text-muted-foreground text-xs">
                        {fillMessage(copy.pending, {
                            stage: stageName(
                                board.config.discard.via ??
                                    discard.stageKey ??
                                    ""
                            ),
                        })}
                    </p>
                ) : null}
                {discard.recorded === false ? (
                    <p className="text-warning text-xs">{copy.notRecorded}</p>
                ) : null}
            </div>
            {canReopen ? (
                <Button
                    onClick={() => onReopen?.(card)}
                    size="sm"
                    type="button"
                    variant="outline"
                >
                    {copy.reopen}
                </Button>
            ) : null}
            {dialogs}
        </section>
    );
}
