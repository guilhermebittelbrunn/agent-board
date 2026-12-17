"use client";

import type { BoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { Fragment, useId } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { StageResultBadge } from "./StageResultBadge";
import { stageColumnName } from "./stageColumnName";
import { stageResultsInColumnOrder } from "./stageResults";

type CardStageResultsProps = {
    card: CardDTO;
    config: Pick<BoardConfig, "stages">;
    boardsDictionary: BoardsDictionary;
};

/** The last result each stage reported, in the order of the board's columns. */
export function CardStageResults({
    card,
    config,
    boardsDictionary,
}: CardStageResultsProps) {
    const titleId = useId();
    const formatDateTime = useFormatDisplayDateTime();
    const results = stageResultsInColumnOrder(card.stageResults ?? [], config);
    if (results.length === 0) {
        return null;
    }

    return (
        <section aria-labelledby={titleId} className="flex flex-col gap-2">
            <h2 className="font-semibold text-sm tracking-tight" id={titleId}>
                {boardsDictionary.cardDetail.stageResults.title}
            </h2>
            <dl className="grid grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-1.5 text-sm">
                {results.map((result) => (
                    <Fragment key={result.stageKey}>
                        <dt className="text-muted-foreground">
                            {stageColumnName(
                                config,
                                result.stageKey,
                                boardsDictionary
                            ) ?? result.stageKey}
                        </dt>
                        <dd className="flex min-w-0 flex-wrap items-center gap-2">
                            <StageResultBadge
                                boardsDictionary={boardsDictionary}
                                config={config}
                                result={result}
                            />
                            <time
                                className="text-muted-foreground text-xs"
                                dateTime={result.at}
                            >
                                {formatDateTime(result.at)}
                            </time>
                        </dd>
                    </Fragment>
                ))}
            </dl>
        </section>
    );
}
