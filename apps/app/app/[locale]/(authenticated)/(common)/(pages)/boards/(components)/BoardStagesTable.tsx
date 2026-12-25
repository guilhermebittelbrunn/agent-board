"use client";

import { Table } from "@repo/design-system/components/ui/table";
import type { BoardConfig, StageConfig } from "@repo/kanban-contract";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type BoardStagesTableProps = {
    config: BoardConfig;
    boardsDictionary: BoardsDictionary;
};

export function BoardStagesTable({
    config,
    boardsDictionary,
}: BoardStagesTableProps) {
    const tableCopy = boardsDictionary.settings.table;
    const runnersCopy = boardsDictionary.runners;
    const approvalCopy = boardsDictionary.approval;
    const effortCopy = boardsDictionary.effort;
    const columnOfKey = new Map(
        config.stages.map((stage) => [stage.key, stage.column])
    );

    const runnersLabel = (runners: StageConfig["runners"]) => {
        if (runners.length === 1 && runners[0] === "local") {
            return runnersCopy.onlyLocal;
        }
        return runners
            .map((runner) =>
                runner === "github-actions"
                    ? runnersCopy.githubActions
                    : runnersCopy[runner]
            )
            .join(", ");
    };

    const columns = [
        {
            title: tableCopy.column,
            dataIndex: "column",
            render: (value: string) => (
                <span className="break-words font-medium md:whitespace-nowrap">
                    {value}
                </span>
            ),
        },
        {
            title: tableCopy.commandAndAgent,
            dataIndex: "command",
            render: (value: string, stage: StageConfig) => (
                <span className="flex min-w-0 flex-col gap-0.5">
                    <span
                        className="break-words font-mono text-[13px] md:whitespace-nowrap"
                        translate="no"
                    >
                        {stage.agent ? `${value} · ${stage.agent}` : value}
                    </span>
                    {stage.verify ? (
                        <span
                            className="max-w-[44ch] break-words text-muted-foreground text-xs"
                            translate="no"
                        >
                            {fillMessage(tableCopy.verify, {
                                command: stage.verify.command,
                                minutes: stage.verify.timeoutMinutes,
                            })}
                        </span>
                    ) : null}
                </span>
            ),
        },
        {
            title: tableCopy.model,
            dataIndex: "model",
            render: (value: string, stage: StageConfig) => (
                <span className="break-words md:whitespace-nowrap">
                    <span className="font-mono text-[13px]" translate="no">
                        {value}
                    </span>
                    <span className="text-muted-foreground">
                        {` · ${effortCopy[stage.effort]}`}
                    </span>
                </span>
            ),
        },
        {
            title: tableCopy.runners,
            dataIndex: "runners",
            render: (value: StageConfig["runners"]) => runnersLabel(value),
        },
        {
            title: tableCopy.reworkTo,
            dataIndex: "onRework",
            render: (value: string | undefined) =>
                value
                    ? (columnOfKey.get(value) ?? value)
                    : boardsDictionary.wizard.rules.none,
        },
        {
            title: tableCopy.approval,
            dataIndex: "approval",
            render: (value: StageConfig["approval"]) => approvalCopy[value],
        },
    ];

    return (
        <Table<StageConfig>
            columns={columns}
            dataSource={config.stages}
            locale={{ emptyText: tableCopy.empty }}
            pagination={false}
            rowKey={(stage) => stage.key}
            stackOnMobile
        />
    );
}
