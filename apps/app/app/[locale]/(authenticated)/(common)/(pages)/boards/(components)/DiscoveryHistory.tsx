"use client";

import { isDiscoveryLive } from "@repo/kanban-contract";
import type { DiscoveryDTO } from "@repo/sdk/src/types";
import Link from "next/link";
import { useFormatDisplayDateTime } from "@/shared/lib/formatDisplayDateTime";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { DiscoveryStatusBadge } from "./DiscoveryStatusBadge";
import { countsLine, focusLine } from "./discoveryLabels";
import { useOpenDetail } from "./useOpenDetail";

type DiscoveryHistoryProps = {
    discoveries: DiscoveryDTO[];
    boardsDictionary: BoardsDictionary;
    discoveryUrl: (discoveryId: string) => string;
};

const ITEM_CLASS =
    "flex flex-col gap-1.5 rounded-lg border bg-card px-4 py-3 text-card-foreground";

function summaryOf(
    discovery: DiscoveryDTO,
    copy: BoardsDictionary["discoveries"]
): string {
    return isDiscoveryLive(discovery.status)
        ? focusLine(discovery.focus, copy)
        : countsLine(discovery.counts, copy);
}

/** The board's discoveries, newest first; one that is still running has no results to open yet. */
export function DiscoveryHistory({
    discoveries,
    boardsDictionary,
    discoveryUrl,
}: DiscoveryHistoryProps) {
    const formatDateTime = useFormatDisplayDateTime();
    const { onDetailClick } = useOpenDetail();
    const copy = boardsDictionary.discoveries;

    return (
        <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-base">{copy.history.title}</h2>
            {discoveries.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-3 text-muted-foreground text-sm">
                    {copy.history.empty}
                </p>
            ) : (
                <ul className="flex flex-col gap-2">
                    {discoveries.map((discovery) => {
                        const live = isDiscoveryLive(discovery.status);
                        const when = live
                            ? copy.history.now
                            : formatDateTime(discovery.createdAt);
                        const body = (
                            <>
                                <span className="flex items-center justify-between gap-2">
                                    <span className="font-medium text-sm tabular-nums">
                                        {when}
                                    </span>
                                    <DiscoveryStatusBadge
                                        boardsDictionary={boardsDictionary}
                                        discovery={discovery}
                                    />
                                </span>
                                <span className="text-muted-foreground text-sm">
                                    {summaryOf(discovery, copy)}
                                </span>
                            </>
                        );
                        return (
                            <li key={discovery.id}>
                                {live ? (
                                    <div className={ITEM_CLASS}>{body}</div>
                                ) : (
                                    <Link
                                        aria-label={fillMessage(
                                            copy.history.openAria,
                                            { when }
                                        )}
                                        className={`${ITEM_CLASS} outline-none transition-colors hover:bg-muted/50 focus-visible:ring-2 focus-visible:ring-ring`}
                                        href={discoveryUrl(discovery.id)}
                                        onClick={onDetailClick(
                                            {
                                                kind: "discovery",
                                                discoveryId: discovery.id,
                                            },
                                            discoveryUrl(discovery.id)
                                        )}
                                    >
                                        {body}
                                    </Link>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
        </section>
    );
}
