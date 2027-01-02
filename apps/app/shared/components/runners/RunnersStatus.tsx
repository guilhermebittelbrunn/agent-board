"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import {
    Popover,
    PopoverContent,
    PopoverTrigger,
} from "@repo/design-system/components/ui/popover";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import type { RunnerDTO } from "@repo/sdk/src/types";
import { CpuIcon } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useState } from "react";
import { useListRunners } from "@/shared/hooks/useListRunners";
import { withLocalePath } from "@/shared/lib/localePath";
import {
    type RunnerAvailabilityTone,
    runnerAvailability,
    takesDiscoveries,
} from "@/shared/lib/runnerAvailability";
import { runnerBoards } from "@/shared/lib/runnerBoards";
import { RUNNER_SETUP_COMMANDS } from "@/shared/lib/runnerCommands";

const RUNNERS_IDLE_POLL_MS = 120_000;
const RUNNERS_OPEN_POLL_MS = 15_000;
const POPOVER_EDGE_GAP_PX = 12;
const STATUS_COLUMN_CLASS = "w-24";

const DOT_TONE: Record<RunnerAvailabilityTone, string> = {
    free: "bg-success",
    busy: "bg-warning",
    offline: "bg-muted-foreground/60",
};

type RunnersCopy = ReturnType<
    typeof getDictionary
>["dictionary"]["apps"]["app"]["shared"]["runners"];

function fill(template: string, values: Record<string, string | number>) {
    return Object.entries(values).reduce(
        (text, [name, value]) => text.replaceAll(`{${name}}`, String(value)),
        template
    );
}

function boardPath(boardId: string): string {
    return `/boards/${encodeURIComponent(boardId)}`;
}

function RunLink({
    run,
    locale,
    runnersCopy,
    onNavigate,
}: {
    run: RunnerDTO["currentRuns"][number];
    locale: string;
    runnersCopy: RunnersCopy;
    onNavigate: () => void;
}) {
    const target = {
        discovery: {
            path: `${boardPath(run.boardId)}/discoveries`,
            label: runnersCopy.runningDiscovery,
        },
        audit: {
            path: boardPath(run.boardId),
            label: runnersCopy.runningAudit,
        },
        setup: {
            path: "/boards/new",
            label: runnersCopy.runningSetup,
        },
        cycle: {
            path: `${boardPath(run.boardId)}/cycles`,
            label: runnersCopy.runningCycle,
        },
        card: {
            path: `${boardPath(run.boardId)}/cards/${encodeURIComponent(run.slug)}`,
            label: fill(runnersCopy.running, {
                slug: run.slug,
                stage: run.stageKey,
            }),
        },
    }[run.kind];
    return (
        <Link
            className="w-fit text-signal text-sm underline-offset-2 hover:underline"
            href={withLocalePath(locale, target.path)}
            onClick={onNavigate}
        >
            {target.label}
        </Link>
    );
}

function RunnerActivity({
    runner,
    locale,
    runnersCopy,
    onNavigate,
}: {
    runner: RunnerDTO;
    locale: string;
    runnersCopy: RunnersCopy;
    onNavigate: () => void;
}) {
    if (runner.currentRuns.length === 0) {
        return (
            <p className="text-muted-foreground text-sm">
                {runner.online ? runnersCopy.idle : runnersCopy.offlineIdle}
            </p>
        );
    }
    return (
        <>
            {runner.currentRuns.map((run) => (
                <RunLink
                    key={run.cardId || run.boardId}
                    locale={locale}
                    onNavigate={onNavigate}
                    run={run}
                    runnersCopy={runnersCopy}
                />
            ))}
        </>
    );
}

function RunnerRow({
    runner,
    locale,
    runnersCopy,
    onNavigate,
}: {
    runner: RunnerDTO;
    locale: string;
    runnersCopy: RunnersCopy;
    onNavigate: () => void;
}) {
    const boards = runnerBoards(runner);
    return (
        <li className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 flex-col gap-1">
                <span
                    className="min-w-0 truncate font-medium font-mono text-[13px]"
                    translate="no"
                >
                    {runner.name}
                </span>
                <RunnerActivity
                    locale={locale}
                    onNavigate={onNavigate}
                    runner={runner}
                    runnersCopy={runnersCopy}
                />
                {takesDiscoveries(runner) ? null : (
                    <p className="text-warning text-xs">
                        {runnersCopy.outdated}
                    </p>
                )}
            </div>
            <div
                className={cn(
                    "flex shrink-0 flex-col gap-1",
                    STATUS_COLUMN_CLASS
                )}
            >
                <Badge
                    className="w-full"
                    dot
                    pulse={runner.currentRuns.length > 0}
                    variant={runner.online ? "success" : "neutral"}
                >
                    {runner.online ? runnersCopy.online : runnersCopy.offline}
                </Badge>
                {boards.map((board) => (
                    <Badge
                        className="w-full justify-start"
                        key={board.boardId}
                        title={board.boardName}
                        variant="outline"
                    >
                        <span className="sr-only">
                            {fill(runnersCopy.boardBadge, {
                                name: board.boardName,
                            })}
                        </span>
                        <span aria-hidden className="min-w-0 truncate">
                            {board.boardName}
                        </span>
                    </Badge>
                ))}
            </div>
        </li>
    );
}

