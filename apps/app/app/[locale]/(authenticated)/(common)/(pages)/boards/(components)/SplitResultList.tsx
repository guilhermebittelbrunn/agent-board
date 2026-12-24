"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Card } from "@repo/design-system/components/ui/card";
import { getDictionary } from "@repo/internationalization/client";
import type { CardSplitDTO } from "@repo/sdk/src/types";
import Link from "next/link";
import { useEffect, useRef } from "react";
import { COMMON_ROUTES } from "../../../paths";
import type { BoardsDictionary } from "./boardConfigIssueMessage";

/** What became of each part of a split request, on the card that asked for it. */
export function SplitResultList({
    boardId,
    split,
    boardsDictionary,
    focusTitle = false,
}: {
    boardId: string;
    split: CardSplitDTO;
    boardsDictionary: BoardsDictionary;
    /** Set when the parts were just turned into drafts here, so keyboard focus is not lost. */
    focusTitle?: boolean;
}) {
    const { dictionary, locale } = getDictionary();
    const splitCopy = boardsDictionary.drafts.split;
    const title = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        if (focusTitle) {
            title.current?.focus();
        }
    }, [focusTitle]);

    return (
        <Card className="gap-4 p-4 sm:p-5">
            <h2
                className="w-fit rounded-xs font-semibold text-sm tracking-tight outline-none focus-visible:ring-2 focus-visible:ring-ring"
                ref={title}
                tabIndex={-1}
            >
                {splitCopy.resultTitle}
            </h2>
            <ol className="flex flex-col divide-y divide-border">
                {split.parts.map((part) => (
                    <li
                        className="flex min-w-0 flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0"
                        key={part.slug}
                    >
                        <span className="min-w-0 break-words text-sm">
                            {part.title}
                        </span>
                        {part.draftSlug === null ? (
                            <Badge variant="neutral">
                                {splitCopy.dismissed}
                            </Badge>
                        ) : (
                            <Link
                                aria-label={`${splitCopy.draftCreated}: ${part.title}`}
                                className="rounded-xs text-signal text-sm underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                                href={
                                    COMMON_ROUTES(
                                        dictionary,
                                        locale
                                    ).boards.card(boardId, part.draftSlug).url
                                }
                            >
                                {splitCopy.draftCreated}
                            </Link>
                        )}
                    </li>
                ))}
            </ol>
        </Card>
    );
}
