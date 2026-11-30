import type { AcceptProposalResultDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { acceptProposal } from "@/(shared)/lib/discovery/discovery-accept";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import {
    githubAppNotConfiguredResponse,
    githubErrorResponse,
} from "@/(shared)/lib/github/github-errors";
import { chooseExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { toCardDTO } from "@/(shared)/mappers/card.mapper";
import { toProposalDTO } from "@/(shared)/mappers/discovery.mapper";
import { toRunDTO } from "@/(shared)/mappers/run.mapper";
import { parseAcceptProposal } from "@/(shared)/validation/discovery.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type ProposalRouteParams = {
    id: string;
    discoveryId: string;
    proposalId: string;
};

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/**
 * Accepts a proposal: it becomes a draft in Drafts and the spec writing is queued. Without
 * an executor or the GitHub App nothing changes, as in `POST /drafts`.
 */
export const POST = requireBoardApi<ProposalRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseAcceptProposal(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const choice = await chooseExecutorFor(
            ctx.profile.id,
            new Date(),
            ctx.board.config.specAuthoring
        );
        if (!choice.ok) {
            return choice.refusal === "stage_not_served"
                ? errorResponse(
                      "RUN_NO_CREDENTIAL_FOR_STAGE",
                      HTTP_STATUS.CONFLICT
                  )
                : errorResponse(
                      "RUN_EXECUTOR_UNAVAILABLE",
                      HTTP_STATUS.SERVICE_UNAVAILABLE
                  );
        }
        const github = getGithubClient();
        if (!github) {
            return githubAppNotConfiguredResponse();
        }

        let accepted: Awaited<ReturnType<typeof acceptProposal>>;
        try {
            accepted = await acceptProposal({
                board: ctx.board,
                discoveryId: ctx.params.discoveryId,
                proposalId: ctx.params.proposalId,
                options: parsed.value,
                by: { userId: ctx.profile.id, login: ctx.member.login },
                github,
            });
        } catch (error) {
            const response = githubErrorResponse(error);
            if (!response) {
                throw error;
            }
            return response;
        }
        if (!accepted.ok) {
            return errorResponse(accepted.code, accepted.status);
        }
        const data: AcceptProposalResultDTO = {
            proposal: toProposalDTO(accepted.proposal),
            card: toCardDTO(accepted.card),
            run: accepted.run === null ? null : toRunDTO(accepted.run),
        };
        return Response.json({ data }, { status: HTTP_STATUS.CREATED });
    }
);
