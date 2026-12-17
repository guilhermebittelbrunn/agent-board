"use client";

import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import type { BoardsDictionary } from "./boardConfigIssueMessage";
import { DecidedProposalList } from "./DecidedProposalList";
import { ProposalCard } from "./ProposalCard";

type DiscoveryProposalsProps = {
    proposals: DiscoveryProposalDTO[];
    boardsDictionary: BoardsDictionary;
    canAccept: boolean;
    canDiscard: boolean;
    acceptingId: string | null;
    cardUrl: (slug: string) => string;
    startedSlugs?: ReadonlySet<string>;
    onAccept: (proposal: DiscoveryProposalDTO, refine: boolean) => void;
    onDiscard: (proposal: DiscoveryProposalDTO) => void;
};

/** The proposals still to decide, as cards, and below them what was already decided. */
export function DiscoveryProposals({
    proposals,
    boardsDictionary,
    canAccept,
    canDiscard,
    acceptingId,
    cardUrl,
    startedSlugs,
    onAccept,
    onDiscard,
}: DiscoveryProposalsProps) {
    const pending = proposals.filter(
        (proposal) => proposal.status === "pending"
    );
    const decided = proposals.filter(
        (proposal) => proposal.status !== "pending"
    );

    return (
        <>
            {pending.map((proposal) => (
                <ProposalCard
                    acceptingId={acceptingId}
                    boardsDictionary={boardsDictionary}
                    canAccept={canAccept}
                    canDiscard={canDiscard}
                    key={proposal.id}
                    onAccept={onAccept}
                    onDiscard={onDiscard}
                    proposal={proposal}
                />
            ))}
            {decided.length > 0 ? (
                <DecidedProposalList
                    boardsDictionary={boardsDictionary}
                    cardUrl={cardUrl}
                    proposals={decided}
                    startedSlugs={startedSlugs}
                />
            ) : null}
        </>
    );
}
