"use client";

import { Skeleton } from "@repo/design-system/components/ui/skeleton";
import {
    ToggleGroup,
    ToggleGroupItem,
} from "@repo/design-system/components/ui/toggle-group";
import { getDictionary } from "@repo/internationalization/client";
import {
    type BoardConfig,
    isStalledDays,
    STALLED_DAYS,
    type StalledDays,
} from "@repo/kanban-contract";
import FormattedError from "@repo/shared/utils/helpers/formattedError";
import { handleClientError } from "@repo/shared/utils/helpers/handleClientError";
import Link from "next/link";
import { useId, useMemo } from "react";
import { LoadErrorState } from "@/shared/components/ui/LoadErrorState";
import { useNow } from "@/shared/hooks/useNow";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { COMMON_ROUTES } from "../../../paths";
import { useListBoardCards } from "../(hooks)/useListBoardCards";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { LINK_CLASS } from "./FlowDeliveries";
import { stageColumnName } from "./stageColumnName";
import { groupStalledCards, stalledGroupLabel } from "./stalledCardGroups";

const CLOCK_TICK_MS = 3_600_000;
const SKELETON_ROWS = ["first", "second", "third"];

type StalledCardsProps = {
    boardId: string;
    config: Pick<BoardConfig, "stages">;
    days: StalledDays;
    onDaysChange: (days: StalledDays) => void;
    boardsDictionary: BoardsDictionary;
};

export function StalledCards({
    boardId,
    config,
    days,
    onDaysChange,
    boardsDictionary,
}: StalledCardsProps) {
    const copy = boardsDictionary.metrics.stalled;
    const columnCopy = boardsDictionary.board.columns;
    const headingId = useId();
    const formatDateTime = useFormatDisplayDateTime();
    const { dictionary, locale } = getDictionary();
    const routes = COMMON_ROUTES(dictionary, locale);
    const { data: cards, isPending, error } = useListBoardCards(boardId);
    const now = useNow(CLOCK_TICK_MS);
    const groups = useMemo(
        () => groupStalledCards(cards, new Date(now), days),
        [cards, now, days]
    );
    const total = groups.reduce((sum, group) => sum + group.items.length, 0);
    const failedToLoad = Boolean(error) && cards.length === 0;

    const dayCount = (count: number) =>
        count === 1 ? copy.dayOne : fillMessage(copy.dayOther, { count });
    const cardCount = (count: number) =>
        count === 1
            ? columnCopy.countOne
            : fillMessage(columnCopy.countOther, { count });

    const summary = () => {
        if (isPending) {
            return copy.loading;
        }
        return total === 0
            ? fillMessage(copy.empty, { limit: dayCount(days) })
            : fillMessage(copy.total, {
                  cards: cardCount(total),
                  limit: dayCount(days),
              });
    };

    return (
        <section aria-labelledby={headingId} className="flex flex-col gap-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
                <div className="flex min-w-0 flex-col gap-1">
                    <h2
                        className="font-semibold text-base tracking-tight"
                        id={headingId}
                    >
                        {copy.title}
                    </h2>
                    <p className="text-muted-foreground text-sm">
                        {copy.description}
                    </p>
                </div>
                <ToggleGroup
                    aria-label={copy.limit}
                    className="h-8 gap-0.5 rounded-md bg-muted p-0.5 max-md:h-11"
                    onValueChange={(next) => {
                        const limit = Number(next);
                        if (isStalledDays(limit)) {
                            onDaysChange(limit);
                        }
                    }}
                    spacing={1}
                    type="single"
                    value={String(days)}
                >
                    {STALLED_DAYS.map((limit) => (
                        <ToggleGroupItem
                            className="h-7 min-w-0 rounded-sm px-2.5 text-[13px] text-muted-foreground hover:bg-transparent hover:text-foreground data-[state=on]:bg-card data-[state=on]:text-foreground data-[state=on]:shadow-xs max-md:h-10 max-md:px-3 dark:data-[state=on]:bg-accent"
                            key={limit}
                            value={String(limit)}
                        >
                            {dayCount(limit)}
                        </ToggleGroupItem>
                    ))}
                </ToggleGroup>
            </div>
            {failedToLoad ? (
                <LoadErrorState
                    message={handleClientError(
                        new FormattedError(error, locale)
                    )}
                />
            ) : (
                <output className="text-muted-foreground text-sm">
                    {summary()}
                </output>
            )}
            {isPending
                ? SKELETON_ROWS.map((row) => (
                      <Skeleton aria-hidden className="h-11 w-full" key={row} />
                  ))
                : null}
            {groups.map((group) => (
                <div className="flex flex-col gap-2" key={group.key}>
                    <div className="flex items-baseline gap-2">
                        <h3 className="font-medium text-sm">
                            {stalledGroupLabel(group.key, boardsDictionary)}
                        </h3>
                        <span className="text-muted-foreground text-xs tabular-nums">
                            {cardCount(group.items.length)}
                        </span>
                    </div>
                    <ul className="divide-y rounded-lg border">
                        {group.items.map((item) => (
                            <li
                                className="flex flex-col gap-1 px-4 py-3 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                                key={item.card.id}
                            >
                                <Link
                                    className={`min-w-0 break-words font-medium text-sm ${LINK_CLASS}`}
                                    href={
                                        routes.boards.card(
                                            boardId,
                                            item.card.slug
                                        ).url
                                    }
                                >
                                    {item.card.title}
                                </Link>
                                <span className="flex shrink-0 flex-wrap gap-x-3 text-muted-foreground text-xs">
                                    <span>
                                        {stageColumnName(
                                            config,
                                            item.card.stageKey,
                                            boardsDictionary
                                        ) ?? columnCopy.removedStage}
                                    </span>
                                    <time
                                        className="tabular-nums"
                                        dateTime={item.lastMovementAt}
                                        title={formatDateTime(
                                            item.lastMovementAt
                                        )}
                                    >
                                        {fillMessage(copy.since, {
                                            days: dayCount(item.days),
                                        })}
                                    </time>
                                </span>
                            </li>
                        ))}
                    </ul>
                </div>
            ))}
        </section>
    );
}
