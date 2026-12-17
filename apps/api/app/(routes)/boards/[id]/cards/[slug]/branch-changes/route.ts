import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { readCardBranchChanges } from "@/(shared)/lib/branch-changes/branch-changes-read";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import {
    githubAppNotConfiguredResponse,
    githubErrorResponse,
} from "@/(shared)/lib/github/github-errors";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

/**
 * What the card branch changed against the base. Reads GitHub only when the stored entry is not
 * for the current head, so opening the section twice on the same head reads it once.
 */
export const GET = requireBoardApi<CardRouteParams>(
    "view",
    async (_req, ctx) => {
        const card = await cardRepository.findBySlug(
            ctx.board.id,
            ctx.params.slug
        );
        if (!card) {
            return Response.json(
                { error: { code: "CARD_NOT_FOUND" } },
                { status: HTTP_STATUS.NOT_FOUND }
            );
        }
        const client = getGithubClient();
        if (!client) {
            return githubAppNotConfiguredResponse();
        }
        try {
            const data = await readCardBranchChanges({
                board: ctx.board,
                card,
                client,
            });
            return Response.json({ data });
        } catch (error) {
            const response = githubErrorResponse(error);
            if (!response) {
                throw error;
            }
            return response;
        }
    }
);
