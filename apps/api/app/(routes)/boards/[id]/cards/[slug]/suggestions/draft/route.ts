import { SPEC_STAGE_KEY } from "@repo/kanban-contract";
import type { DraftSuggestionResultDTO } from "@repo/sdk/src/types";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordCardAction } from "@/(shared)/lib/activity-log";
import { getGithubClient } from "@/(shared)/lib/github/github-client";
import {
    githubAppNotConfiguredResponse,
    githubErrorResponse,
} from "@/(shared)/lib/github/github-errors";
import { chooseExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { draftFromSuggestion } from "@/(shared)/lib/suggestion-draft";
import { toCardDTO } from "@/(shared)/mappers/card.mapper";
import { toCardEventView } from "@/(shared)/mappers/card-event.mapper";
import { toRunDTO } from "@/(shared)/mappers/run.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { parseSuggestionTarget } from "@/(shared)/validation/card-event.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/**
 * Turns one suggestion of a stage report into a draft and queues its writing; a second
 * click on the same suggestion is refused. Without an executor or the GitHub App nothing changes.
 */
export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseSuggestionTarget(body.value);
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

        let drafted: Awaited<ReturnType<typeof draftFromSuggestion>>;
        try {
            drafted = await draftFromSuggestion({
                board: ctx.board,
                source: card,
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
        if (!drafted.ok) {
            return errorResponse(drafted.code, drafted.status);
        }
        await recordCardAction(ctx, card, "suggestion_drafted", {
            suggestion: {
                title: drafted.suggestion.title,
                draftSlug: drafted.card.slug,
            },
        });
        const data: DraftSuggestionResultDTO = {
            event: toCardEventView(drafted.event, ctx.profile.id),
            card: toCardDTO(drafted.card),
            run: drafted.run === null ? null : toRunDTO(drafted.run),
        };
        return Response.json({ data }, { status: HTTP_STATUS.CREATED });
    }
);
