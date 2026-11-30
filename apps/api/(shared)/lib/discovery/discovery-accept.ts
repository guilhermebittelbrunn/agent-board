import {
    type AcceptProposalInput,
    type RunPerson,
    SPEC_STAGE_KEY,
} from "@repo/kanban-contract";
import type { BoardDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import type { GithubClient } from "@/(shared)/lib/github/github-client";
import { triggerStage } from "@/(shared)/lib/orchestrator/orchestrator";
import { createSpecDraft } from "@/(shared)/lib/spec-draft";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import type { DiscoveryProposalRecord } from "@/(shared)/mappers/discovery.mapper";
import type { RunRecord } from "@/(shared)/mappers/run.mapper";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";

type Board = Pick<BoardDTO, "id" | "config" | "repository" | "stageSettings">;

export type AcceptProposalResult =
    | { ok: false; code: string; status: number }
    | {
          ok: true;
          proposal: DiscoveryProposalRecord;
          card: CardRecord;
          run: RunRecord | null;
      };

const alreadyDecided = {
    ok: false,
    code: "DISCOVERY_PROPOSAL_ALREADY_DECIDED",
    status: HTTP_STATUS.CONFLICT,
} as const;

/**
 * Marks the proposal accepted, then creates the draft from it. The mark comes first so a
 * double click creates one draft; a draft that could not be created gives the proposal back.
 * The caller has already checked the executor and the GitHub App, which refuse without
 * changing anything.
 */
export async function acceptProposal(input: {
    board: Board;
    discoveryId: string;
    proposalId: string;
    options: AcceptProposalInput;
    by: RunPerson;
    github: GithubClient;
    now?: Date;
}): Promise<AcceptProposalResult> {
    const { board, by } = input;
    const now = input.now ?? new Date();
    const decided = await discoveryRepository.updateProposal({
        boardId: board.id,
        discoveryId: input.discoveryId,
        proposalId: input.proposalId,
        now,
        plan: (pending) =>
            pending.status === "pending"
                ? {
                      ok: true,
                      patch: {
                          status: "accepted",
                          decidedBy: by,
                          decidedAt: now.toISOString(),
                      },
                  }
                : alreadyDecided,
    });
    if (!decided.ok) {
        return decided;
    }

    const giveBack = () =>
        discoveryRepository.updateProposal({
            boardId: board.id,
            discoveryId: input.discoveryId,
            proposalId: input.proposalId,
            plan: () => ({
                ok: true,
                patch: { status: "pending", decidedBy: null, decidedAt: null },
            }),
        });

    let created: Awaited<ReturnType<typeof createSpecDraft>>;
    try {
        created = await createSpecDraft({
            board,
            text: decided.proposal.specMarkdown,
            attachments: [],
            by,
            github: input.github,
            slugBase: decided.proposal.slug,
            title: decided.proposal.title,
            proposal: {
                discoveryId: input.discoveryId,
                proposalId: input.proposalId,
                refine: input.options.refine,
            },
            now,
        });
    } catch (error) {
        await giveBack();
        throw error;
    }
    if (!created.ok) {
        await giveBack();
        return created;
    }

    const linked = await discoveryRepository.updateProposal({
        boardId: board.id,
        discoveryId: input.discoveryId,
        proposalId: input.proposalId,
        plan: () => ({ ok: true, patch: { cardSlug: created.card.slug } }),
    });
    const accepted = linked.ok
        ? linked.proposal
        : { ...decided.proposal, cardSlug: created.card.slug };

    const triggered = await triggerStage({
        board,
        slug: created.card.slug,
        stageKey: SPEC_STAGE_KEY,
        by,
        trigger: "drag",
    });
    // The card exists even when the writing could not be queued; its page offers to run it again.
    return triggered.ok
        ? {
              ok: true,
              proposal: accepted,
              card: triggered.card,
              run: triggered.run,
          }
        : { ok: true, proposal: accepted, card: created.card, run: null };
}
