"use client";

import { TooltipProvider } from "@repo/design-system/components/ui/tooltip";
import useAlert from "@repo/design-system/hooks/useAlert";
import {
    type BoardConfig,
    type CycleMoveDirection,
    isCycleDriving,
} from "@repo/kanban-contract";
import type { CardDTO, CycleDTO } from "@repo/sdk/src/types";
import { type ComponentProps, useRef, useState } from "react";
import { useBoardCycleCrud } from "../(hooks)/useBoardCycleCrud";
import { fillMessage } from "./boardConfigIssueMessage";
import { CycleProgressTable } from "./CycleProgressTable";
import { CycleQueueActions } from "./CycleQueueActions";
import { cycleDependents } from "./cycleDependents";
import type { CycleProgressRow } from "./cycleProgress";
import { RemoveCycleItemDialog } from "./RemoveCycleItemDialog";

const TOOLTIP_DELAY_MS = 300;

type CycleQueueProps = Omit<
    ComponentProps<typeof CycleProgressTable>,
    "renderActions" | "titleRef"
> & {
    cycle: CycleDTO;
    cards: CardDTO[];
    backlog: Pick<BoardConfig["backlog"], "doneStatus">;
    canTrigger: boolean;
};

/** The progress table with the actions that reorder and take out pending items. */
export function CycleQueue({
    cycle,
    cards,
    backlog,
    canTrigger,
    ...tableProps
}: CycleQueueProps) {
    const { boardsDictionary, rows } = tableProps;
    const queueCopy = boardsDictionary.cycles.detail.progress.queue;
    const { successAlert } = useAlert();
    const { editCycleQueueMutation } = useBoardCycleCrud(cycle.boardId);
    const [removing, setRemoving] = useState<CycleProgressRow | null>(null);
    const [isRemoveOpen, setIsRemoveOpen] = useState(false);
    const [announcement, setAnnouncement] = useState("");
    const titleRef = useRef<HTMLHeadingElement>(null);
    const returnFocusRef = useRef<HTMLElement | null>(null);

    const editable =
        canTrigger &&
        isCycleDriving(cycle.status) &&
        rows.some((row) => row.status === "pending");

    const move = (
        row: CycleProgressRow,
        direction: CycleMoveDirection,
        over: string
    ) => {
        // A second click before the answer would name a neighbor that already moved.
        if (editCycleQueueMutation.isPending) {
            return;
        }
        editCycleQueueMutation.mutate(
            {
                cycleId: cycle.id,
                edit: { action: "move", slug: row.slug, direction, over },
            },
            {
                onSuccess: (updated) =>
                    setAnnouncement(
                        fillMessage(queueCopy.moved, {
                            title: row.title,
                            position:
                                updated.items.findIndex(
                                    (item) => item.slug === row.slug
                                ) + 1,
                        })
                    ),
            }
        );
    };

    const remove = (row: CycleProgressRow) =>
        editCycleQueueMutation.mutate(
            { cycleId: cycle.id, edit: { action: "remove", slug: row.slug } },
            {
                onSuccess: () =>
                    successAlert(
                        fillMessage(queueCopy.removed, { title: row.title })
                    ),
                onSettled: () => {
                    // The row loses its buttons, after a success or a refusal.
                    returnFocusRef.current = titleRef.current;
                    setIsRemoveOpen(false);
                },
            }
        );

    return (
        <TooltipProvider delayDuration={TOOLTIP_DELAY_MS}>
            <CycleProgressTable
                {...tableProps}
                renderActions={
                    editable
                        ? (row) =>
                              row.status === "pending" ? (
                                  <CycleQueueActions
                                      boardsDictionary={boardsDictionary}
                                      onMove={(direction, over) =>
                                          move(row, direction, over)
                                      }
                                      onRemove={(opener) => {
                                          returnFocusRef.current = opener;
                                          setRemoving(row);
                                          setIsRemoveOpen(true);
                                      }}
                                      row={row}
                                  />
                              ) : null
                        : undefined
                }
                titleRef={titleRef}
            />
            <p aria-live="polite" className="sr-only">
                {announcement}
            </p>
            <RemoveCycleItemDialog
                boardsDictionary={boardsDictionary}
                dependents={
                    removing
                        ? cycleDependents({
                              slug: removing.slug,
                              cycle,
                              cards,
                              backlog,
                          })
                        : []
                }
                isPending={editCycleQueueMutation.isPending}
                onCancel={() => setIsRemoveOpen(false)}
                onCloseAutoFocus={(event) => {
                    event.preventDefault();
                    // The item may have started while the dialog was open, taking its button away.
                    const opener = returnFocusRef.current;
                    (opener?.isConnected ? opener : titleRef.current)?.focus();
                }}
                onConfirm={() => removing && remove(removing)}
                open={isRemoveOpen}
                title={removing?.title ?? ""}
            />
        </TooltipProvider>
    );
}
