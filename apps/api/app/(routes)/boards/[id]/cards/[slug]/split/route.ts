import { SPEC_STAGE_KEY } from "@repo/kanban-contract";
import type { SplitDraftsResultDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordCardAction } from "@/(shared)/lib/activity-log";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import {
    githubAppNotConfiguredResponse,
    githubErrorResponse,
} from "@/(shared)/lib/github/github-errors";
import { chooseExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { createSplitDrafts } from "@/(shared)/lib/split-drafts";
import { toCardDTO } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { parseCreateSplitDrafts } from "@/(shared)/validation/card-split.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/** Creates one linked draft per chosen part of a split request and queues their writing. */
export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseCreateSplitDrafts(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const choice = await chooseExecutorFor(
            ctx.profile.id,
            new Date(),
            ctx.board.config.specAuthoring,
            { boardId: ctx.board.id, stageKey: SPEC_STAGE_KEY }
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
        const card = await cardRepository.findBySlug(
            ctx.board.id,
            ctx.params.slug
        );
        if (!card) {
            return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        }

        let split: Awaited<ReturnType<typeof createSplitDrafts>>;
        try {
            split = await createSplitDrafts({
                board: ctx.board,
                card,
                ...parsed.value,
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
        if (!split.ok) {
            return errorResponse(split.code, split.status);
        }
        await recordCardAction(ctx, split.card, "spec_split");
        const data: SplitDraftsResultDTO = {
            card: toCardDTO(split.card),
            drafts: split.drafts.map((draft) => toCardDTO(draft)),
            notQueued: split.notQueued,
        };
        return Response.json({ data }, { status: HTTP_STATUS.CREATED });
    }
);
