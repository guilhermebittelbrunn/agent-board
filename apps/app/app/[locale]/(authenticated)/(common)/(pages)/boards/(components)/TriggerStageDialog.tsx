"use client";

import { Button } from "@repo/design-system/components/ui/button";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@repo/design-system/components/ui/dialog";
import { RadioGroupInput } from "@repo/design-system/components/ui/radio-group-input";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import {
    type BoardConfig,
    findStageConfig,
    type RequestedExecutor,
    resolveBranchName,
    type StageExecutorOptions,
    showsExecutorPicker,
} from "@repo/kanban-contract";
import type { BoardViewDTO, CardDTO, CycleDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { cardCycleMark, pendingCycleBySlug } from "./cardCycleMark";
import { executorChoiceOptions } from "./executorChoiceOptions";
import { stageColumnName } from "./stageColumnName";

export type TriggerKind = "drag" | "rerun" | "approve";

export type TriggerRequest = {
    card: CardDTO;
    stageKey: string;
    kind: TriggerKind;
};

type TriggerStageDialogProps = {
    request: TriggerRequest | null;
    board: Pick<BoardViewDTO, "config" | "executor" | "stageSettings">;
    /** Every card of the board, to tell whether the column is at its limit. */
    cards: readonly CardDTO[];
    /** The board's cycles, to warn when the card waits in the queue of one. */
    cycles?: readonly CycleDTO[];
    isPending: boolean;
    boardsDictionary: BoardsDictionary;
    /** What the stage offers the person; `undefined` while it loads or when it could not be read. */
    executorOptions: StageExecutorOptions | undefined;
    isLoadingExecutorOptions: boolean;
    requestedExecutor: RequestedExecutor;
    onRequestedExecutorChange: (value: RequestedExecutor) => void;
    onConfirm: (
        request: TriggerRequest,
        requestedExecutor: RequestedExecutor
    ) => void;
    onCancel: () => void;
    onCloseAutoFocus?: (event: Event) => void;
};

function branchOf(card: CardDTO, config: BoardConfig): string {
    if (card.branch) {
        return card.branch;
    }
    try {
        return resolveBranchName(config, card.slug);
    } catch {
        return "";
    }
}

function isColumnFull(
    request: TriggerRequest,
    wipLimit: number | null,
    cards: readonly CardDTO[]
): boolean {
    if (wipLimit === null) {
        return false;
    }
    const running = cards.filter(
        (card) =>
            card.id !== request.card.id &&
            card.lane === "stage" &&
            card.stageKey === request.stageKey &&
            card.state === "running"
    ).length;
    return running >= wipLimit;
}

function CycleQueueNotice({
    request,
    cycles,
    message,
}: {
    request: TriggerRequest | null;
    cycles: readonly CycleDTO[] | undefined;
    message: string;
}) {
    const isPending =
        request !== null &&
        cardCycleMark(request.card, pendingCycleBySlug(cycles ?? []))
            ?.pending === true;
    if (!isPending) {
        return null;
    }
    return (
        <p className="text-pretty rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
            {message}
        </p>
    );
}

type ExecutorSectionProps = {
    boardExecutor: BoardViewDTO["executor"];
    boardsDictionary: BoardsDictionary;
    executorOptions: StageExecutorOptions | undefined;
    isLoading: boolean;
    requestedExecutor: RequestedExecutor;
    onChange: (value: RequestedExecutor) => void;
};

const EXECUTOR_NOTES = {
    fake: "fakeExecutor",
    local: "localExecutor",
    cloud: "cloudExecutor",
} as const;

/** The picker when the person can choose; otherwise the line saying where the stage runs. */
function ExecutorSection({
    boardExecutor,
    boardsDictionary,
    executorOptions,
    isLoading,
    requestedExecutor,
    onChange,
}: ExecutorSectionProps) {
    const choiceCopy = boardsDictionary.executorChoice;
    if (isLoading) {
        return (
            <Skeleton
                aria-label={choiceCopy.loading}
                className="h-5 w-48"
                role="status"
            />
        );
    }
    if (executorOptions !== undefined && showsExecutorPicker(executorOptions)) {
        return (
            <RadioGroupInput
                label={choiceCopy.label}
                onValueChange={(value) => onChange(value as RequestedExecutor)}
                options={executorChoiceOptions(executorOptions, choiceCopy)}
                value={requestedExecutor}
            />
        );
    }
    if (boardExecutor === null) {
        return null;
    }
    return (
        <p className="text-muted-foreground text-xs">
            {boardsDictionary.trigger[EXECUTOR_NOTES[boardExecutor]]}
        </p>
    );
}

/** Confirms a stage run before it starts, showing what the agent will run and where. */
export function TriggerStageDialog({
    request,
    board,
    cards,
    cycles,
    isPending,
    boardsDictionary,
    executorOptions,
    isLoadingExecutorOptions,
    requestedExecutor,
    onRequestedExecutorChange,
    onConfirm,
    onCancel,
    onCloseAutoFocus,
}: TriggerStageDialogProps) {
    const triggerCopy = boardsDictionary.trigger;
    const showsPicker =
        executorOptions !== undefined && showsExecutorPicker(executorOptions);
    const stage =
        request === null || request === undefined
            ? undefined
            : findStageConfig(board.config, request.stageKey);
    const column =
        stageColumnName(
            board.config,
            request?.stageKey ?? null,
            boardsDictionary
        ) ?? "";
    const wipLimit = stage
        ? (board.stageSettings[stage.key]?.wipLimit ?? null)
        : null;
    const kind = request?.kind ?? "drag";
    const title = {
        drag: triggerCopy.title,
        rerun: triggerCopy.rerunTitle,
        approve: triggerCopy.approveTitle,
    }[kind];
    const confirm = {
        drag: fillMessage(triggerCopy.confirm, { column }),
        rerun: triggerCopy.confirmRerun,
        approve: triggerCopy.confirmApprove,
    }[kind];
    const description = fillMessage(
        {
            drag: triggerCopy.description,
            rerun: triggerCopy.rerunDescription,
            approve: triggerCopy.approveDescription,
        }[kind],
        { title: request?.card.title, column }
    );

    const details =
        request && stage
            ? [
                  {
                      label: triggerCopy.command,
                      value: `${stage.command} ${request.card.slug}`,
                      mono: true,
                  },
                  {
                      label: triggerCopy.modelAndEffort,
                      value: `${stage.model} · ${boardsDictionary.effort[stage.effort]}`,
                      mono: false,
                  },
                  {
                      label: triggerCopy.branch,
                      value: branchOf(request.card, board.config),
                      mono: true,
                  },
                  {
                      label: triggerCopy.limit,
                      value: fillMessage(triggerCopy.turns, {
                          count: board.config.limits.maxTurnsPerStage,
                      }),
                      mono: false,
                  },
              ]
            : [];

    return (
        <Dialog
            onOpenChange={(open) => {
                if (!open) {
                    onCancel();
                }
            }}
            open={request !== null}
        >
            <DialogContent onCloseAutoFocus={onCloseAutoFocus}>
                <DialogHeader>
                    <DialogTitle>{fillMessage(title, { column })}</DialogTitle>
                    <DialogDescription>{description}</DialogDescription>
                </DialogHeader>
                {details.length > 0 ? (
                    <dl className="grid grid-cols-1 gap-x-4 gap-y-3 rounded-md border border-border bg-muted/40 p-3 sm:grid-cols-2">
                        {details.map((detail) => (
                            <div
                                className="flex min-w-0 flex-col gap-1"
                                key={detail.label}
                            >
                                <dt className="text-muted-foreground text-xs">
                                    {detail.label}
                                </dt>
                                <dd
                                    className={
                                        detail.mono
                                            ? "break-all font-mono text-[13px]"
                                            : "text-[13px] tabular-nums"
                                    }
                                    translate={detail.mono ? "no" : undefined}
                                >
                                    {detail.value}
                                </dd>
                            </div>
                        ))}
                    </dl>
                ) : null}
                {request && isColumnFull(request, wipLimit, cards) ? (
                    <p className="text-pretty rounded-md border border-warning/30 bg-warning/10 px-3 py-2 text-sm">
                        {fillMessage(triggerCopy.wipFull, {
                            column,
                            wip: wipLimit,
                        })}
                    </p>
                ) : null}
                <CycleQueueNotice
                    cycles={cycles}
                    message={triggerCopy.cyclePending}
                    request={request}
                />
                <ExecutorSection
                    boardExecutor={board.executor}
                    boardsDictionary={boardsDictionary}
                    executorOptions={executorOptions}
                    isLoading={isLoadingExecutorOptions}
                    onChange={onRequestedExecutorChange}
                    requestedExecutor={requestedExecutor}
                />
                <DialogFooter>
                    <Button onClick={onCancel} type="button" variant="outline">
                        {kind === "drag"
                            ? triggerCopy.cancel
                            : triggerCopy.cancelRerun}
                    </Button>
                    <Button
                        loading={isPending}
                        onClick={() => {
                            if (request) {
                                onConfirm(
                                    request,
                                    showsPicker ? requestedExecutor : "auto"
                                );
                            }
                        }}
                        type="button"
                    >
                        {confirm}
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
