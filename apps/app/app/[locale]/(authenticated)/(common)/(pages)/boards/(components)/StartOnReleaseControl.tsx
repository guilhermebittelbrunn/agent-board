"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { Spinner } from "@repo/design-system/components/ui/spinner";
import { isHeldByDependencies } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type StartOnReleaseControlProps = {
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    isSaving: boolean;
    /** Says whose credential the mark uses, next to the button that sets it. */
    showHint?: boolean;
    /** Absent for who cannot trigger a stage: the mark is then only read. */
    onToggle?: (card: CardDTO, enabled: boolean) => void;
};

// Not `loading`: a disabled button drops the keyboard focus while it saves.
function ToggleButton({
    card,
    boardsDictionary,
    isSaving,
    onToggle,
}: Required<Omit<StartOnReleaseControlProps, "showHint">>) {
    const copy = boardsDictionary.board.startOnRelease;
    const marked = card.startOnRelease != null;
    return (
        <Button
            aria-busy={isSaving || undefined}
            aria-disabled={isSaving || undefined}
            aria-label={fillMessage(marked ? copy.undoAria : copy.markAria, {
                title: card.title,
            })}
            icon={isSaving ? <Spinner aria-hidden="true" /> : undefined}
            onClick={() => {
                if (!isSaving) {
                    onToggle(card, !marked);
                }
            }}
            size="sm"
            type="button"
            variant={marked ? "ghost" : "outline"}
        >
            {marked ? copy.undo : copy.mark}
        </Button>
    );
}

/** "Start when released": who marked the card, and the button that marks or undoes it. */
export function StartOnReleaseControl({
    card,
    boardsDictionary,
    isSaving,
    showHint,
    onToggle,
}: StartOnReleaseControlProps) {
    const mark = card.startOnRelease ?? null;
    if (mark === null && !(onToggle && isHeldByDependencies(card))) {
        return null;
    }
    const copy = boardsDictionary.board.startOnRelease;
    // With no blocker left, only the approval keeps a marked card from starting.
    const waiting =
        card.blockers.length === 0 && !card.ready
            ? copy.waitingApproval
            : copy.waiting;

    return (
        <span className="flex flex-wrap items-center gap-2">
            {mark ? (
                <span className="break-words text-muted-foreground text-xs">
                    {fillMessage(waiting, { login: mark.login })}
                </span>
            ) : null}
            {onToggle ? (
                <ToggleButton
                    boardsDictionary={boardsDictionary}
                    card={card}
                    isSaving={isSaving}
                    onToggle={onToggle}
                />
            ) : null}
            {showHint && onToggle && mark === null ? (
                <span className="text-muted-foreground text-xs">
                    {copy.hint}
                </span>
            ) : null}
        </span>
    );
}
