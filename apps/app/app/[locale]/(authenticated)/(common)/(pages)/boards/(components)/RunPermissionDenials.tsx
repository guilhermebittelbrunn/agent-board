"use client";

import type { RunSessionEventDTO } from "@repo/sdk/src/types";
import { useId } from "react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { RunnerCommandLine } from "./RunnerCommandLine";

export type DenialEvent = Extract<RunSessionEventDTO, { kind: "denial" }>;

type RunPermissionDenialsProps = {
    events: DenialEvent[];
    total: number;
    boardsDictionary: BoardsDictionary;
    formatTime: (iso: string) => string;
};

export function RunPermissionDenials({
    events,
    total,
    boardsDictionary,
    formatTime,
}: RunPermissionDenialsProps) {
    const headingId = useId();
    const runsCopy = boardsDictionary.cardDetail.runs;
    const denialsCopy = runsCopy.session.denials;
    const missing = Math.max(0, total - events.length);

    return (
        <section
            aria-labelledby={headingId}
            className="flex min-w-0 flex-col gap-2"
        >
            <h3 className="font-medium text-sm" id={headingId}>
                {denialsCopy.title}
            </h3>
            <p className="text-muted-foreground text-xs">{denialsCopy.intro}</p>
            {events.length > 0 ? (
                <ul className="flex flex-col gap-3">
                    {events.map((event) => (
                        <li
                            className="flex min-w-0 flex-col gap-1"
                            key={event.seq}
                        >
                            <span className="text-muted-foreground text-xs">
                                {formatTime(event.at)}
                                {event.subagent
                                    ? ` · ${runsCopy.session.subagent}`
                                    : null}
                            </span>
                            <span className="min-w-0 font-mono text-xs [overflow-wrap:anywhere]">
                                <span className="font-medium">
                                    {event.name}
                                </span>
                                {event.detail === "" ? null : (
                                    <span className="text-muted-foreground">
                                        {"  "}
                                        {event.detail}
                                    </span>
                                )}
                            </span>
                            {event.blockedBy !== null ? (
                                <p className="text-xs">
                                    <span className="font-medium">
                                        {denialsCopy.blockedBy[event.blockedBy]}
                                    </span>{" "}
                                    <span className="text-muted-foreground">
                                        {
                                            denialsCopy.blockedByHint[
                                                event.blockedBy
                                            ]
                                        }
                                    </span>
                                </p>
                            ) : null}
                            {event.blockedBy === null &&
                            event.rules.length === 0 ? (
                                <p className="text-muted-foreground text-xs">
                                    {denialsCopy.noRule}
                                </p>
                            ) : null}
                            {event.rules.map((rule) => (
                                <RunnerCommandLine
                                    boardsDictionary={boardsDictionary}
                                    command={rule}
                                    key={rule}
                                    labels={{
                                        copy: denialsCopy.copy,
                                        copied: denialsCopy.copied,
                                        copyFailed: denialsCopy.copyFailed,
                                        copyAria: fillMessage(
                                            denialsCopy.copyAria,
                                            { rule }
                                        ),
                                    }}
                                />
                            ))}
                        </li>
                    ))}
                </ul>
            ) : null}
            {missing > 0 ? (
                <p className="text-muted-foreground text-xs">
                    {fillMessage(denialsCopy.missing, { count: missing })}
                </p>
            ) : null}
        </section>
    );
}
