import type { CardDTO, DiscoveryProposalDTO } from "@repo/sdk/src/types";

/** Slugs of cards that already left Drafts; a card the board no longer has is not in the set. */
export function startedSlugsOf(
    cards: readonly Pick<CardDTO, "slug" | "lane">[] | undefined
): ReadonlySet<string> {
    return new Set(
        (cards ?? [])
            .filter((card) => card.lane !== "drafts")
            .map((card) => card.slug)
    );
}

export function hideStartedProposals(
    proposals: readonly DiscoveryProposalDTO[],
    startedSlugs: ReadonlySet<string>
): DiscoveryProposalDTO[] {
    return proposals.filter(
        (proposal) =>
            !(
                proposal.status === "accepted" &&
                proposal.cardSlug !== null &&
                startedSlugs.has(proposal.cardSlug)
            )
    );
}
