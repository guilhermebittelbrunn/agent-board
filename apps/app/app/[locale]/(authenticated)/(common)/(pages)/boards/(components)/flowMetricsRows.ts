import {
    type BoardConfig,
    type FlowFailureMetrics,
    type FlowStageMetrics,
    INTERVENTION_KINDS,
    type InterventionKind,
} from "@repo/kanban-contract";
import type { BoardFlowMetricsDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { formatRunDuration } from "./cardRunLabels";
import { stageColumnName } from "./stageColumnName";

type MetricsCopy = BoardsDictionary["metrics"];
type RunsCopy = BoardsDictionary["cardDetail"]["runs"];

export type FlowStageRow = {
    stageKey: string;
    stage: string;
    succeeded: number;
    failed: number;
    retries: string;
    averageDuration: string;
};

export type FlowFailureRow = {
    id: string;
    stage: string;
    reason: string;
    count: number;
};

export type FlowInterventionRow = {
    kind: InterventionKind;
    label: string;
    count: number;
};

function stageLabel(
    config: Pick<BoardConfig, "stages">,
    stageKey: string,
    boardsDictionary: BoardsDictionary
): string {
    return stageColumnName(config, stageKey, boardsDictionary) ?? stageKey;
}

export function flowStageRows(
    stages: readonly FlowStageMetrics[],
    config: Pick<BoardConfig, "stages">,
    boardsDictionary: BoardsDictionary
): FlowStageRow[] {
    const copy: MetricsCopy = boardsDictionary.metrics;
    const runsCopy: RunsCopy = boardsDictionary.cardDetail.runs;
    return stages.map((stage) => ({
        stageKey: stage.stageKey,
        stage: stageLabel(config, stage.stageKey, boardsDictionary),
        succeeded: stage.succeeded,
        failed: stage.failed,
        retries: fillMessage(copy.stages.retriesValue, {
            succeeded: stage.retriesSucceeded,
            total: stage.retries,
        }),
        averageDuration:
            stage.averageDurationMs === null
                ? copy.stages.noDuration
                : formatRunDuration(stage.averageDurationMs, runsCopy),
    }));
}

export function flowFailureRows(
    failures: readonly FlowFailureMetrics[],
    config: Pick<BoardConfig, "stages">,
    boardsDictionary: BoardsDictionary
): FlowFailureRow[] {
    const endReasons = boardsDictionary.cardDetail.runs.endReason;
    return failures.map((failure) => ({
        id: `${failure.stageKey}:${failure.endReason}`,
        stage: stageLabel(config, failure.stageKey, boardsDictionary),
        reason: endReasons[failure.endReason],
        count: failure.count,
    }));
}

export function flowInterventionRows(
    metrics: Pick<BoardFlowMetricsDTO, "interventions">,
    boardsDictionary: BoardsDictionary
): FlowInterventionRow[] {
    const kinds = boardsDictionary.metrics.interventions.kind;
    return INTERVENTION_KINDS.map((kind) => ({
        kind,
        label: kinds[kind],
        count: metrics.interventions.byKind[kind],
    }));
}

/** Nothing ran, nobody acted and nothing was delivered in the period. */
export function isFlowMetricsEmpty(metrics: BoardFlowMetricsDTO): boolean {
    return (
        metrics.done === 0 &&
        metrics.deliveries.length === 0 &&
        (metrics.reachedPullRequest ?? 0) === 0 &&
        metrics.answers === 0 &&
        metrics.approvals === 0 &&
        metrics.interventions.total === 0 &&
        metrics.failures.length === 0 &&
        metrics.stages.every(
            (stage) =>
                stage.succeeded === 0 &&
                stage.failed === 0 &&
                stage.retries === 0
        )
    );
}
