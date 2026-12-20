import { Table } from "@repo/design-system/components/ui/table";
import type { BoardConfig } from "@repo/kanban-contract";
import type { BoardFlowMetricsDTO } from "@repo/sdk/src/types";
import type { ReactNode } from "react";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import {
    type FlowFailureRow,
    type FlowInterventionRow,
    type FlowStageRow,
    flowFailureRows,
    flowInterventionRows,
    flowStageRows,
} from "./flowMetricsRows";

type FlowMetricsTablesProps = {
    metrics: BoardFlowMetricsDTO;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
};

const NUMBER_CELL = "whitespace-nowrap tabular-nums";

function TableSection({
    title,
    children,
}: {
    title: string;
    children: ReactNode;
}) {
    return (
        <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-base tracking-tight">{title}</h2>
            {children}
        </section>
    );
}

export function FlowMetricsTables({
    metrics,
    config,
    boardsDictionary,
}: FlowMetricsTablesProps) {
    const copy = boardsDictionary.metrics;
    const interventionRows = flowInterventionRows(metrics, boardsDictionary);
    const stageRows = flowStageRows(metrics.stages, config, boardsDictionary);
    const failureRows = flowFailureRows(
        metrics.failures,
        config,
        boardsDictionary
    );

    return (
        <>
            <TableSection title={copy.interventions.title}>
                <Table<FlowInterventionRow>
                    columns={[
                        {
                            title: copy.interventions.columns.kind,
                            dataIndex: "label",
                        },
                        {
                            title: copy.interventions.columns.count,
                            dataIndex: "count",
                            align: "right",
                            render: (count: number) => (
                                <span className={NUMBER_CELL}>{count}</span>
                            ),
                        },
                    ]}
                    dataSource={interventionRows}
                    pagination={false}
                    rowKey={(row) => row.kind}
                />
            </TableSection>
            <TableSection title={copy.stages.title}>
                <Table<FlowStageRow>
                    columns={[
                        {
                            title: copy.stages.columns.stage,
                            dataIndex: "stage",
                        },
                        {
                            title: copy.stages.columns.succeeded,
                            dataIndex: "succeeded",
                            align: "right",
                            render: (value: number) => (
                                <span className={NUMBER_CELL}>{value}</span>
                            ),
                        },
                        {
                            title: copy.stages.columns.failed,
                            dataIndex: "failed",
                            align: "right",
                            render: (value: number) => (
                                <span className={NUMBER_CELL}>{value}</span>
                            ),
                        },
                        {
                            title: copy.stages.columns.retries,
                            dataIndex: "retries",
                            align: "right",
                            render: (value: string) => (
                                <span className={NUMBER_CELL}>{value}</span>
                            ),
                        },
                        {
                            title: copy.stages.columns.averageDuration,
                            dataIndex: "averageDuration",
                            align: "right",
                            render: (value: string) => (
                                <span className={NUMBER_CELL}>{value}</span>
                            ),
                        },
                    ]}
                    dataSource={stageRows}
                    locale={{ emptyText: copy.stages.empty }}
                    pagination={false}
                    rowKey={(row) => row.stageKey}
                    stackOnMobile
                />
            </TableSection>
            <TableSection title={copy.failures.title}>
                <Table<FlowFailureRow>
                    columns={[
                        {
                            title: copy.failures.columns.stage,
                            dataIndex: "stage",
                        },
                        {
                            title: copy.failures.columns.reason,
                            dataIndex: "reason",
                        },
                        {
                            title: copy.failures.columns.count,
                            dataIndex: "count",
                            align: "right",
                            render: (value: number) => (
                                <span className={NUMBER_CELL}>{value}</span>
                            ),
                        },
                    ]}
                    dataSource={failureRows}
                    locale={{ emptyText: copy.failures.empty }}
                    pagination={false}
                    rowKey={(row) => row.id}
                />
            </TableSection>
        </>
    );
}
