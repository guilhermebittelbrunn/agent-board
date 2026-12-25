"use client";

import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import type { CardRunDTO, RunSessionEventDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { useFormatDisplayTime } from "@/shared/lib/formatDisplayDateTime";
import { useFindCardRunSessionById } from "../(hooks)/useFindCardRunSessionById";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { runSessionEmptyReason } from "./cardRunLabels";
import { type DenialEvent, RunPermissionDenials } from "./RunPermissionDenials";
import { runSessionRefetchInterval } from "./runSessionRefetch";

type RunSessionLogProps = {
    boardId: string;
    slug: string;
    run: CardRunDTO;
    boardsDictionary: BoardsDictionary;
};

function SessionEvent({
    event,
    subagentLabel,
    deniedLabel,
    messageLabel,
    time,
}: {
    event: RunSessionEventDTO;
    subagentLabel: string;
    deniedLabel: string;
    messageLabel: string;
    time: string;
}) {
    const nested =
        (event.kind === "tool" || event.kind === "denial") && event.subagent;
    return (
        <li
            className={cn(
                "flex min-w-0 flex-col gap-0.5 text-sm",
                nested && "ml-4 border-border border-l pl-3"
            )}
        >
            <span className="text-muted-foreground text-xs">
                {time}
                {nested ? ` · ${subagentLabel}` : null}
            </span>
            {event.kind === "message" ? (
                <span className="font-medium">
                    {fillMessage(messageLabel, { login: event.author.login })}
                </span>
            ) : null}
            {event.kind === "text" || event.kind === "message" ? (
                <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">
                    {event.text}
                </span>
            ) : (
                <span className="min-w-0 font-mono text-xs [overflow-wrap:anywhere]">
                    {event.kind === "denial" ? (
                        <span className="font-sans text-warning">
                            {deniedLabel}
                            {"  "}
                        </span>
                    ) : null}
                    <span className="font-medium">{event.name}</span>
                    {event.detail === "" ? null : (
                        <span className="text-muted-foreground">
                            {"  "}
                            {event.detail}
                        </span>
                    )}
                </span>
            )}
        </li>
    );
}

/** The summary the runner sent for one run. Everything renders as plain text: the agent read files and specs that are data, not markup. */
export function RunSessionLog({
    boardId,
    slug,
    run,
    boardsDictionary,
}: RunSessionLogProps) {
    const { locale } = getDictionary();
    const runsCopy = boardsDictionary.cardDetail.runs;
    const sessionCopy = runsCopy.session;
    const formatTime = useFormatDisplayTime();
    const { data, isLoading, error } = useFindCardRunSessionById(
        boardId,
        slug,
        run.id,
        run
    );

    if (isLoading) {
        return (
            <div className="flex flex-col gap-2">
                <Skeleton className="h-4 w-1/3" />
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-4 w-2/3" />
            </div>
        );
    }
    if (error) {
        return (
            <LoadErrorState
                message={handleClientError(new FormattedError(error, locale))}
            />
        );
    }
    const denialEvents = (data?.events ?? []).filter(
        (event): event is DenialEvent => event.kind === "denial"
    );
    const denialsBlock =
        denialEvents.length > 0 || run.permissionDenials > 0 ? (
            <RunPermissionDenials
                boardsDictionary={boardsDictionary}
                events={denialEvents}
                formatTime={formatTime}
                total={run.permissionDenials}
            />
        ) : null;
    if (!data?.recorded || data.events.length === 0) {
        const reason = runSessionEmptyReason(run, data, Date.now());
        return (
            <div className="flex min-w-0 flex-col gap-3">
                <p className="text-muted-foreground text-sm">
                    {sessionCopy.empty[reason]}
                </p>
                {denialsBlock}
            </div>
        );
    }
    const live = runSessionRefetchInterval(run, data, Date.now()) !== false;
    return (
        <section
            aria-label={sessionCopy.title}
            className="flex min-w-0 flex-col gap-3"
        >
            {denialsBlock}
            {data.truncated ? (
                <p className="text-muted-foreground text-xs">
                    {fillMessage(sessionCopy.truncated, {
                        count: data.droppedCount,
                    })}
                </p>
            ) : null}
            <ol className="flex flex-col gap-2">
                {data.events.map((event) => (
                    <SessionEvent
                        deniedLabel={sessionCopy.deniedEvent}
                        event={event}
                        key={event.seq}
                        messageLabel={sessionCopy.message}
                        subagentLabel={sessionCopy.subagent}
                        time={formatTime(event.at)}
                    />
                ))}
            </ol>
            {live ? (
                <p className="text-muted-foreground text-xs">
                    {sessionCopy.live}
                </p>
            ) : null}
        </section>
    );
}
