"use client";

import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import {
    type BoardConfig,
    cardTurn,
    pullRequestRequiresChecks,
} from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { ClockIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { useListRunners } from "@/shared/hooks/useListRunners";
import { useNow } from "@/shared/hooks/useNow";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { runnerAvailability } from "@/shared/lib/runnerAvailability";
import { RUNNER_SETUP_COMMANDS } from "@/shared/lib/runnerCommands";
import { useBoardDispatchPause } from "../(hooks)/useBoardDispatchPause";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { cardTurnStatus, needsClock } from "./cardTurnStatus";
import { type NextStepTone, nextStepOf } from "./nextStepOf";

const RETRY_TICK_MS = 5000;
const WAITING_RUNNERS_POLL_MS = 15_000;

const TONE_CLASS: Record<NextStepTone, string> = {
    runner: "border-signal/25 bg-signal/5",
    waiting: "border-border bg-muted/40",
    you: "border-warning/40 bg-warning/10",
    failed: "border-destructive/30 bg-destructive/5",
    none: "border-border bg-transparent",
};

const DOT_CLASS: Record<Exclude<NextStepTone, "waiting">, string> = {
    runner: "bg-signal motion-safe:animate-pulse",
    you: "bg-warning",
    failed: "bg-destructive",
    none: "bg-muted-foreground/50",
};

type CardNextStepProps = {
    card: CardDTO;
    config: Pick<BoardConfig, "stages">;
    credentialsHref: string;
    boardsDictionary: BoardsDictionary;
};

/** A line on top of the card that says whose move it is and what happens next. */
export function CardNextStep({
    card,
    config,
    credentialsHref,
    boardsDictionary,
}: CardNextStepProps) {
    const titleId = useId();
    const { dictionary } = getDictionary();
    const runnersCopy = dictionary.apps.app.shared.runners;
    const now = useNow(needsClock(card) ? RETRY_TICK_MS : null);
    const requireChecks = pullRequestRequiresChecks(config);
    const turn = cardTurn(card, { requireChecks });
    const {
        data: runners,
        isSuccess,
        refetch,
    } = useListRunners({
        poll: turn === "waiting_runner",
        intervalMs: WAITING_RUNNERS_POLL_MS,
    });
    const runKey = `${card.activeRunId ?? ""}:${turn}`;

    const lastRunKey = useRef(runKey);

    useEffect(() => {
        if (lastRunKey.current === runKey) {
            return;
        }
        lastRunKey.current = runKey;
        refetch();
    }, [runKey, refetch]);
    const formatDateTime = useFormatDisplayDateTime();
    const dispatchPaused = useBoardDispatchPause(card.boardId) !== null;
    const status = cardTurnStatus(card, now, { dispatchPaused, requireChecks });
    const step = nextStepOf(
        {
            card,
            status,
            config,
            availability: isSuccess ? runnerAvailability(runners) : null,
            formatDateTime,
        },
        boardsDictionary
    );

    return (
        <section
            aria-labelledby={titleId}
            className={cn(
                "flex items-start gap-3 rounded-lg border px-4 py-3",
                TONE_CLASS[step.tone]
            )}
            data-card-next-step={step.tone}
        >
            {step.tone === "waiting" ? (
                <ClockIcon
                    aria-hidden
                    className="mt-0.5 size-4 shrink-0 text-muted-foreground"
                />
            ) : (
                <span
                    aria-hidden
                    className={cn(
                        "mt-[7px] size-2 shrink-0 rounded-full",
                        DOT_CLASS[step.tone]
                    )}
                />
            )}
            <div className="flex min-w-0 flex-col gap-1.5">
                <h2
                    className="font-medium text-muted-foreground text-xs"
                    id={titleId}
                >
                    {boardsDictionary.cardDetail.nextStep.title}
                </h2>
                <p
                    aria-live="polite"
                    className="text-pretty text-sm leading-snug"
                    suppressHydrationWarning
                >
                    {step.message}
                </p>
                {step.needsRunner ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                        <code
                            className="rounded-sm bg-muted px-2 py-1 font-mono text-[13px]"
                            translate="no"
                        >
                            {RUNNER_SETUP_COMMANDS.start}
                        </code>
                        <Link
                            className="text-signal text-sm underline-offset-2 hover:underline"
                            href={credentialsHref}
                        >
                            {runnersCopy.credentialsLink}
                        </Link>
                    </div>
                ) : null}
            </div>
        </section>
    );
}
