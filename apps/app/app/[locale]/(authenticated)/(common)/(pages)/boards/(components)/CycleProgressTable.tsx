import { cn } from "@repo/design-system/lib/utils";
import type { CycleItemStatus, StageConfig } from "@repo/kanban-contract";
import { CheckIcon, GitPullRequestIcon } from "lucide-react";
import Link from "next/link";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { CardStateBadge } from "./CardStateBadge";
import type { CycleProgressCell, CycleProgressRow } from "./cycleProgress";
import { useOpenDetail } from "./useOpenDetail";

type CycleProgressTableProps = {
    rows: CycleProgressRow[];
    stages: readonly Pick<StageConfig, "key" | "column">[];
    boardsDictionary: BoardsDictionary;
    cardUrl?: (slug: string) => string;
};

const ITEM_STATUS_TONE: Record<CycleItemStatus, string> = {
    pending: "text-muted-foreground",
    running: "text-signal",
    done: "text-success",
    waiting_input: "text-warning",
    failed: "text-destructive",
    skipped: "text-muted-foreground",
    stopped: "text-muted-foreground",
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
}: CycleProgressTableProps) {
    const { onDetailClick } = useOpenDetail();
    const progressCopy = boardsDictionary.cycles.detail.progress;
    const itemStatus = boardsDictionary.cycles.itemStatus;

    return (
        <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-base tracking-tight">
                {progressCopy.title}
            </h2>
            <div className="w-full overflow-x-auto rounded-lg border bg-card">
                <table className="w-full min-w-[36rem] border-collapse text-sm">
                    <thead>
                        <tr className="border-b bg-muted/50 text-left text-muted-foreground text-xs">
                            <th className="px-3 py-2 font-medium" scope="col">
                                {progressCopy.spec}
                            </th>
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
                                    className="min-w-48 px-3 py-2.5 text-left font-normal"
                                    scope="row"
                                >
                                    <span className="block text-pretty font-medium">
                                        <span className="text-muted-foreground tabular-nums">
                                            {row.position}.
                                        </span>{" "}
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
                                    <span
                                        className={cn(
                                            "text-xs",
                                            ITEM_STATUS_TONE[row.status]
                                        )}
                                    >
                                        {itemStatus[row.status]}
                                    </span>
                                </th>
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
