"use client";

import { getDictionary } from "@repo/internationalization/client";
import type { CardRequestDTO } from "@repo/sdk/src/types";
import Link from "next/link";
import { COMMON_ROUTES } from "../../../paths";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { eventAnchorId } from "./CardEventItem";

type FollowupOrigin = NonNullable<CardRequestDTO["followup"]>;

/** Where a draft born from a suggestion came from, linking to the report that suggested it. */
export function FollowupOrigin({
    boardId,
    followup,
    boardsDictionary,
}: {
    boardId: string;
    followup: FollowupOrigin;
    boardsDictionary: BoardsDictionary;
}) {
    const { dictionary, locale } = getDictionary();
    const href = `${COMMON_ROUTES(dictionary, locale).boards.card(boardId, followup.cardSlug).url}#${eventAnchorId(followup.eventId)}`;

    return (
        <Link
            className="w-fit max-w-full break-words rounded-xs text-signal text-xs underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            href={href}
        >
            {fillMessage(boardsDictionary.drafts.detail.followupFrom, {
                title: followup.cardTitle,
            })}
        </Link>
    );
}
