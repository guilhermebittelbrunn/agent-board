import {
    DISCOVERY_FOCUSES,
    DISCOVERY_SOURCES,
    DISCOVERY_STATUSES,
    type DiscoveryFocus,
    type DiscoverySource,
    type DiscoveryStatus,
    discoveryCounts,
    EVIDENCE_KINDS,
    type EvidenceKind,
    PROPOSAL_EFFORTS,
    PROPOSAL_STATUSES,
    PROPOSAL_VALUES,
    type ProposalEffort,
    type ProposalStatus,
    type ProposalValue,
    REQUESTED_EXECUTORS,
    type RequestedExecutor,
    RUN_END_REASONS,
    type RunEndReason,
    type RunPerson,
    truncateRunSummary,
} from "@repo/kanban-contract";
import type {
    DiscoveryDetailDTO,
    DiscoveryDTO,
    DiscoveryEvidenceDTO,
    DiscoveryProposalDTO,
} from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";
import { toRunPerson } from "./run.mapper";

export const DISCOVERY_TABLE = "discovery";

const DEFAULT_COUNT = 5;

export type DiscoveryFirestoreRow = Record<string, unknown> & { id: string };

export type DiscoveryProposalRecord = {
    id: string;
    slug: string;
    title: string;
    summary: string;
    specMarkdown: string;
    value: ProposalValue;
    effort: ProposalEffort;
    dependsOn: string[];
    evidence: DiscoveryEvidenceDTO[];
    status: ProposalStatus;
    discardReason: string | null;
    decidedBy: RunPerson | null;
    decidedAt: string | null;
    cardSlug: string | null;
    proposedAt: string;
};

/** The stored discovery as the API sees it; `DiscoveryDTO` is what leaves the API. */
export type DiscoveryRecord = {
    id: string;
    boardId: string;
    status: DiscoveryStatus;
    endReason: RunEndReason | null;
    sources: DiscoverySource[];
    focus: DiscoveryFocus;
    context: string;
    count: number;
    requestedExecutor: RequestedExecutor;
    requestedBy: RunPerson;
    runId: string;
    activeRunId: string | null;
    summary: string | null;
    proposals: DiscoveryProposalRecord[];
    createdAt: string;
    startedAt: string | null;
    finishedAt: string | null;
    updatedAt: string;
    deletedAt: string | null;
};

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

const toDate = (iso: string | null): Date | null =>
    iso === null ? null : new Date(iso);

function oneOf<T extends string>(
    values: readonly T[],
    value: unknown,
    fallback: T
): T {
    return values.includes(value as T) ? (value as T) : fallback;
}

const stringList = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.filter((item): item is string => typeof item === "string")
        : [];

function toEvidence(value: unknown): DiscoveryEvidenceDTO | null {
    const evidence = asRecord(value);
    const text = textOrNull(evidence.text);
    if (text === null) {
        return null;
    }
    return {
        kind: oneOf<EvidenceKind>(EVIDENCE_KINDS, evidence.kind, "code"),
        text,
        ref: textOrNull(evidence.ref),
        sources: stringList(evidence.sources),
    };
}

function toProposal(value: unknown): DiscoveryProposalRecord | null {
    const proposal = asRecord(value);
    const id = textOrNull(proposal.id);
    if (id === null) {
        return null;
    }
    return {
        id,
        slug: String(proposal.slug ?? ""),
        title: String(proposal.title ?? ""),
        summary: String(proposal.summary ?? ""),
        specMarkdown: String(proposal.specMarkdown ?? ""),
        value: oneOf<ProposalValue>(PROPOSAL_VALUES, proposal.value, "medium"),
        effort: oneOf<ProposalEffort>(
            PROPOSAL_EFFORTS,
            proposal.effort,
            "medium"
        ),
        dependsOn: stringList(proposal.dependsOn),
        evidence: Array.isArray(proposal.evidence)
            ? proposal.evidence
                  .map(toEvidence)
                  .filter((item): item is DiscoveryEvidenceDTO => item !== null)
            : [],
        status: oneOf<ProposalStatus>(
            PROPOSAL_STATUSES,
            proposal.status,
            "pending"
        ),
        discardReason: textOrNull(proposal.discardReason),
        decidedBy: toRunPerson(proposal.decidedBy),
        decidedAt: instantOrNull(proposal.decidedAt),
        cardSlug: textOrNull(proposal.cardSlug),
        proposedAt: normalizeFirestoreInstant(proposal.proposedAt),
    };
}

/** The stored shape of the proposals: every instant as a `Date`, kept as a `Timestamp`. */
export const proposalsDocument = (proposals: DiscoveryProposalRecord[]) =>
    proposals.map((proposal) => ({
        ...proposal,
        decidedAt: toDate(proposal.decidedAt),
        proposedAt: new Date(proposal.proposedAt),
    }));

