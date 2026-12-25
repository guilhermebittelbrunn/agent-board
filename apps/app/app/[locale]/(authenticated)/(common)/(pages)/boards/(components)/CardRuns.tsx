"use client";

import {
    Accordion,
    AccordionContent,
    AccordionItem,
    AccordionTrigger,
} from "@repo/design-system/components/ui/accordion";
import {
    Empty,
    EmptyDescription,
    EmptyHeader,
} from "@repo/design-system/components/ui/empty";
import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import { getDictionary } from "@repo/internationalization/client";
import type { BoardViewDTO, CardDTO, CardRunDTO } from "@repo/sdk/src/types";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { useListCardRuns } from "../(hooks)/useListCardRuns";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import {
    formatRunDuration,
    runOutcomeLabel,
    runPermissionDenialsLabel,
    runResumeLabel,
    runRunnerLabel,
    runTurnsLabel,
} from "./cardRunLabels";
import { RunSessionLog } from "./RunSessionLog";
import { stageColumnName } from "./stageColumnName";

type CardRunsProps = {
    board: BoardViewDTO;
    card: CardDTO;
    boardsDictionary: BoardsDictionary;
    /** The expanded run; empty for none. */
    openRunId: string;
    onOpenRun: (runId: string) => void;
    /** The run a link asked for, which also takes the focus. */
    focusRunId?: string | null;
};

const focusOnAttach = (node: HTMLButtonElement | null) => node?.focus();

function RunSummary({
    run,
    board,
    boardsDictionary,
}: {
    run: CardRunDTO;
    board: BoardViewDTO;
    boardsDictionary: BoardsDictionary;
}) {
    const runsCopy = boardsDictionary.cardDetail.runs;
    const formatDateTime = useFormatDisplayDateTime();
    const facts = [
        run.startedAt === null
            ? runsCopy.notStarted
            : fillMessage(runsCopy.startedAt, {
                  date: formatDateTime(run.startedAt),
              }),
        runRunnerLabel(run, runsCopy),
        run.modelOverride === null
            ? null
            : fillMessage(runsCopy.modelOverride, {
                  model: run.modelOverride.model,
                  effort: boardsDictionary.effort[run.modelOverride.effort],
              }),
        run.durationMs === null
            ? null
            : formatRunDuration(run.durationMs, runsCopy),
        run.turns === null ? null : runTurnsLabel(run.turns, runsCopy),
        runResumeLabel(run.resume, runsCopy),
    ].filter((fact): fact is string => fact !== null);

    return (
        <span className="flex min-w-0 flex-1 flex-col gap-1">
            <span className="flex flex-wrap items-baseline gap-x-2">
                <span>
                    {stageColumnName(
                        board.config,
                        run.stageKey,
                        boardsDictionary
                    ) ?? run.stageKey}
                </span>
                <span className="font-normal text-muted-foreground text-xs">
                    {fillMessage(runsCopy.attempt, { n: run.attempt })}
                </span>
                <span className="font-normal text-xs">
                    {runOutcomeLabel(run, runsCopy)}
                </span>
                {run.permissionDenials > 0 ? (
                    <span className="font-normal text-warning text-xs">
                        {runPermissionDenialsLabel(
                            run.permissionDenials,
                            runsCopy
                        )}
                    </span>
                ) : null}
            </span>
            <span className="font-normal text-muted-foreground text-xs [overflow-wrap:anywhere]">
                {facts.join(" · ")}
            </span>
        </span>
    );
}

function RunsSkeleton() {
    return (
        <div className="flex flex-col gap-3">
            {["first", "second", "third"].map((key) => (
                <Skeleton className="h-12 w-full" key={key} />
            ))}
        </div>
    );
}

/** One row per run of the card, newest first; opening a row reads that run's session only. */
export function CardRuns({
    board,
    card,
    boardsDictionary,
    openRunId,
    onOpenRun,
    focusRunId,
}: CardRunsProps) {
    const { locale } = getDictionary();
    const runsCopy = boardsDictionary.cardDetail.runs;
    const {
        data: runs,
        isLoading,
        error,
    } = useListCardRuns(board.id, card.slug);

    if (isLoading) {
        return <RunsSkeleton />;
    }
    if (error) {
        return (
            <LoadErrorState
                message={handleClientError(new FormattedError(error, locale))}
            />
        );
    }
    if (runs.length === 0) {
        return (
            <Empty className="border border-border border-dashed">
                <EmptyHeader>
                    <EmptyDescription>{runsCopy.empty}</EmptyDescription>
                </EmptyHeader>
            </Empty>
        );
    }
    return (
        <Accordion
            collapsible
            onValueChange={onOpenRun}
            type="single"
            value={openRunId}
        >
            {runs.map((run) => (
                <AccordionItem key={run.id} value={run.id}>
                    <AccordionTrigger
                        ref={run.id === focusRunId ? focusOnAttach : undefined}
                    >
                        <RunSummary
                            board={board}
                            boardsDictionary={boardsDictionary}
                            run={run}
                        />
                    </AccordionTrigger>
                    <AccordionContent>
                        <RunSessionLog
                            boardId={board.id}
                            boardsDictionary={boardsDictionary}
                            run={run}
                            slug={card.slug}
                        />
                    </AccordionContent>
                </AccordionItem>
            ))}
        </Accordion>
    );
}
