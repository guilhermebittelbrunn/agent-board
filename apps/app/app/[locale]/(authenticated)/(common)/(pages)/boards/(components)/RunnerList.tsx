"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import { shortRunnerId } from "@repo/kanban-contract";
import type { BoardDTO, RunnerDTO } from "@repo/sdk/src/types";
import {
    CircleDashedIcon,
    ClockAlertIcon,
    PlayIcon,
    WifiIcon,
    WifiOffIcon,
} from "lucide-react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { stageColumnName } from "./stageColumnName";

type RunnerListProps = {
    runners: RunnerDTO[];
    board: Pick<BoardDTO, "id" | "config">;
    canRevoke: boolean;
    boardsDictionary: BoardsDictionary;
    onRevoke: (runner: RunnerDTO) => void;
};

/** A run on this board reads by its column; a run on another board only has its stage key here. */
function stageLabel(
    run: NonNullable<RunnerDTO["currentRun"]>,
    board: RunnerListProps["board"],
    boardsDictionary: BoardsDictionary
): string {
    if (run.boardId !== board.id) {
        return run.stageKey;
    }
    return (
        stageColumnName(board.config, run.stageKey, boardsDictionary) ??
        run.stageKey
    );
}

function activityLine(
    runner: RunnerDTO,
    board: RunnerListProps["board"],
    boardsDictionary: BoardsDictionary,
    formatDateTime: (value: string) => string
): string {
    const runnersCopy = boardsDictionary.credentials.runners;
    if (runner.currentRun?.kind === "discovery") {
        return runnersCopy.busyDiscovery;
    }
    if (runner.currentRun) {
        return fillMessage(runnersCopy.busy, {
            slug: runner.currentRun.slug,
            stage: stageLabel(runner.currentRun, board, boardsDictionary),
        });
    }
    if (!runner.online) {
        return fillMessage(runnersCopy.offlineSince, {
            date: formatDateTime(runner.lastSeenAt),
        });
    }
    return runnersCopy.idle;
}

function ActivityIcon({ runner }: { runner: RunnerDTO }) {
    const className = "size-3.5 shrink-0 text-muted-foreground";
    if (runner.currentRun) {
        return <PlayIcon aria-hidden className={className} />;
    }
    if (!runner.online) {
        return <ClockAlertIcon aria-hidden className={className} />;
    }
    return <CircleDashedIcon aria-hidden className={className} />;
}

export function RunnerList({
    runners,
    board,
    canRevoke,
    boardsDictionary,
    onRevoke,
}: RunnerListProps) {
    const runnersCopy = boardsDictionary.credentials.runners;
    const formatDateTime = useFormatDisplayDateTime();

    if (runners.length === 0) {
        return (
            <p className="rounded-lg border border-dashed px-4 py-3 text-muted-foreground text-sm">
                {runnersCopy.empty}
            </p>
        );
    }

    return (
        <ul className="flex flex-col divide-y rounded-lg border bg-card">
            {runners.map((runner) => (
                <li
                    className="flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:justify-between"
                    key={runner.id}
                >
                    <div className="flex min-w-0 flex-col gap-1">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                            <span
                                className="truncate font-medium font-mono text-[13px]"
                                translate="no"
                            >
                                {runner.name}
                            </span>
                            <span
                                className="font-mono text-muted-foreground text-xs"
                                title={runnersCopy.idTitle}
                                translate="no"
                            >
                                {fillMessage(runnersCopy.idTag, {
                                    id: shortRunnerId(runner.id),
                                })}
                            </span>
                            <Badge
                                dot
                                pulse={runner.currentRun !== null}
                                variant={runner.online ? "success" : "neutral"}
                            >
                                {runner.online ? (
                                    <WifiIcon aria-hidden className="size-3" />
                                ) : (
                                    <WifiOffIcon
                                        aria-hidden
                                        className="size-3"
                                    />
                                )}
                                {runner.online
                                    ? runnersCopy.online
                                    : runnersCopy.offline}
                            </Badge>
                        </div>
                        <p className="flex items-center gap-1.5 text-sm">
                            <ActivityIcon runner={runner} />
                            {activityLine(
                                runner,
                                board,
                                boardsDictionary,
                                formatDateTime
                            )}
                        </p>
                        <p className="text-muted-foreground text-xs tabular-nums">
                            {[
                                fillMessage(runnersCopy.registered, {
                                    date: formatDateTime(runner.createdAt),
                                }),
                                fillMessage(runnersCopy.lastSeen, {
                                    date: formatDateTime(runner.lastSeenAt),
                                }),
                                fillMessage(runnersCopy.tokenEnding, {
                                    last4: runner.tokenLast4,
                                }),
                            ].join(" · ")}
                        </p>
                    </div>
                    <Button
                        aria-label={fillMessage(runnersCopy.revokeAria, {
                            name: runner.name,
                            id: shortRunnerId(runner.id),
                        })}
                        className="self-start sm:self-center"
                        disabled={!canRevoke}
                        onClick={() => onRevoke(runner)}
                        size="sm"
                        type="button"
                        variant="outline"
                    >
                        {runnersCopy.revoke}
                    </Button>
                </li>
            ))}
        </ul>
    );
}
