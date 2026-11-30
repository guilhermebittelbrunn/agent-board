import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toProposalDTO } from "@/(shared)/mappers/discovery.mapper";
import { discoveryRepository } from "@/(shared)/repositories/discovery.repository";
import { parseDiscardProposal } from "@/(shared)/validation/discovery.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type ProposalRouteParams = {
    id: string;
    discoveryId: string;
    proposalId: string;
};

/** Drops a proposal with the reason; the board never gets it proposed again. */
export const POST = requireBoardApi<ProposalRouteParams>(
    "prioritize",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseDiscardProposal(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const now = new Date();
        const discarded = await discoveryRepository.updateProposal({
            boardId: ctx.board.id,
            discoveryId: ctx.params.discoveryId,
            proposalId: ctx.params.proposalId,
            now,
            plan: (proposal) =>
                proposal.status === "pending"
                    ? {
                          ok: true,
                          patch: {
                              status: "discarded",
                              discardReason: parsed.value.reason,
                              decidedBy: {
                                  userId: ctx.profile.id,
                                  login: ctx.member.login,
                              },
                              decidedAt: now.toISOString(),
                          },
                      }
                    : {
                          ok: false,
                          code: "DISCOVERY_PROPOSAL_ALREADY_DECIDED",
                          status: HTTP_STATUS.CONFLICT,
                      },
        });
        if (!discarded.ok) {
            return Response.json(
                { error: { code: discarded.code } },
                { status: discarded.status }
            );
        }
        return Response.json({ data: toProposalDTO(discarded.proposal) });
    }
);
