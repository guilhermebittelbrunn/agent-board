"use client";

import { Button } from "@repo/design-system/components/ui/button";
import { cn } from "@repo/design-system/lib/utils";
import { getDictionary } from "@repo/internationalization/client";
import type { CardEventViewDTO } from "@repo/sdk/src/types";
import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { COMMON_ROUTES } from "../../../paths";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

export type SuggestionActions = {
    canDecide: boolean;
    /** `${eventId}-${index}` of the suggestion being sent, `null` when none is. */
    pendingKey: string | null;
    onDraft: (eventId: string, index: number) => void;
    onDismiss: (eventId: string, index: number) => void;
};

type SuggestionListProps = SuggestionActions & {
    event: Extract<CardEventViewDTO, { type: "report" }>;
    boardId: string;
    boardsDictionary: BoardsDictionary;
};

/**
 * Title and body are the agent's data, so they are shown as plain text, never as markdown
 * or HTML.
 */
export function SuggestionList({
    event,
    boardId,
    boardsDictionary,
    canDecide,
    pendingKey,
    onDraft,
    onDismiss,
}: SuggestionListProps) {
    const copy = boardsDictionary.cardDetail.suggestions;
    const { dictionary, locale } = getDictionary();
    const formatDateTime = useFormatDisplayDateTime();
    const listId = useId();
    const decidedKeyRef = useRef<string | null>(null);
    const statusRefs = useRef(new Map<string, HTMLDivElement>());

    useEffect(() => {
        const key = decidedKeyRef.current;
        const status = key ? statusRefs.current.get(key) : undefined;
        if (!status) {
            return;
        }
        // The decision adds an event, so the activity panel scrolls to its end in this same
        // commit, after this effect; focusing on the next frame keeps the status in view.
        const frame = requestAnimationFrame(() => {
            decidedKeyRef.current = null;
            status.focus();
        });
        return () => cancelAnimationFrame(frame);
    });

    return (
        <ul className="flex flex-col gap-3">
            {event.suggestions.map((suggestion, index) => {
                const state = event.suggestionStates[index];
                const key = `${event.id}-${index}`;
                const titleId = `${listId}-${index}`;
                const isSending = pendingKey === key;
                return (
                    <li className="flex min-w-0 flex-col gap-1.5" key={key}>
                        <p
                            className={cn(
                                "whitespace-pre-wrap break-words font-medium text-sm",
                                state?.status === "dismissed" &&
                                    "text-muted-foreground"
                            )}
                            id={titleId}
                        >
                            {suggestion.title}
                        </p>
                        <p className="whitespace-pre-wrap break-words text-muted-foreground text-sm">
                            {suggestion.body}
                        </p>
                        {state === undefined && canDecide ? (
                            <div className="flex flex-wrap gap-2">
                                <Button
                                    aria-describedby={titleId}
                                    disabled={pendingKey !== null}
                                    loading={isSending}
                                    onClick={() => {
                                        decidedKeyRef.current = key;
                                        onDraft(event.id, index);
                                    }}
                                    size="sm"
                                    type="button"
                                    variant="outline"
                                >
                                    {copy.draft}
                                </Button>
                                <Button
                                    aria-describedby={titleId}
                                    disabled={pendingKey !== null}
                                    onClick={() => {
                                        decidedKeyRef.current = key;
                                        onDismiss(event.id, index);
                                    }}
                                    size="sm"
                                    type="button"
                                    variant="ghost"
                                >
                                    {copy.dismiss}
                                </Button>
                            </div>
                        ) : null}
                        {state === undefined ? null : (
                            <div
                                className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-xs text-muted-foreground text-xs"
                                ref={(node) => {
                                    if (node) {
                                        statusRefs.current.set(key, node);
                                    } else {
                                        statusRefs.current.delete(key);
                                    }
                                }}
                                tabIndex={-1}
                            >
                                <span>
                                    {fillMessage(
                                        state.status === "drafted"
                                            ? copy.draftedBy
                                            : copy.dismissedBy,
                                        {
                                            login: state.byLogin,
                                            when: formatDateTime(state.at),
                                        }
                                    )}
                                </span>
                                {state.draftSlug === null ? null : (
                                    <Link
                                        className="rounded-xs text-signal underline-offset-2 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                                        href={
                                            COMMON_ROUTES(
                                                dictionary,
                                                locale
                                            ).boards.card(
                                                boardId,
                                                state.draftSlug
                                            ).url
                                        }
                                    >
                                        {copy.openDraft}
                                    </Link>
                                )}
                            </div>
                        )}
                    </li>
                );
            })}
        </ul>
    );
}
