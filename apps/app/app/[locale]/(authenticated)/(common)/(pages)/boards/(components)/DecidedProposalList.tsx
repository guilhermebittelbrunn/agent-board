import { Badge } from "@repo/design-system/components/ui/badge";
import { Label } from "@repo/design-system/components/ui/label";
import { Switch } from "@repo/design-system/components/ui/switch";
import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import Link from "next/link";
import { type MouseEvent, useId, useState } from "react";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { hideStartedProposals } from "./hideStartedProposals";
import { useOpenDetail } from "./useOpenDetail";

type DecidedProposalListProps = {
    proposals: DiscoveryProposalDTO[];
    boardsDictionary: BoardsDictionary;
    cardUrl: (slug: string) => string;
    startedSlugs?: ReadonlySet<string>;
};

type DecidedProposalRowProps = {
    proposal: DiscoveryProposalDTO;
    boardsDictionary: BoardsDictionary;
    cardUrl: (slug: string) => string;
    openCard: (slug: string) => (event: MouseEvent) => void;
};

function DecidedProposalRow({
    proposal,
    boardsDictionary,
    cardUrl,
    openCard,
}: DecidedProposalRowProps) {
    const copy = boardsDictionary.discoveries;
    const acceptedSlug =
        proposal.status === "accepted" ? proposal.cardSlug : null;

    return (
        <li className="flex items-start justify-between gap-3 px-4 py-3">
            <div className="flex min-w-0 flex-col gap-0.5">
                {acceptedSlug ? (
                    <Link
                        className="text-pretty rounded-xs font-medium text-sm underline-offset-4 outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
                        href={cardUrl(acceptedSlug)}
                        onClick={openCard(acceptedSlug)}
                    >
                        {proposal.title}
                    </Link>
                ) : (
                    <span className="text-pretty font-medium text-sm">
                        {proposal.title}
                    </span>
                )}
                {proposal.status === "discarded" && proposal.discardReason ? (
                    <span className="text-pretty text-muted-foreground text-sm">
                        {proposal.discardReason}
                    </span>
                ) : null}
            </div>
            {acceptedSlug ? (
                <Link
                    aria-label={fillMessage(copy.proposal.openCard, {
                        title: proposal.title,
                    })}
                    className="shrink-0 rounded-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    href={cardUrl(acceptedSlug)}
                    onClick={openCard(acceptedSlug)}
                >
                    <Badge dot variant="success">
                        {copy.proposal.status.accepted}
                    </Badge>
                </Link>
            ) : (
                <Badge
                    dot
                    variant={
                        proposal.status === "accepted" ? "success" : "neutral"
                    }
                >
                    {copy.proposal.status[proposal.status]}
                </Badge>
            )}
        </li>
    );
}

/** What was accepted or discarded: the discard keeps its reason under the title, the accept links to the draft. */
export function DecidedProposalList({
    proposals,
    boardsDictionary,
    cardUrl,
    startedSlugs,
}: DecidedProposalListProps) {
    const copy = boardsDictionary.discoveries;
    const { onDetailClick } = useOpenDetail();
    const switchId = useId();
    const [hideStarted, setHideStarted] = useState(false);
    const shown =
        hideStarted && startedSlugs
            ? hideStartedProposals(proposals, startedSlugs)
            : proposals;
    const openCard = (slug: string) =>
        onDetailClick({ kind: "card", slug }, cardUrl(slug));

    return (
        <section className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-semibold text-base">
                    {copy.detail.decided}
                </h2>
                {startedSlugs ? (
                    <div className="flex items-center gap-2">
                        <Switch
                            checked={hideStarted}
                            id={switchId}
                            onCheckedChange={setHideStarted}
                        />
                        <Label htmlFor={switchId}>
                            {copy.detail.hideStarted}
                        </Label>
                    </div>
                ) : null}
            </div>
            {shown.length === 0 ? (
                <p className="rounded-lg border border-dashed px-4 py-3 text-muted-foreground text-sm">
                    {copy.detail.hideStartedEmpty}
                </p>
            ) : (
                <ul className="divide-y overflow-hidden rounded-lg border bg-card">
                    {shown.map((proposal) => (
                        <DecidedProposalRow
                            boardsDictionary={boardsDictionary}
                            cardUrl={cardUrl}
                            key={proposal.id}
                            openCard={openCard}
                            proposal={proposal}
                        />
                    ))}
                </ul>
            )}
        </section>
    );
}
