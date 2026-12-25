"use client";

import { getDictionary } from "@repo/internationalization/client";
import type { CardRequestDTO } from "@repo/sdk/src/types";
import Link from "next/link";
import { COMMON_ROUTES } from "../../../paths";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

const LINK_CLASS =
    "break-words rounded-xs text-signal underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring";

/** Where a draft born from a split came from, and which sibling parts come before it. */
export function SplitOrigin({
    boardId,
    split,
    boardsDictionary,
}: {
    boardId: string;
    split: NonNullable<CardRequestDTO["split"]>;
    boardsDictionary: BoardsDictionary;
}) {
    const { dictionary, locale } = getDictionary();
    const splitCopy = boardsDictionary.drafts.split;
    const hrefOf = (slug: string) =>
        COMMON_ROUTES(dictionary, locale).boards.card(boardId, slug).url;

    return (
        <div className="flex min-w-0 flex-col items-start gap-1 text-xs">
            <Link
                className={`w-fit max-w-full ${LINK_CLASS}`}
                href={hrefOf(split.cardSlug)}
            >
                {fillMessage(splitCopy.origin, {
                    part: split.part,
                    total: split.total,
                    title: split.cardTitle,
                })}
            </Link>
            {split.dependsOn.length > 0 ? (
                <p className="flex min-w-0 flex-wrap gap-x-2 gap-y-1 text-muted-foreground">
                    <span>{splitCopy.originDependsOn}</span>
                    {split.dependsOn.map((dependency) => (
                        <Link
                            className={LINK_CLASS}
                            href={hrefOf(dependency.slug)}
                            key={dependency.slug}
                        >
                            {dependency.title}
                        </Link>
                    ))}
                </p>
            ) : null}
            {split.missing.length > 0 ? (
                <p className="break-words text-muted-foreground">
                    {fillMessage(splitCopy.originMissing, {
                        titles: split.missing.join(", "),
                    })}
                </p>
            ) : null}
        </div>
    );
}
