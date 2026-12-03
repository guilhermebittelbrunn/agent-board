"use client";

import { Badge } from "@repo/design-system/components/ui/badge";
import { Button } from "@repo/design-system/components/ui/button";
import type { DiscoveryProposalDTO } from "@repo/sdk/src/types";
import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import { valueEffortLine } from "./discoveryLabels";
import { ProposalEvidence } from "./ProposalEvidence";

type ProposalCardProps = {
    proposal: DiscoveryProposalDTO;
    boardsDictionary: BoardsDictionary;
    /** Whoever may accept, which needs the same role as starting a stage. */
    canAccept: boolean;
    canDiscard: boolean;
    /** The id of the proposal being accepted now, so only its buttons wait. */
    acceptingId: string | null;
    onAccept: (proposal: DiscoveryProposalDTO, refine: boolean) => void;
    onDiscard: (proposal: DiscoveryProposalDTO) => void;
};

/** A proposal waiting for a decision, with its evidence and the three ways to decide. */
export function ProposalCard({
    proposal,
    boardsDictionary,
    canAccept,
    canDiscard,
    acceptingId,
    onAccept,
    onDiscard,
}: ProposalCardProps) {
    const copy = boardsDictionary.discoveries.proposal;
    const isAccepting = acceptingId === proposal.id;
    const isBusy = acceptingId !== null;
    const evidenceCount = proposal.evidence.length;

    return (
        <article className="flex flex-col gap-4 rounded-lg border bg-card p-4 text-card-foreground sm:p-6">
            <div className="flex items-start justify-between gap-3">
                <h3 className="text-pretty font-semibold text-base">
                    {proposal.title}
                </h3>
                <Badge dot variant="warning">
                    {copy.status.pending}
                </Badge>
            </div>
            <p className="text-pretty text-sm">{proposal.summary}</p>
            <div
                className={
                    evidenceCount > 1
                        ? "grid gap-2 md:grid-cols-2"
                        : "grid gap-2"
                }
            >
                {proposal.evidence.map((evidence, index) => (
                    <ProposalEvidence
                        boardsDictionary={boardsDictionary}
                        evidence={evidence}
                        key={`${evidence.kind}-${index}`}
                    />
                ))}
            </div>
            <p className="flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground text-xs">
                <span>
                    {valueEffortLine(proposal.value, proposal.effort, copy)}
                </span>
                {proposal.dependsOn.length > 0 ? (
                    <span>
                        {fillMessage(copy.dependsOn, {
                            list: proposal.dependsOn.join(", "),
                        })}
                    </span>
                ) : null}
            </p>
            {canAccept || canDiscard ? (
                <div className="flex flex-wrap items-center gap-2 border-t pt-4">
                    {canAccept ? (
                        <>
                            <Button
                                disabled={isBusy}
                                loading={isAccepting}
                                onClick={() => onAccept(proposal, false)}
                                type="button"
                            >
                                {copy.accept}
                            </Button>
                            <Button
                                disabled={isBusy}
                                onClick={() => onAccept(proposal, true)}
                                type="button"
                                variant="outline"
                            >
                                {copy.acceptRefine}
                            </Button>
                        </>
                    ) : null}
                    {canDiscard ? (
                        <Button
                            disabled={isBusy}
                            onClick={() => onDiscard(proposal)}
                            type="button"
                            variant="ghost"
                        >
                            {copy.discard}
                        </Button>
                    ) : null}
                </div>
            ) : null}
        </article>
    );
}
