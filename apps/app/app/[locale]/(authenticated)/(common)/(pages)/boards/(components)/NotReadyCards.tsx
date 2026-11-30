"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { buttonVariants } from "@repo/design-system/components/ui/button";
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from "@repo/design-system/components/ui/collapsible";
import type { BoardConfig } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";
import { ChevronDownIcon } from "lucide-react";
import Link from "next/link";
import { BacklogApproveButton } from "./BacklogApproveButton";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { blockerMessage } from "./cardBlockerMessage";
import { groupNotReadyCards, type NotReadyGroup } from "./notReadyGroups";
import { SpecStatusBadge, specStatusLabel } from "./SpecStatusBadge";

type NotReadyCardsProps = {
    cards: CardDTO[];
    backlog: Pick<BoardConfig["backlog"], "approvableStatus" | "doneStatus">;
    boardsDictionary: BoardsDictionary;
    canApprove: boolean;
    approvingSlug: string | null;
    cardHref: (slug: string) => string;
    onApprove: (card: CardDTO) => void;
};

type RowProps = Omit<NotReadyCardsProps, "cards">;

function NotReadyRow({
    card,
    backlog,
    boardsDictionary,
    canApprove,
    approvingSlug,
    cardHref,
    onApprove,
}: RowProps & { card: CardDTO }) {
    const [blocker] = card.blockers;
    const reasonId = `not-ready-reason-${card.slug}`;

    return (
        <li className="flex min-h-11 flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-2">
            <Link
                className="min-w-0 break-words rounded-xs text-[13px] leading-5 outline-none hover:underline hover:underline-offset-2 focus-visible:ring-2 focus-visible:ring-ring"
                href={cardHref(card.slug)}
            >
                {card.title}
            </Link>
            <span className="flex flex-wrap items-center gap-2">
                {blocker ? (
                    <span
                        className="text-pretty text-muted-foreground text-xs"
                        id={reasonId}
                    >
                        {blockerMessage(blocker, boardsDictionary)}
                    </span>
                ) : null}
                {card.orphan ? (
                    <Badge variant="outline">
                        {boardsDictionary.board.card.orphan}
                    </Badge>
                ) : null}
                {!card.orphan && card.spec.status ? (
                    <SpecStatusBadge
                        boardsDictionary={boardsDictionary}
                        status={card.spec.status}
                    />
                ) : null}
                <BacklogApproveButton
                    backlog={backlog}
                    boardsDictionary={boardsDictionary}
                    canApprove={canApprove}
                    card={card}
                    isApproving={approvingSlug === card.slug}
                    onApprove={onApprove}
                    reasonId={reasonId}
                />
            </span>
        </li>
    );
}

function GroupList({ group, ...row }: RowProps & { group: NotReadyGroup }) {
    return (
        <ul className="flex flex-col divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
            {group.cards.map((card) => (
                <NotReadyRow card={card} key={card.id} {...row} />
            ))}
        </ul>
    );
}

function GroupTitle({
    boardsDictionary,
    group,
}: {
    boardsDictionary: BoardsDictionary;
    group: NotReadyGroup;
}) {
    const notReadyCopy = boardsDictionary.board.notReady;
    return (
        <>
            {notReadyCopy.groups[group.key]}
            <span className="font-normal text-muted-foreground text-xs tabular-nums">
                {fillMessage(notReadyCopy.count, { count: group.cards.length })}
            </span>
        </>
    );
}

export function NotReadyCards({
    cards,
    backlog,
    boardsDictionary,
    ...row
}: NotReadyCardsProps) {
    const notReadyCopy = boardsDictionary.board.notReady;
    const groups = groupNotReadyCards(cards, backlog);
    const rowProps = { backlog, boardsDictionary, ...row };

    return (
        <Collapsible className="flex flex-col gap-3">
            <CollapsibleTrigger
                className={buttonVariants({
                    variant: "ghost",
                    className:
                        "group -ml-2 w-fit gap-1.5 px-2 font-semibold [&[data-state=open]>svg]:rotate-180",
                })}
            >
                {notReadyCopy.title}
                <span className="font-normal text-muted-foreground text-xs tabular-nums">
                    {fillMessage(notReadyCopy.count, { count: cards.length })}
                </span>
                <ChevronDownIcon
                    aria-hidden
                    className="size-4 text-muted-foreground transition-transform duration-150 ease-(--ease-out)"
                />
            </CollapsibleTrigger>
            <CollapsibleContent className="flex flex-col gap-4">
                <p className="max-w-prose text-pretty text-muted-foreground text-sm">
                    {fillMessage(notReadyCopy.hint, {
                        approvableStatus: specStatusLabel(
                            backlog.approvableStatus,
                            boardsDictionary
                        ),
                    })}
                </p>
                {groups.map((group) =>
                    group.key === "delivered" ? (
                        <Collapsible
                            className="flex flex-col gap-2"
                            key={group.key}
                        >
                            <CollapsibleTrigger
                                className={buttonVariants({
                                    variant: "ghost",
                                    className:
                                        "group -ml-2 w-fit gap-1.5 px-2 font-medium text-[13px] [&[data-state=open]>svg]:rotate-180",
                                })}
                            >
                                <GroupTitle
                                    boardsDictionary={boardsDictionary}
                                    group={group}
                                />
                                <ChevronDownIcon
                                    aria-hidden
                                    className="size-4 text-muted-foreground transition-transform duration-150 ease-(--ease-out)"
                                />
                            </CollapsibleTrigger>
                            <CollapsibleContent>
                                <GroupList group={group} {...rowProps} />
                            </CollapsibleContent>
                        </Collapsible>
                    ) : (
                        <section
                            className="flex flex-col gap-2"
                            key={group.key}
                        >
                            <h3 className="flex items-center gap-1.5 font-medium text-[13px]">
                                <GroupTitle
                                    boardsDictionary={boardsDictionary}
                                    group={group}
                                />
                            </h3>
                            <GroupList group={group} {...rowProps} />
                        </section>
                    )
                )}
            </CollapsibleContent>
        </Collapsible>
    );
}
