import type {
    DiscoveryCounts,
    DiscoveryFocus,
    DiscoverySource,
    DiscoveryStatus,
    EvidenceKind,
    ProposalEffort,
    ProposalStatus,
    ProposalValue,
    RequestedExecutor,
    RunEndReason,
} from "@repo/kanban-contract";
import type { CardDTO } from "./card";
import type { RunDTO } from "./run";

export type DiscoveryEvidenceDTO = {
    kind: EvidenceKind;
    text: string;
    ref: string | null;
    sources: string[];
};

/** The proposal without its full spec: the list stays light and the card shows the spec after the accept. */
export type DiscoveryProposalDTO = {
    id: string;
    slug: string;
    title: string;
    summary: string;
    value: ProposalValue;
    effort: ProposalEffort;
    dependsOn: string[];
    evidence: DiscoveryEvidenceDTO[];
    status: ProposalStatus;
    discardReason: string | null;
    decidedByLogin: string | null;
    decidedAt: string | null;
    cardSlug: string | null;
    proposedAt: string;
};

export type DiscoveryDTO = {
    id: string;
    boardId: string;
    status: DiscoveryStatus;
    endReason: RunEndReason | null;
    sources: DiscoverySource[];
    focus: DiscoveryFocus;
    context: string;
    count: number;
    requestedExecutor: RequestedExecutor;
    counts: DiscoveryCounts;
    requestedByLogin: string;
    createdAt: string;
    startedAt: string | null;
    finishedAt: string | null;
    /** The end report of a failed discovery, cut short; `null` while it runs or when nothing was reported. */
    failureSummary: string | null;
};

export type DiscoveryDetailDTO = DiscoveryDTO & {
    proposals: DiscoveryProposalDTO[];
};

export type CreateDiscoveryRequest = {
    sources: DiscoverySource[];
    focus: DiscoveryFocus;
    context?: string;
    count: 3 | 5 | 8;
    requestedExecutor?: RequestedExecutor;
};

export type AcceptProposalRequest = { refine: boolean };
export type AcceptProposalResultDTO = {
    proposal: DiscoveryProposalDTO;
    card: CardDTO;
    /** `null` when the board could not queue the spec writing; the card offers "run again". */
    run: RunDTO | null;
};
export type DiscardProposalRequest = { reason: string };

export type BoardDiscoverySettingsDTO = { webSearch: boolean };
export type UpdateBoardDiscoverySettingsRequest = BoardDiscoverySettingsDTO;
