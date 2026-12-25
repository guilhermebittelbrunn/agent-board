"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import { type BoardConfig, keptCycleItems } from "@repo/kanban-contract";
import type { CycleDTO } from "@repo/sdk/src/types";
import { CircleStopIcon, PauseIcon, PlayIcon } from "lucide-react";
import type { ReactNode } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CycleExecutorPlan } from "./CycleExecutorPlan";
import { CycleStatusBadge } from "./CycleStatusBadge";
import { type CycleCounters, splitElapsed } from "./cycleCounters";
import type { CyclePauseState } from "./cyclePauseState";
import { isCycleLive } from "./cycleRefetch";
import { executorChoiceLabel } from "./executorChoiceOptions";

const FULL_PERCENT = 100;

type CycleSummaryProps = {
    cycle: CycleDTO;
    counters: CycleCounters;
    canControl: boolean;
    pauseState: CyclePauseState | null;
    isPausePending: boolean;
    onPause: () => void;
    onResume: () => void;
    config: Pick<BoardConfig, "stages">;
    onStop: () => void;
    boardsDictionary: BoardsDictionary;
};

function summaryLine(cycle: CycleDTO, boardsDictionary: BoardsDictionary) {
    const cyclesCopy = boardsDictionary.cycles;
    const count = keptCycleItems(cycle.items).length;
    return fillMessage(
        count === 1 ? cyclesCopy.detail.summaryOne : cyclesCopy.detail.summary,
        {
            count,
            concurrency:
                cycle.options.concurrency === 2
                    ? cyclesCopy.concurrency.two
                    : cyclesCopy.concurrency.one,
            until: cyclesCopy.until[cycle.options.until],
            login: cycle.startedByLogin,
        }
    );
}

function endReasonLine(cycle: CycleDTO, boardsDictionary: BoardsDictionary) {
    if (cycle.endReason === null) {
        return null;
    }
    return fillMessage(boardsDictionary.cycles.endReason[cycle.endReason], {
        login: cycle.stoppedByLogin ?? "",
    });
}

function pauseLineOf(
    cycle: CycleDTO,
    pauseState: CyclePauseState | null,
    boardsDictionary: BoardsDictionary,
    formatDateTime: (iso: string) => string
) {
    const pauseCopy = boardsDictionary.cycles.detail.pause;
    if (pauseState?.kind === "pausing") {
        return pauseState.count === 1
            ? pauseCopy.pausingOne
            : fillMessage(pauseCopy.pausing, { count: pauseState.count });
    }
    if (pauseState?.kind === "paused" && cycle.pausedAt !== null) {
        return fillMessage(pauseCopy.pausedBy, {
            login: cycle.pausedByLogin ?? "",
            date: formatDateTime(cycle.pausedAt),
        });
    }
    return null;
}

function Counter({
    value,
    label,
    children,
}: {
    value: string;
    label: string;
    children?: ReactNode;
}) {
    return (
        <div className="flex min-w-0 flex-col gap-1 bg-card px-4 py-3">
            <span className="font-semibold text-xl tabular-nums tracking-tight">
                {value}
            </span>
            <span className="text-pretty text-muted-foreground text-xs">
                {label}
            </span>
            {children}
        </div>
    );
}

function CycleCounterGrid({
    cycle,
    counters,
    boardsDictionary,
}: Pick<CycleSummaryProps, "cycle" | "counters" | "boardsDictionary">) {
    const detailCopy = boardsDictionary.cycles.detail;
    const untilPullRequest = cycle.options.until === "pull_request";
    const reached = untilPullRequest ? counters.pullRequests : counters.done;
    const total = keptCycleItems(cycle.items).length;
    const reachedLabel = untilPullRequest
        ? detailCopy.counters.pullRequests
        : detailCopy.counters.done;
    const elapsed =
        counters.elapsedMs === null ? null : splitElapsed(counters.elapsedMs);
    const percent =
        total === 0 ? 0 : Math.round((reached / total) * FULL_PERCENT);

    return (
        <div
            className={cn(
                "grid grid-cols-2 gap-px overflow-hidden rounded-lg border bg-border",
                elapsed === null ? "md:grid-cols-3" : "md:grid-cols-4"
            )}
        >
            <Counter label={reachedLabel} value={`${reached} / ${total}`}>
                <div
                    aria-label={reachedLabel}
                    aria-valuemax={total}
                    aria-valuemin={0}
                    aria-valuenow={reached}
                    className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-muted"
                    role="progressbar"
                >
                    <div
                        className="h-full w-full origin-left rounded-full bg-success transition-transform duration-200 ease-(--ease-out)"
                        style={{
                            transform: `scaleX(${percent / FULL_PERCENT})`,
                        }}
                    />
                </div>
                <p aria-live="polite" className="sr-only">
                    {`${reached} / ${total}`} {reachedLabel}
                </p>
            </Counter>
            <Counter
                label={detailCopy.counters.decisions}
                value={String(counters.decisions)}
            />
            <Counter
                label={detailCopy.counters.review}
                value={String(counters.review)}
            />
            {elapsed === null ? null : (
                <Counter
                    label={
                        isCycleLive(cycle)
                            ? detailCopy.counters.elapsed
                            : detailCopy.counters.total
                    }
                    value={fillMessage(
                        elapsed.hours > 0
                            ? detailCopy.elapsed.hours
                            : detailCopy.elapsed.minutes,
                        elapsed
                    )}
                />
            )}
        </div>
    );
}