/** What a new discovery stores when it is queued. */
export type NewDiscovery = Pick<
    DiscoveryRecord,
    | "boardId"
    | "sources"
    | "focus"
    | "context"
    | "count"
    | "requestedExecutor"
    | "requestedBy"
>;

export function newDiscoveryDocument(
    discovery: NewDiscovery,
    ids: { runId: string },
    now: Date
) {
    return {
        ...discovery,
        status: "queued" satisfies DiscoveryStatus,
        endReason: null,
        runId: ids.runId,
        activeRunId: ids.runId,
        summary: null,
        proposals: [],
        createdAt: now,
        startedAt: null,
        finishedAt: null,
        updatedAt: now,
        deletedAt: null,
    };
}

class DiscoveryMapper extends Mapper<DiscoveryFirestoreRow, DiscoveryRecord> {
    toDTO(row: DiscoveryFirestoreRow): DiscoveryRecord {
        const { id, ...record } = row;
        return {
            id,
            boardId: String(record.boardId ?? ""),
            status: oneOf(DISCOVERY_STATUSES, record.status, "failed"),
            endReason: RUN_END_REASONS.includes(
                record.endReason as RunEndReason
            )
                ? (record.endReason as RunEndReason)
                : null,
            sources: stringList(record.sources).filter(
                (source): source is DiscoverySource =>
                    DISCOVERY_SOURCES.includes(source as DiscoverySource)
            ),
            focus: oneOf(DISCOVERY_FOCUSES, record.focus, "balanced"),
            context: String(record.context ?? ""),
            count:
                typeof record.count === "number" ? record.count : DEFAULT_COUNT,
            requestedExecutor: oneOf(
                REQUESTED_EXECUTORS,
                record.requestedExecutor,
                "auto"
            ),
            requestedBy: toRunPerson(record.requestedBy) ?? {
                userId: "",
                login: "",
            },
            runId: String(record.runId ?? ""),
            activeRunId: textOrNull(record.activeRunId),
            summary: textOrNull(record.summary),
            proposals: Array.isArray(record.proposals)
                ? record.proposals
                      .map(toProposal)
                      .filter(
                          (item): item is DiscoveryProposalRecord =>
                              item !== null
                      )
                : [],
            createdAt: normalizeFirestoreInstant(record.createdAt),
            startedAt: instantOrNull(record.startedAt),
            finishedAt: instantOrNull(record.finishedAt),
            updatedAt: normalizeFirestoreInstant(record.updatedAt),
            deletedAt: instantOrNull(record.deletedAt),
        };
    }

    /** Discoveries are written whole by the repository's transactions, never patched through here. */
    toPersistence(
        input: AllOptional<DiscoveryRecord> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const { id: _id, ...rest } = input as Record<string, unknown>;
        return rest as AllOptional<Record<string, unknown>>;
    }
}

export const discoveryMapper = new DiscoveryMapper();

export function toProposalDTO(
    proposal: DiscoveryProposalRecord
): DiscoveryProposalDTO {
    return {
        id: proposal.id,
        slug: proposal.slug,
        title: proposal.title,
        summary: proposal.summary,
        value: proposal.value,
        effort: proposal.effort,
        dependsOn: proposal.dependsOn,
        evidence: proposal.evidence,
        status: proposal.status,
        discardReason: proposal.discardReason,
        decidedByLogin: proposal.decidedBy?.login ?? null,
        decidedAt: proposal.decidedAt,
        cardSlug: proposal.cardSlug,
        proposedAt: proposal.proposedAt,
    };
}

export function toDiscoveryDTO(discovery: DiscoveryRecord): DiscoveryDTO {
    return {
        id: discovery.id,
        boardId: discovery.boardId,
        status: discovery.status,
        endReason: discovery.endReason,
        sources: discovery.sources,
        focus: discovery.focus,
        context: discovery.context,
        count: discovery.count,
        requestedExecutor: discovery.requestedExecutor,
        counts: discoveryCounts(discovery.proposals),
        requestedByLogin: discovery.requestedBy.login,
        createdAt: discovery.createdAt,
        startedAt: discovery.startedAt,
        finishedAt: discovery.finishedAt,
        failureSummary:
            discovery.status === "failed" && discovery.summary !== null
                ? truncateRunSummary(discovery.summary)
                : null,
    };
}

export function toDiscoveryDetailDTO(
    discovery: DiscoveryRecord
): DiscoveryDetailDTO {
    return {
        ...toDiscoveryDTO(discovery),
        proposals: discovery.proposals.map(toProposalDTO),
    };
}
