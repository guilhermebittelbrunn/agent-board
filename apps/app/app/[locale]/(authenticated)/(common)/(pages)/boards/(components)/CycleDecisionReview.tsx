"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { getDictionary } from "@repo/internationalization/client";
import type { BoardConfig } from "@repo/kanban-contract";
import type { CycleDecisionDTO, CycleDTO } from "@repo/sdk/src/types";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { stageColumnName } from "./stageColumnName";

export type DecisionReviewActions = {
    canReview: boolean;
    isPending: boolean;
    onAgree: (decision: CycleDecisionDTO) => void;
    onChange: (decision: CycleDecisionDTO) => void;
};

type CycleDecisionReviewProps = DecisionReviewActions & {
    decision: CycleDecisionDTO;
    cycle: Pick<CycleDTO, "status" | "endReason">;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
};

/** The review a person gave one decision, and the way to agree with it or change it. */
export function CycleDecisionReview({
    decision,
    cycle,
    config,
    boardsDictionary,
    canReview,
    isPending,
    onAgree,
    onChange,
}: CycleDecisionReviewProps) {
    const { dictionary } = getDictionary();
    const formatDateTime = useFormatDisplayDateTime();
    const copy = boardsDictionary.cycles.detail.decisions.review;
    const { review } = decision;
    const stage =
        stageColumnName(config, decision.stageKey, boardsDictionary) ??
        decision.stageKey ??
        "";
    const applied = review?.appliedAt != null;
    const stoppedByPerson =
        cycle.status === "stopped" && cycle.endReason === "stopped";

    const changeStatus = () => {
        if (review === null) {
            return null;
        }
        if (review.appliedAt !== null) {
            return fillMessage(copy.applied, {
                stage,
                date: formatDateTime(review.appliedAt),
            });
        }
        if (review.applyCode !== null) {
            const reasons = dictionary.packages.utils.apiErrors as Record<
                string,
                string
            >;
            return fillMessage(copy.notApplied, {
                reason:
                    reasons[review.applyCode] ??
                    dictionary.packages.utils.error.unexpected,
            });
        }
        return stoppedByPerson
            ? copy.notAppliedStopped
            : fillMessage(copy.pending, { stage });
    };

    return (
        <div className="flex flex-col gap-2 pt-1">
            {review?.verdict === "agree" ? (
                <p className="text-muted-foreground text-xs">
                    {fillMessage(copy.agreedBy, { login: review.byLogin })}
                </p>
            ) : null}
            {review?.verdict === "change" ? (
                <div className="flex flex-col gap-0.5 border-border border-l-2 pl-3 text-xs">
                    <p className="whitespace-pre-wrap break-words">
                        <span className="text-muted-foreground">
                            {fillMessage(copy.changedBy, {
                                login: review.byLogin,
                            })}
                        </span>{" "}
                        {review.answer}
                    </p>
                    <p className="text-muted-foreground">{changeStatus()}</p>
                </div>
            ) : null}
            {canReview && !applied ? (
                <div className="flex flex-wrap gap-2">
                    {review === null ? (
                        <Button
                            disabled={isPending}
                            onClick={() => onAgree(decision)}
                            size="sm"
                            type="button"
                            variant="outline"
                        >
                            {copy.agree}
                        </Button>
                    ) : null}
                    <Button
                        disabled={isPending}
                        onClick={() => onChange(decision)}
                        size="sm"
                        type="button"
                        variant="ghost"
                    >
                        {copy.change}
                    </Button>
                </div>
            ) : null}
        </div>
    );
}
