"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { cn } from "@repo/design-system/lib/utils";
import type { BoardConfig } from "@repo/kanban-contract";
import type { CycleDecisionDTO, CycleDTO } from "@repo/sdk/src/types";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import {
    CycleDecisionReview,
    type DecisionReviewActions,
} from "./CycleDecisionReview";
import { decisionsToReview } from "./cycleDecisionFilters";
import { stageColumnName } from "./stageColumnName";

type CycleDecisionsProps = {
    decisions: CycleDecisionDTO[];
    cycle: Pick<CycleDTO, "items" | "status" | "endReason">;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
    /** `review` lists only the product decisions nobody reviewed yet, under their own title. */
    variant: "all" | "review";
    /** The title is dropped when a tab already names the list. */
    hideTitle?: boolean;
    review: DecisionReviewActions;
};

/**
 * The decisions agents reported in the cycle. Their text is the agent's data, so it is shown
 * as plain text, never rendered as markdown or HTML.
 */
export function CycleDecisions({
    decisions,
    cycle,
    config,
    boardsDictionary,
    variant,
    hideTitle = false,
    review,
}: CycleDecisionsProps) {
    const detailCopy = boardsDictionary.cycles.detail;
    const decisionsCopy = detailCopy.decisions;
    const reviewCopy = detailCopy.review;
    const shown =
        variant === "review" ? decisionsToReview(decisions) : decisions;
    const titleOf = new Map(cycle.items.map((item) => [item.slug, item.title]));

    const isReview = variant === "review";

    return (
        <section className="flex flex-col gap-3">
            <div className="flex flex-col gap-1">
                {hideTitle ? null : (
                    <h2 className="flex items-center gap-2 font-semibold text-base tracking-tight">
                        {isReview ? reviewCopy.title : decisionsCopy.title}
                        {shown.length > 0 ? (
                            <Badge variant={isReview ? "warning" : "neutral"}>
                                <span className="tabular-nums">
                                    {shown.length}
                                </span>
                            </Badge>
                        ) : null}
                    </h2>
                )}
                {isReview ? (
                    <p className="text-pretty text-muted-foreground text-sm">
                        {reviewCopy.description}
                    </p>
                ) : null}
            </div>
            {shown.length === 0 ? (
                <EmptyState
                    description={
                        isReview ? reviewCopy.empty : decisionsCopy.empty
                    }
                />
            ) : (
                <ul
                    className={cn(
                        "flex flex-col divide-y rounded-lg border bg-card",
                        isReview && "border-warning/40"
                    )}
                >
                    {shown.map((decision) => (
                        <li
                            className="flex flex-col gap-1.5 px-4 py-3"
                            key={`${decision.eventId}-${decision.index}`}
                        >
                            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                                <span className="text-muted-foreground text-xs">
                                    {fillMessage(decisionsCopy.where, {
                                        spec:
                                            titleOf.get(decision.slug) ??
                                            decision.slug,
                                        stage:
                                            stageColumnName(
                                                config,
                                                decision.stageKey,
                                                boardsDictionary
                                            ) ?? decision.stageKey,
                                    })}
                                </span>
                                <Badge variant="neutral">
                                    {decisionsCopy.rule[decision.rule]}
                                </Badge>
                            </div>
                            <p className="whitespace-pre-wrap break-words text-sm">
                                {decision.decision}
                            </p>
                            <CycleDecisionReview
                                {...review}
                                boardsDictionary={boardsDictionary}
                                config={config}
                                cycle={cycle}
                                decision={decision}
                            />
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}
