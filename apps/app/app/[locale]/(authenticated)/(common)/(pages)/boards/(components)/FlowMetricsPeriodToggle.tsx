"use client";

import {
    ToggleGroup,
    ToggleGroupItem,
} from "@repo/design-system/components/ui/toggle-group";
import {
    FLOW_METRICS_PERIODS,
    type FlowMetricsPeriod,
    isFlowMetricsPeriod,
} from "@repo/kanban-contract";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

type FlowMetricsPeriodToggleProps = {
    value: FlowMetricsPeriod;
    boardsDictionary: BoardsDictionary;
    onChange: (period: FlowMetricsPeriod) => void;
};

export function FlowMetricsPeriodToggle({
    value,
    boardsDictionary,
    onChange,
}: FlowMetricsPeriodToggleProps) {
    const periodCopy = boardsDictionary.metrics.period;
    const labels: Record<FlowMetricsPeriod, string> = {
        7: periodCopy.days7,
        30: periodCopy.days30,
    };

    return (
        <ToggleGroup
            aria-label={periodCopy.label}
            className="h-8 gap-0.5 rounded-md bg-muted p-0.5"
            onValueChange={(next) => {
                const period = Number(next);
                if (isFlowMetricsPeriod(period)) {
                    onChange(period);
                }
            }}
            spacing={1}
            type="single"
            value={String(value)}
        >
            {FLOW_METRICS_PERIODS.map((period) => (
                <ToggleGroupItem
                    className="h-7 min-w-0 rounded-sm px-2.5 text-[13px] text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs dark:data-[state=on]:bg-accent"
                    key={period}
                    value={String(period)}
                >
                    {labels[period]}
                </ToggleGroupItem>
            ))}
        </ToggleGroup>
    );
}
