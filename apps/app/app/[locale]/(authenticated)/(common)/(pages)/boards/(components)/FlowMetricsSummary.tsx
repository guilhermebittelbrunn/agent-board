import type { BoardConfig } from "@repo/kanban-contract";
import type { BoardFlowMetricsDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { stageColumnName } from "./stageColumnName";

type FlowMetricsSummaryProps = {
    metrics: BoardFlowMetricsDTO;
    config: Pick<BoardConfig, "stages">;
    pullRequestStageKey: string | null;
    boardsDictionary: BoardsDictionary;
};

type SummaryItem = {
    label: string;
    value: string;
    note?: string;
};

export function FlowMetricsSummary({
    metrics,
    config,
    pullRequestStageKey,
    boardsDictionary,
}: FlowMetricsSummaryProps) {
    const copy = boardsDictionary.metrics.summary;
    const pullRequestColumn = stageColumnName(
        config,
        pullRequestStageKey,
        boardsDictionary
    );

    const reachedPullRequestLabel = pullRequestColumn
        ? fillMessage(copy.reachedPullRequest, { column: pullRequestColumn })
        : copy.reachedPullRequestFallback;

    const items: SummaryItem[] = [
        metrics.reachedPullRequest === null
            ? {
                  label: reachedPullRequestLabel,
                  value: copy.noValue,
                  note: copy.noPullRequestStage,
              }
            : {
                  label: reachedPullRequestLabel,
                  value: String(metrics.reachedPullRequest),
              },
        { label: copy.done, value: String(metrics.done) },
        {
            label: copy.interventions,
            value: String(metrics.interventions.total),
        },
        {
            label: copy.daysWithoutIntervention,
            value: fillMessage(copy.daysOf, {
                count: metrics.daysWithoutIntervention,
                total: metrics.days,
            }),
            note: copy.todayIncluded,
        },
        { label: copy.answers, value: String(metrics.answers) },
        { label: copy.approvals, value: String(metrics.approvals) },
    ];

    return (
        <section aria-label={copy.label}>
            <dl className="grid grid-cols-2 gap-3 md:grid-cols-3">
                {items.map((item) => (
                    <div
                        className="flex min-w-0 flex-col gap-1 rounded-lg border bg-card p-4"
                        key={item.label}
                    >
                        <dt className="text-muted-foreground text-sm">
                            {item.label}
                        </dt>
                        <dd className="font-semibold text-2xl tabular-nums tracking-tight">
                            {item.value}
                        </dd>
                        {item.note ? (
                            <dd className="text-muted-foreground text-xs">
                                {item.note}
                            </dd>
                        ) : null}
                    </div>
                ))}
            </dl>
        </section>
    );
}
