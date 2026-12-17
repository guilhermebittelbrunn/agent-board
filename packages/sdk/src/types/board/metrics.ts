import type { FlowMetrics, FlowMetricsPeriod } from "@repo/kanban-contract";

export type BoardFlowMetricsDTO = FlowMetrics;
export type BoardFlowMetricsQuery = {
    period?: FlowMetricsPeriod;
    timeZone?: string;
};
