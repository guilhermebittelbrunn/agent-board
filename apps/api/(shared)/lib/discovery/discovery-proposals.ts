import {
    type AgentProposeResult,
    type ProposeSpecInput,
    proposalKeys,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type {
    DiscoveryProposalRecord,
    DiscoveryRecord,
} from "@/(shared)/mappers/discovery.mapper";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";

export type ProposeOutcome =
    | { ok: true; data: AgentProposeResult }
    | { ok: false; code: string; status: number };

const refuse = (code: string, status: number): ProposeOutcome => ({
    ok: false,
    code,
    status,
});

/** What the board must not see proposed again: everything this discovery got, and what other ones had decided. */
function blockedKeys(
    discovery: DiscoveryRecord,
    siblings: DiscoveryRecord[]
): Set<string> {
    const decided = siblings.flatMap((other) =>
        other.proposals.filter((proposal) => proposal.status !== "pending")
    );
    return new Set(
        [...discovery.proposals, ...decided].flatMap((proposal) =>
            proposalKeys(proposal)
        )
    );
}

export async function addDiscoveryProposal(
    discoveryId: string,
    input: ProposeSpecInput,
    now: Date
): Promise<ProposeOutcome> {
    const result = await discoveryRepository.addProposal({
        discoveryId,
        now,
        plan: (discovery, siblings) => {
            if (discovery.proposals.length >= discovery.count) {
                return {
                    ok: false,
                    code: "AGENT_PROPOSAL_LIMIT_REACHED",
                    status: HTTP_STATUS.CONFLICT,
                };
            }
            if (
                !discovery.sources.includes("web") &&
                input.evidence.some((evidence) => evidence.kind === "web")
            ) {
                return {
                    ok: false,
                    code: "AGENT_PROPOSAL_EVIDENCE_NOT_ALLOWED",
                    status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
                };
            }
            const blocked = blockedKeys(discovery, siblings);
            if (proposalKeys(input).some((key) => blocked.has(key))) {
                return {
                    ok: false,
                    code: "AGENT_PROPOSAL_REPEATED",
                    status: HTTP_STATUS.CONFLICT,
                };
            }
            const proposal: DiscoveryProposalRecord = {
                id: crypto.randomUUID(),
                slug: input.slug,
                title: input.title,
                summary: input.summary,
                specMarkdown: input.specMarkdown,
                value: input.value,
                effort: input.effort,
                dependsOn: input.dependsOn,
                evidence: input.evidence,
                status: "pending",
                discardReason: null,
                decidedBy: null,
                decidedAt: null,
                cardSlug: null,
                proposedAt: now.toISOString(),
            };
            return { ok: true, proposal };
        },
    });
    if (!result.ok) {
        return refuse(result.code, result.status);
    }
    return {
        ok: true,
        data: { proposalId: result.proposal.id, remaining: result.remaining },
    };
}