function CommandHint({ hint, command }: { hint: string; command: string }) {
    return (
        <div className="flex flex-col gap-1.5 border-t px-4 py-3">
            <p className="text-muted-foreground text-xs">{hint}</p>
            <code
                className="w-fit max-w-full overflow-x-auto whitespace-nowrap rounded-sm bg-muted px-2 py-1 font-mono text-[13px]"
                translate="no"
            >
                {command}
            </code>
        </div>
    );
}

function TriggerContent({
    compact,
    counts,
    isOffline,
    online,
    runnersCopy,
    tone,
}: {
    compact: boolean;
    counts: { online: number; busy: number };
    isOffline: boolean;
    online: number;
    runnersCopy: ReturnType<
        typeof getDictionary
    >["dictionary"]["apps"]["app"]["shared"]["runners"];
    tone: keyof typeof DOT_TONE;
}) {
    return (
        <>
            <span aria-hidden className="relative flex items-center">
                <CpuIcon className={cn("size-4", !compact && "sm:hidden")} />
                <span
                    className={cn(
                        "size-2 shrink-0 rounded-full",
                        DOT_TONE[tone],
                        compact
                            ? "-top-0.5 -right-0.5 absolute ring-2 ring-background"
                            : "max-sm:-top-0.5 max-sm:-right-0.5 max-sm:absolute max-sm:ring-2 max-sm:ring-background"
                    )}
                />
            </span>
            <span
                aria-hidden
                className={cn("text-xs", !compact && "sm:hidden")}
            >
                {online}
            </span>
            {compact ? null : (
                <span
                    aria-hidden
                    className="hidden font-normal text-muted-foreground text-xs sm:inline"
                >
                    {isOffline
                        ? runnersCopy.summaryNone
                        : fill(runnersCopy.summary, counts)}
                </span>
            )}
        </>
    );
}

/** How many of the person's runners are online and busy, next to the notifications bell. */
export default function RunnersStatus({
    compact = false,
}: {
    compact?: boolean;
}) {
    const { dictionary, locale } = getDictionary();
    const runnersCopy = dictionary.apps.app.shared.runners;
    const params = useParams<{ id?: string }>();
    const boardId = typeof params?.id === "string" ? params.id : null;
    const [open, setOpen] = useState(false);
    const { data: runners, isSuccess } = useListRunners({
        poll: true,
        intervalMs: open ? RUNNERS_OPEN_POLL_MS : RUNNERS_IDLE_POLL_MS,
        refetchOnFocus: open,
    });

    if (!isSuccess) {
        return null;
    }

    const availability = runnerAvailability(runners);
    const isOffline = availability.tone === "offline";
    const counts = { online: availability.online, busy: availability.busy };
    const ordered = [...runners].sort(
        (left, right) => Number(right.online) - Number(left.online)
    );
    const showIntro = ordered.length === 0 || isOffline;
    const close = () => setOpen(false);

    return (
        <Popover onOpenChange={setOpen} open={open}>
            <PopoverTrigger asChild>
                <Button
                    aria-label={
                        isOffline
                            ? runnersCopy.triggerLabelNone
                            : fill(runnersCopy.triggerLabel, counts)
                    }
                    className="shrink-0 gap-1.5 px-2 tabular-nums"
                    data-runners-tone={availability.tone}
                    size="sm"
                    variant="ghost"
                >
                    <TriggerContent
                        compact={compact}
                        counts={counts}
                        isOffline={isOffline}
                        online={availability.online}
                        runnersCopy={runnersCopy}
                        tone={availability.tone}
                    />
                </Button>
            </PopoverTrigger>
            <PopoverContent
                align="end"
                className="w-[min(22rem,calc(100vw-1.5rem))] p-0"
                collisionPadding={POPOVER_EDGE_GAP_PX}
            >
                {showIntro ? (
                    <div className="flex flex-col gap-0.5 border-b px-4 py-3">
                        <p className="font-semibold text-sm">
                            {runnersCopy.title}
                        </p>
                        <p className="text-muted-foreground text-xs">
                            {runnersCopy.description}
                        </p>
                    </div>
                ) : null}
                {ordered.length === 0 ? (
                    <p className="px-4 py-3 text-muted-foreground text-sm">
                        {runnersCopy.empty}
                    </p>
                ) : (
                    <ul className="flex max-h-80 flex-col divide-y overflow-y-auto">
                        {ordered.map((runner) => (
                            <RunnerRow
                                key={runner.id}
                                locale={locale}
                                onNavigate={close}
                                runner={runner}
                                runnersCopy={runnersCopy}
                            />
                        ))}
                    </ul>
                )}
                {isOffline ? (
                    <CommandHint
                        command={RUNNER_SETUP_COMMANDS.start}
                        hint={runnersCopy.startHint}
                    />
                ) : null}
                {runners.some((runner) => !takesDiscoveries(runner)) ? (
                    <CommandHint
                        command={RUNNER_SETUP_COMMANDS.update}
                        hint={runnersCopy.updateHint}
                    />
                ) : null}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t px-4 py-2.5">
                    <Link
                        className="text-signal text-sm underline-offset-2 hover:underline"
                        href={withLocalePath(locale, "/runners/queue")}
                        onClick={close}
                    >
                        {runnersCopy.queueLink}
                    </Link>
                    {boardId ? (
                        <Link
                            className="text-signal text-sm underline-offset-2 hover:underline"
                            href={withLocalePath(
                                locale,
                                `${boardPath(boardId)}/settings?section=runners`
                            )}
                            onClick={close}
                        >
                            {runnersCopy.settingsLink}
                        </Link>
                    ) : null}
                </div>
            </PopoverContent>
        </Popover>
    );
}
