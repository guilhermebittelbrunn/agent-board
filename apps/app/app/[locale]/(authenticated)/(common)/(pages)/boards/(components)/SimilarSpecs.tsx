"use client";

import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import { findSimilarSpecs, resolveColumnColors } from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";
import { ExternalLinkIcon } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { COMMON_ROUTES } from "../../../paths";
import { useListBoardCards } from "../(hooks)/useListBoardCards";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { cardColumnLabel } from "./boardSearchItems";
import { cardColumnId, columnColorClass, columnColorOf } from "./columnColor";

const TYPING_PAUSE_MS = 300;

type SimilarSpecsProps = {
    board: BoardViewDTO;
    text: string;
    originSlug?: string;
    /** Holds the cards as they are, so the draft being created never shows up as similar to itself. */
    paused: boolean;
    boardsDictionary: BoardsDictionary;
};

/** Cards of the board that look like the request being typed; it never stands in the way of creating. */
export function SimilarSpecs({
    board,
    text,
    originSlug,
    paused,
    boardsDictionary,
}: SimilarSpecsProps) {
    const { dictionary, locale } = getDictionary();
    const copy = boardsDictionary.drafts.newSpec.similar;
    const { data: cards } = useListBoardCards(board.id);
    const comparedCards = useRef(cards);
    if (!paused) {
        comparedCards.current = cards;
    }
    const candidates = comparedCards.current;
    const [settledText, setSettledText] = useState(text);

    useEffect(() => {
        const timer = window.setTimeout(
            () => setSettledText(text),
            TYPING_PAUSE_MS
        );
        return () => window.clearTimeout(timer);
    }, [text]);

    const matches = useMemo(
        () =>
            findSimilarSpecs(
                settledText,
                candidates.filter((card) => card.slug !== originSlug)
            ),
        [settledText, candidates, originSlug]
    );
    // A cleared field drops the list at once instead of waiting for the typing pause.
    const similar = text.trim() === "" ? [] : matches;
    const columnColors = resolveColumnColors(board.config, board.columnColors);
    const routes = COMMON_ROUTES(dictionary, locale);

    let announcement = "";
    if (similar.length === 1) {
        announcement = copy.countOne;
    } else if (similar.length > 1) {
        announcement = fillMessage(copy.count, { count: similar.length });
    }

    return (
        <>
            <p aria-live="polite" className="sr-only">
                {announcement}
            </p>
            {similar.length > 0 ? (
                <section className="flex min-w-0 flex-col gap-2">
                    <h3 className="font-medium text-[13px]">{copy.title}</h3>
                    <p className="text-pretty text-muted-foreground text-xs">
                        {copy.hint}
                    </p>
                    <ul className="flex flex-col gap-1">
                        {similar.map((card) => {
                            const column = cardColumnLabel(
                                card,
                                board.config,
                                boardsDictionary
                            );
                            const color = columnColorOf(
                                cardColumnId(card) ?? "",
                                columnColors
                            );
                            return (
                                <li
                                    className="flex flex-wrap items-center gap-x-2 gap-y-1"
                                    key={card.slug}
                                >
                                    <Link
                                        aria-label={fillMessage(copy.open, {
                                            title: card.title,
                                        })}
                                        className="flex min-h-6 min-w-0 items-center gap-1 rounded-xs text-sm underline-offset-2 hover:text-signal hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                        href={
                                            routes.boards.card(
                                                board.id,
                                                card.slug
                                            ).url
                                        }
                                        prefetch={false}
                                        rel="noreferrer"
                                        target="_blank"
                                    >
                                        <span className="wrap-anywhere line-clamp-2">
                                            {card.title}
                                        </span>
                                        <ExternalLinkIcon
                                            aria-hidden
                                            className="size-3 shrink-0 text-muted-foreground"
                                        />
                                    </Link>
                                    {column ? (
                                        <span
                                            className={cn(
                                                "text-muted-foreground text-xs",
                                                color &&
                                                    "w-fit max-w-full rounded-sm px-1.5 py-0.5 font-medium",
                                                columnColorClass(color)
                                            )}
                                        >
                                            {column}
                                        </span>
                                    ) : null}
                                </li>
                            );
                        })}
                    </ul>
                </section>
            ) : null}
        </>
    );
}