export function CycleSummary({
    cycle,
    counters,
    canControl,
    pauseState,
    isPausePending,
    onPause,
    onResume,
    config,
    onStop,
    boardsDictionary,
}: CycleSummaryProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const detailCopy = boardsDictionary.cycles.detail;
    const title =
        cycle.startedAt === null
            ? fillMessage(detailCopy.queuedTitle, {
                  date: formatDateTime(cycle.createdAt),
              })
            : fillMessage(detailCopy.title, {
                  date: formatDateTime(cycle.startedAt),
              });
    const endReason = endReasonLine(cycle, boardsDictionary);
    const pauseLine = pauseLineOf(
        cycle,
        pauseState,
        boardsDictionary,
        formatDateTime
    );

    return (
        <section className="flex flex-col gap-5">
            <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-2.5">
                        <h1 className="text-balance font-semibold text-2xl tabular-nums tracking-tight">
                            {title}
                        </h1>
                        <CycleStatusBadge
                            boardsDictionary={boardsDictionary}
                            status={cycle.status}
                        />
                    </div>
                    <p className="text-muted-foreground text-sm tabular-nums">
                        {summaryLine(cycle, boardsDictionary)}
                    </p>
                    {cycle.origin === "schedule" ? (
                        <p className="text-muted-foreground text-sm">
                            {fillMessage(
                                boardsDictionary.cycles.origin.schedule,
                                {
                                    login: cycle.startedByLogin,
                                }
                            )}
                        </p>
                    ) : null}
                    {pauseLine ? (
                        <p
                            aria-live="polite"
                            className="text-muted-foreground text-sm"
                        >
                            {pauseLine}
                        </p>
                    ) : null}
                    <p className="text-muted-foreground text-sm">
                        {fillMessage(detailCopy.executor, {
                            executor: executorChoiceLabel(
                                cycle.options.requestedExecutor,
                                boardsDictionary.executorChoice
                            ),
                        })}
                    </p>
                    {endReason ? (
                        <p className="text-muted-foreground text-sm">
                            {endReason}
                        </p>
                    ) : null}
                </div>
                {canControl && isCycleLive(cycle) ? (
                    <div className="flex flex-wrap items-center gap-2">
                        {cycle.status === "running" ? (
                            <Button
                                disabled={isPausePending}
                                icon={<PauseIcon aria-hidden />}
                                onClick={onPause}
                                type="button"
                                variant="ghost"
                            >
                                {detailCopy.pause.button}
                            </Button>
                        ) : null}
                        {cycle.status === "paused" ? (
                            <Button
                                disabled={isPausePending}
                                icon={<PlayIcon aria-hidden />}
                                onClick={onResume}
                                type="button"
                                variant="ghost"
                            >
                                {detailCopy.pause.resume}
                            </Button>
                        ) : null}
                        <Button
                            className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                            icon={<CircleStopIcon aria-hidden />}
                            onClick={onStop}
                            type="button"
                            variant="ghost"
                        >
                            {detailCopy.stop.button}
                        </Button>
                    </div>
                ) : null}
            </div>
            {cycle.options.requestedExecutor === "auto" ||
            cycle.executorPlan.length === 0 ? null : (
                <CycleExecutorPlan
                    boardsDictionary={boardsDictionary}
                    config={config}
                    plan={cycle.executorPlan}
                />
            )}
            {cycle.status === "queued" ? null : (
                <CycleCounterGrid
                    boardsDictionary={boardsDictionary}
                    counters={counters}
                    cycle={cycle}
                />
            )}
        </section>
    );
}
