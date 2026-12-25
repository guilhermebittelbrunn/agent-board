import {
    computeFlowMetrics,
    type FlowMetrics,
    type FlowMetricsPeriod,
    findPullRequestStage,
    flowMetricsQueryStart,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { cycleRepository } from "@/(shared)/repositories/cycle.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { loadDeliveryObservations } from "./delivery-observations";

export const FLOW_METRICS_READ_LIMIT = {
    runs: 1000,
    personEvents: 1000,
    doneCards: 500,
} as const;

export async function loadFlowMetrics(
    board: Pick<BoardDTO, "id" | "config">,
    query: { period: FlowMetricsPeriod; timeZone: string },
    now: Date = new Date()
): Promise<FlowMetrics> {
    const since = flowMetricsQueryStart(now, query.period);
    const [runs, events, doneCards, cycles] = await Promise.all([
        runRepository.listFinishedSince(
            board.id,
            since,
            FLOW_METRICS_READ_LIMIT.runs
        ),
        cardEventRepository.listPersonEventsSince(
            board.id,
            since,
            FLOW_METRICS_READ_LIMIT.personEvents
        ),
        cardRepository.listDoneSince(
            board.id,
            since,
            FLOW_METRICS_READ_LIMIT.doneCards
        ),
        cycleRepository.listByBoard(board.id),
    ]);

    const pullRequestStageKey = findPullRequestStage(board.config)?.key ?? null;
    const doneCardsTruncated =
        doneCards.length >= FLOW_METRICS_READ_LIMIT.doneCards;
    const metrics = computeFlowMetrics({
        now,
        ...query,
        stageKeys: board.config.stages.map((stage) => stage.key),
        pullRequestStageKey,
        runs,
        personEvents: events.map((event) => ({
            type: event.type,
            action: event.type === "action" ? event.action : null,
            createdAt: event.createdAt,
        })),
        doneCards,
        cycleStarts: cycles.map((cycle) => ({ createdAt: cycle.createdAt })),
        truncated:
            runs.length >= FLOW_METRICS_READ_LIMIT.runs ||
            events.length >= FLOW_METRICS_READ_LIMIT.personEvents ||
            doneCardsTruncated,
        doneCardsTruncated,
    });
    const observations = await loadDeliveryObservations(
        metrics.deliveries.map((delivery) => delivery.cardId),
        pullRequestStageKey
    ).catch(() => {
        logEvent("flow-metrics", "observations-failed", { boardId: board.id });
        return new Map<string, string>();
    });
    return {
        ...metrics,
        deliveries: metrics.deliveries.map((delivery) => ({
            ...delivery,
            observation: observations.get(delivery.cardId) ?? null,
        })),
    };
}
