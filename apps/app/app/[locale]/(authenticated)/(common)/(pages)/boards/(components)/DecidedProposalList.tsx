import { Badge } from "@repo/design-system/components/ui/badge";
import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import Link from "next/link";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";

type DecidedProposalListProps = {
    proposals: DiscoveryProposalDTO[];
    boardsDictionary: BoardsDictionary;
    cardUrl: (slug: string) => string;
};

/** What was accepted or discarded: the discard keeps its reason under the title, the accept links to the draft. */
export function DecidedProposalList({
    proposals,
    boardsDictionary,
    cardUrl,
}: DecidedProposalListProps) {
    const copy = boardsDictionary.discoveries;

    return (
        <section className="flex flex-col gap-3">
            <h2 className="font-semibold text-base">{copy.detail.decided}</h2>
            <ul className="divide-y overflow-hidden rounded-lg border bg-card">
                {proposals.map((proposal) => (
                    <li
                        className="flex items-start justify-between gap-3 px-4 py-3"
                        key={proposal.id}
                    >
                        <div className="flex min-w-0 flex-col gap-0.5">
                            <span className="text-pretty font-medium text-sm">
                                {proposal.title}
                            </span>
                            {proposal.status === "discarded" &&
                            proposal.discardReason ? (
                                <span className="text-pretty text-muted-foreground text-sm">
                                    {proposal.discardReason}
                                </span>
                            ) : null}
                        </div>
                        {proposal.status === "accepted" && proposal.cardSlug ? (
                            <Link
                                aria-label={fillMessage(
                                    copy.proposal.openCard,
                                    { title: proposal.title }
                                )}
                                className="shrink-0 rounded-xs outline-none focus-visible:ring-2 focus-visible:ring-ring"
                                href={cardUrl(proposal.cardSlug)}
                            >
                                <Badge dot variant="success">
                                    {copy.proposal.status.accepted}
                                </Badge>
                            </Link>
                        ) : (
                            <Badge
                                dot
                                variant={
                                    proposal.status === "accepted"
                                        ? "success"
                                        : "neutral"
                                }
                            >
                                {copy.proposal.status[proposal.status]}
                            </Badge>
                        )}
                    </li>
                ))}
            </ul>
        </section>
    );
}
