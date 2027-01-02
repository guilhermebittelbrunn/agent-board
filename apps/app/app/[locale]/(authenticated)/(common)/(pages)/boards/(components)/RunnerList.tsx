"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import {
    RUNNER_BLOCKING_HEALTH_ISSUES,
    type RunnerHealthIssue,
    runnerHealthBlocksWork,
    runnerHealthIssues,
    shortRunnerId,
} from "@repo/kanban-contract";
import type { BoardDTO, RunnerDTO } from "@repo/sdk/src/types";
import {
    CircleDashedIcon,
    ClockAlertIcon,
    PlayIcon,
    WifiIcon,
    WifiOffIcon,
} from "lucide-react";
import { EmptyState } from "@/shared/components/ui/EmptyState";
import { TextWithCode } from "@/shared/components/ui/TextWithCode";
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
    run: RunnerDTO["currentRuns"][number],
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

function runLine(
    run: RunnerDTO["currentRuns"][number],
    board: RunnerListProps["board"],
    boardsDictionary: BoardsDictionary
): string {
    const runnersCopy = boardsDictionary.credentials.runners;
    if (run.kind === "discovery") {
        return runnersCopy.busyDiscovery;
    }
    if (run.kind === "audit") {
        return runnersCopy.busyAudit;
    }
    if (run.kind === "setup") {
        return runnersCopy.busySetup;
    }
    return fillMessage(runnersCopy.busy, {
        slug: run.slug,
        stage: stageLabel(run, board, boardsDictionary),
    });
}

function idleLine(
    runner: RunnerDTO,
    boardsDictionary: BoardsDictionary,
    formatDateTime: (value: string) => string
): string {
    const runnersCopy = boardsDictionary.credentials.runners;
    if (!runner.online) {
        return fillMessage(runnersCopy.offlineSince, {
            date: formatDateTime(runner.lastSeenAt),
        });
    }
    return runnersCopy.idle;
}

function ActivityIcon({ runner }: { runner: RunnerDTO }) {
    const className = "size-3.5 shrink-0 text-muted-foreground";
    if (runner.currentRuns.length > 0) {
        return <PlayIcon aria-hidden className={className} />;
    }
    if (!runner.online) {
        return <ClockAlertIcon aria-hidden className={className} />;
    }
    return <CircleDashedIcon aria-hidden className={className} />;
}

function RunnerActivity({
    runner,
    board,
    boardsDictionary,
    formatDateTime,
}: {
    runner: RunnerDTO;
    board: RunnerListProps["board"];
    boardsDictionary: BoardsDictionary;
    formatDateTime: (value: string) => string;
}) {
    const runnersCopy = boardsDictionary.credentials.runners;
    return (
        <>
            {runner.slots > 1 && runner.online ? (
                <p className="text-sm tabular-nums">
                    {fillMessage(runnersCopy.slotsBusy, {
                        busy: runner.currentRuns.length,
                        slots: runner.slots,
                    })}
                </p>
            ) : null}
            {runner.currentRuns.length > 0 ? (
                runner.currentRuns.map((run) => (
                    <p
                        className="flex items-center gap-1.5 text-sm"
                        key={run.cardId || run.boardId}
                    >
                        <ActivityIcon runner={runner} />
                        {runLine(run, board, boardsDictionary)}
                    </p>
                ))
            ) : (
                <p className="flex items-center gap-1.5 text-sm">
                    <ActivityIcon runner={runner} />
                    {idleLine(runner, boardsDictionary, formatDateTime)}
                </p>
            )}
        </>
    );
}

function healthOf(runner: RunnerDTO, now: Date) {
    if (!(runner.online && runner.health)) {
        return { issues: [], blocked: false };
    }
    return {
        issues: runnerHealthIssues(runner.health, now),
        blocked: runnerHealthBlocksWork(runner.health, now),
    };
}

function issueMessage(
    issue: RunnerHealthIssue,
    runner: RunnerDTO,
    copy: BoardsDictionary["credentials"]["runners"]["health"],
    formatDateTime: (value: string) => string
): string {
    const expiresAt = runner.health?.login.expiresAt;
    if (issue === "login_interactive" && !expiresAt) {
        return copy.loginInteractiveUndated;
    }
    return fillMessage(copy.issues[issue], {
        date: expiresAt ? formatDateTime(expiresAt) : null,
    });
}

type HealthProps = {
    runner: RunnerDTO;
    dictionary: BoardsDictionary;
};

function HealthBadge({
    runner,
    blocked,
    dictionary,
}: HealthProps & { blocked: boolean }) {
    if (!(runner.online && runner.health)) {
        return null;
    }
    const copy = dictionary.credentials.runners.health;
    return (
        <Badge dot variant={blocked ? "destructive" : "success"}>
            {blocked ? copy.blocked : copy.ready}
        </Badge>
    );
}

function HealthDetails({
    runner,
    issues,
    dictionary,
    formatDateTime,
}: HealthProps & {
    issues: RunnerHealthIssue[];
    formatDateTime: (value: string) => string;
}) {
    const copy = dictionary.credentials.runners.health;
    return (
        <>
            {runner.online && runner.health === null ? (
                <p className="text-muted-foreground text-xs">
                    <TextWithCode>{copy.unknown}</TextWithCode>
                </p>
            ) : null}
            {issues.length > 0 ? (
                <ul className="flex flex-col gap-0.5 text-xs">
                    {issues.map((issue) => (
                        <li
                            className={
                                RUNNER_BLOCKING_HEALTH_ISSUES.has(issue)
                                    ? "text-destructive"
                                    : "text-warning"
                            }
                            key={issue}
                        >
                            <TextWithCode>
                                {issueMessage(
                                    issue,
                                    runner,
                                    copy,
                                    formatDateTime
                                )}
                            </TextWithCode>
                        </li>
                    ))}
                </ul>
            ) : null}
        </>
    );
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
    const now = new Date();

    if (runners.length === 0) {
        return <EmptyState description={runnersCopy.empty} />;
    }

    return (
        <ul className="flex flex-col divide-y rounded-lg border bg-card">
            {runners.map((runner) => {
                const { issues, blocked } = healthOf(runner, now);
                return (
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
                                    pulse={runner.currentRuns.length > 0}
                                    variant={
                                        runner.online ? "success" : "neutral"
                                    }
                                >
                                    {runner.online ? (
                                        <WifiIcon
                                            aria-hidden
                                            className="size-3"
                                        />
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
                                <HealthBadge
                                    blocked={blocked}
                                    dictionary={boardsDictionary}
                                    runner={runner}
                                />
                            </div>
                            <RunnerActivity
                                board={board}
                                boardsDictionary={boardsDictionary}
                                formatDateTime={formatDateTime}
                                runner={runner}
                            />
                            <HealthDetails
                                dictionary={boardsDictionary}
                                formatDateTime={formatDateTime}
                                issues={issues}
                                runner={runner}
                            />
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
                );
            })}
        </ul>
    );
}
