import { Button } from "@repo/design-system/components/ui/button";
import {
    Tooltip,
    TooltipContent,
    TooltipTrigger,
} from "@repo/design-system/components/ui/tooltip";
import type { CycleMoveDirection } from "@repo/kanban-contract";
import { ArrowDownIcon, ArrowUpIcon, CircleMinusIcon } from "lucide-react";
import type { ReactNode } from "react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import type { CycleProgressRow } from "./cycleProgress";

type CycleQueueActionsProps = {
    row: CycleProgressRow;
    boardsDictionary: BoardsDictionary;
    onMove: (direction: CycleMoveDirection, over: string) => void;
    onRemove: (opener: HTMLButtonElement) => void;
};

function QueueButton({
    label,
    name,
    unavailable = false,
    onClick,
    children,
}: {
    label: string;
    name: string;
    unavailable?: boolean;
    onClick: (button: HTMLButtonElement) => void;
    children: ReactNode;
}) {
    return (
        <Tooltip>
            <TooltipTrigger asChild>
                {/* `aria-disabled` rather than `disabled`, so a keyboard user who moved an item to the end keeps the focus. */}
                <Button
                    aria-disabled={unavailable || undefined}
                    aria-label={name}
                    className="aria-disabled:pointer-events-none aria-disabled:opacity-50"
                    onClick={(event) => {
                        if (!unavailable) {
                            onClick(event.currentTarget);
                        }
                    }}
                    size="icon-sm"
                    type="button"
                    variant="ghost"
                >
                    {children}
                </Button>
            </TooltipTrigger>
            <TooltipContent>{label}</TooltipContent>
        </Tooltip>
    );
}

export function CycleQueueActions({
    row,
    boardsDictionary,
    onMove,
    onRemove,
}: CycleQueueActionsProps) {
    const queueCopy = boardsDictionary.cycles.detail.progress.queue;
    const values = { title: row.title };
    const { up, down } = row.neighbors;

    return (
        <div className="flex items-center gap-0.5 pointer-coarse:gap-3">
            <QueueButton
                label={queueCopy.up}
                name={fillMessage(queueCopy.upAria, values)}
                onClick={() => up !== null && onMove("up", up)}
                unavailable={up === null}
            >
                <ArrowUpIcon aria-hidden />
            </QueueButton>
            <QueueButton
                label={queueCopy.down}
                name={fillMessage(queueCopy.downAria, values)}
                onClick={() => down !== null && onMove("down", down)}
                unavailable={down === null}
            >
                <ArrowDownIcon aria-hidden />
            </QueueButton>
            <QueueButton
                label={queueCopy.remove}
                name={fillMessage(queueCopy.removeAria, values)}
                onClick={onRemove}
            >
                <CircleMinusIcon aria-hidden />
            </QueueButton>
        </div>
    );
}
