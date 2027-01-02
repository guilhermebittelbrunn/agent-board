import { Badge } from "@repo/design-system/components/ui/badge";
import { cn } from "@repo/design-system/lib/utils";
import {
    type CycleItemStatus,
    occupiesCycleSlot,
    type StageConfig,
} from "@repo/kanban-contract";
import { CheckIcon, GitPullRequestIcon } from "lucide-react";
import Link from "next/link";
import type { ComponentProps, ReactNode, Ref } from "react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardStateBadge } from "./CardStateBadge";
import { CycleForecast } from "./CycleForecast";
import type { CycleForecastRange } from "./cycleForecastOf";
import type { CycleProgressCell, CycleProgressRow } from "./cycleProgress";
import { useOpenDetail } from "./useOpenDetail";

type CycleProgressTableProps = {
    rows: CycleProgressRow[];
    stages: readonly Pick<StageConfig, "key" | "column">[];
    boardsDictionary: BoardsDictionary;
    cardUrl?: (slug: string) => string;
    forecast?: CycleForecastRange | null;
    /** Adds the queue column; the cell stays empty where it returns `null`. */
    renderActions?: (row: CycleProgressRow) => ReactNode;
    titleRef?: Ref<HTMLHeadingElement>;
};

const ITEM_STATUS_VARIANT: Record<
    CycleItemStatus,
    ComponentProps<typeof Badge>["variant"]
> = {
    pending: "neutral",
    running: "info",
    integrating: "info",
    integrated: "success",
    done: "success",
    waiting_input: "warning",
    failed: "destructive",
    skipped: "neutral",
    stopped: "neutral",
    removed: "neutral",
    withdrawn: "neutral",
};

function ProgressCell({
    cell,
    boardsDictionary,
}: {
    cell: CycleProgressCell;
    boardsDictionary: BoardsDictionary;
}) {
    const progressCopy = boardsDictionary.cycles.detail.progress;
    switch (cell.kind) {
        case "done":
            return (
                <span className="inline-flex items-center gap-1.5 text-success">
                    <CheckIcon aria-hidden className="size-3.5" />
                    {progressCopy.done}
                </span>
            );
        case "pending":
            return (
                <span className="text-muted-foreground/70">
                    {progressCopy.pending}
                </span>
            );
        case "pullRequest":
            return (
                <span className="inline-flex items-center gap-1.5 font-medium tabular-nums">
                    <GitPullRequestIcon
                        aria-hidden
                        className="size-3.5 text-muted-foreground"
                    />
                    {fillMessage(
                        cell.draft
                            ? progressCopy.pullRequestDraft
                            : progressCopy.pullRequest,
                        { number: cell.number }
                    )}
                </span>
            );
        default:
            return (
                <span className="inline-flex flex-wrap items-center gap-1.5">
                    <CardStateBadge
                        boardsDictionary={boardsDictionary}
                        state={cell.state}
                    />
                    {cell.reworkLoops > 0 ? (
                        <span className="whitespace-nowrap text-muted-foreground text-xs tabular-nums">
                            {fillMessage(progressCopy.reworkLoop, {
                                loop: cell.reworkLoops,
                            })}
                        </span>
                    ) : null}
                </span>
            );
    }
}

/** Spec × stage. The table scrolls inside its own box, so the page never scrolls sideways. */
export function CycleProgressTable({
    rows,
    stages,
    boardsDictionary,
    cardUrl,
    forecast,
    renderActions,
    titleRef,
}: CycleProgressTableProps) {
    const { onDetailClick } = useOpenDetail();
    const progressCopy = boardsDictionary.cycles.detail.progress;
    const itemStatus = boardsDictionary.cycles.itemStatus;

    return (
        <section className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
                <h2
                    className="w-fit rounded-xs font-semibold text-base tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    ref={titleRef}
                    tabIndex={-1}
                >
                    {progressCopy.title}
                </h2>
                {forecast ? (
                    <CycleForecast
                        boardsDictionary={boardsDictionary}
                        forecast={forecast}
                    />
                ) : null}
            </div>
            <div className="w-full overflow-x-auto rounded-lg border bg-card">
                <table className="w-full min-w-[36rem] border-collapse text-sm">
                    <thead>
                        <tr className="border-b bg-muted/50 text-left text-muted-foreground text-xs">
                            <th
                                className="px-3 py-2 font-medium max-md:sticky max-md:left-0 max-md:z-10 max-md:bg-muted"
                                scope="col"
                            >
                                {progressCopy.spec}
                            </th>
                            {renderActions ? (
                                <th
                                    className="w-px whitespace-nowrap px-2 py-2 font-medium"
                                    scope="col"
                                >
                                    {progressCopy.queue.column}
                                </th>
                            ) : null}
                            {stages.map((stage) => (
                                <th
                                    className="whitespace-nowrap px-3 py-2 font-medium"
                                    key={stage.key}
                                    scope="col"
                                >
                                    {stage.column}
                                </th>
                            ))}
                        </tr>
                    </thead>
                    <tbody>
                        {rows.map((row) => (
                            <tr
                                className="border-b align-middle last:border-b-0"
                                key={row.slug}
                            >
                                <th
                                    className="min-w-48 px-3 py-2.5 text-left font-normal max-md:sticky max-md:left-0 max-md:z-10 max-md:w-40 max-md:min-w-40 max-md:border-r max-md:bg-card"
                                    scope="row"
                                >
                                    <span
                                        className={cn(
                                            "block text-pretty font-medium",
                                            row.position === null &&
                                                "text-muted-foreground"
                                        )}
                                    >
                                        {row.position === null ? null : (
                                            <>
                                                <span className="text-muted-foreground tabular-nums">
                                                    {row.position}.
                                                </span>{" "}
                                            </>
                                        )}
                                        {cardUrl ? (
                                            <Link
                                                className="rounded-xs underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                                                href={cardUrl(row.slug)}
                                                onClick={onDetailClick(
                                                    {
                                                        kind: "card",
                                                        slug: row.slug,
                                                    },
                                                    cardUrl(row.slug)
                                                )}
                                            >
                                                {row.title}
                                            </Link>
                                        ) : (
                                            row.title
                                        )}
                                    </span>
                                    <Badge
                                        className="mt-1 max-md:whitespace-normal max-md:[overflow-wrap:anywhere]"
                                        dot
                                        pulse={occupiesCycleSlot(row.status)}
                                        variant={
                                            ITEM_STATUS_VARIANT[row.status]
                                        }
                                    >
                                        {fillMessage(itemStatus[row.status], {
                                            login: row.removedByLogin ?? "",
                                        })}
                                    </Badge>
                                    {row.waitsFor.length > 0 ? (
                                        <p className="mt-1 text-pretty text-muted-foreground text-xs">
                                            {fillMessage(
                                                progressCopy.contention,
                                                {
                                                    list: row.waitsFor.join(
                                                        ", "
                                                    ),
                                                }
                                            )}
                                        </p>
                                    ) : null}
                                </th>
                                {renderActions ? (
                                    <td className="px-2 py-2.5">
                                        {renderActions(row)}
                                    </td>
                                ) : null}
                                {row.cells.map((cell, index) => (
                                    <td
                                        className="px-3 py-2.5"
                                        key={stages[index]?.key ?? index}
                                    >
                                        <ProgressCell
                                            boardsDictionary={boardsDictionary}
                                            cell={cell}
                                        />
                                    </td>
                                ))}
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
        </section>
    );
}
