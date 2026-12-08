import { artifactPreviewKindOf } from "@repo/kanban-contract";
import type { CardArtifactContentDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { readArtifactFile } from "@/(shared)/lib/card-artifact-content";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import {
    githubAppNotConfiguredResponse,
    githubErrorResponse,
} from "@/(shared)/lib/github/github-errors";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { parseArtifactContentQuery } from "@/(shared)/validation/card-artifact.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type ArtifactRouteParams = { id: string; slug: string; eventId: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/**
 * Reads at the commit the event recorded, in the board's repository: the caller picks
 * neither, only the event and, to follow a relative link, another path at that commit.
 */
export const GET = requireBoardApi<ArtifactRouteParams>(
    "view",
    async (req, ctx) => {
        const query = parseArtifactContentQuery(req);
        if (!query.ok) {
            return query.response;
        }

        const card = await cardRepository.findBySlug(
            ctx.board.id,
            ctx.params.slug
        );
        if (!card) {
            return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        }
        const event = await cardEventRepository.findInCard(
            card.id,
            ctx.params.eventId
        );
        if (!(event?.type === "artifact" && event.artifact.kind === "file")) {
            return errorResponse("ARTIFACT_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        }

        const path = query.value.path ?? event.artifact.path;
        const kind = artifactPreviewKindOf(path);
        if (kind === null) {
            return errorResponse(
                "ARTIFACT_TYPE_NOT_PREVIEWABLE",
                HTTP_STATUS.UNPROCESSABLE_ENTITY
            );
        }

        const client = getGithubClient();
        if (!client) {
            return githubAppNotConfiguredResponse();
        }

        try {
            const file = await readArtifactFile(
                client,
                ctx.board.repository,
                event.artifact.commitSha,
                path
            );
            if (!file) {
                return errorResponse(
                    "ARTIFACT_NOT_FOUND",
                    HTTP_STATUS.NOT_FOUND
                );
            }
            if (file.content === null) {
                return errorResponse(
                    "ARTIFACT_TOO_LARGE",
                    HTTP_STATUS.UNPROCESSABLE_ENTITY
                );
            }
            const data: CardArtifactContentDTO = {
                eventId: event.id,
                path,
                commitSha: event.artifact.commitSha,
                attachedAt: event.createdAt,
                kind,
                size: file.size,
                content: file.content,
            };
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
