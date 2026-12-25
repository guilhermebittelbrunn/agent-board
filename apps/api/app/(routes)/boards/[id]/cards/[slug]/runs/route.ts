import {
    cardActionFromTrigger,
    isArtifactImageType,
    runAttempts,
    stageRunnersOf,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordCardAction } from "@/(shared)/lib/activity-log";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { chooseExecutorFor } from "@/(shared)/lib/orchestrator/executor-choice";
import { executorRefusal } from "@/(shared)/lib/orchestrator/executor-refusal";
import { triggerStage } from "@/(shared)/lib/orchestrator/orchestrator";
import { parseRequestJson } from "@/(shared)/lib/parse-request-json";
import { resolveUploadedAttachments } from "@/(shared)/lib/uploaded-attachments";
import type { CardEventAttachment } from "@/(shared)/mappers/card-event.mapper";
import { toCardRunDTO, toRunDTO } from "@/(shared)/mappers/run.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { runRepository } from "@/(shared)/repositories/run.repository";
import { parseTriggerStage } from "@/(shared)/validation/run.schema";
import { requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const CARD_RUN_LIST_MAX = 50;

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

/** Starts a stage on the card: a drag into the column, "run again" and "approve and go on". */
export const POST = requireBoardApi<CardRouteParams>(
    "trigger",
    async (req, ctx) => {
        const body = await parseRequestJson(req);
        if (!body.ok) {
            return body.response;
        }
        const parsed = parseTriggerStage(body.value);
        if (!parsed.ok) {
            return parsed.response;
        }
        const requestedExecutor = parsed.value.requestedExecutor ?? "auto";
        const choice = await chooseExecutorFor(
            ctx.profile.id,
            new Date(),
            stageRunnersOf(ctx.board.config, parsed.value.stageKey),
            {
                boardId: ctx.board.id,
                stageKey: parsed.value.stageKey,
                requested: requestedExecutor,
            }
        );
        if (!choice.ok) {
            const refusal = executorRefusal(choice.refusal);
            return errorResponse(refusal.code, refusal.status);
        }

        const pictures = await resolveUploadedAttachments(
            parsed.value.feedbackAttachments ?? [],
            ctx.profile.id,
            {
                accepts: isArtifactImageType,
                invalidCode: "CARD_COMMENT_ATTACHMENT_INVALID",
            }
        );
        if (!pictures.ok) {
            return errorResponse(pictures.code, pictures.status);
        }

        const result = await triggerStage({
            board: ctx.board,
            slug: ctx.params.slug,
            stageKey: parsed.value.stageKey,
            by: { userId: ctx.profile.id, login: ctx.member.login },
            feedback: parsed.value.feedback || null,
            feedbackAttachments: pictures.value as CardEventAttachment[],
            requestedExecutor,
            modelChoice: {
                model: parsed.value.model,
                effort: parsed.value.effort,
            },
        });
        if (!result.ok) {
            return errorResponse(result.code, result.status);
        }
        const action = cardActionFromTrigger(result.run.trigger);
        if (action) {
            await recordCardAction(ctx, result.card, action, {
                requestedExecutor: result.run.requestedExecutor,
                modelOverride: result.run.modelOverride,
            });
        }
        return Response.json(
            {
                data: {
                    card: await presentCard(result.card),
                    run: toRunDTO(result.run),
                },
            },
            { status: HTTP_STATUS.CREATED }
        );
    }
);

/** Newest first. The attempt number counts over every run of the card, before the cut. */
export const GET = requireBoardApi<CardRouteParams>(
    "view",
    async (_req, ctx) => {
        const card = await cardRepository.findBySlug(
            ctx.board.id,
            ctx.params.slug
        );
        if (!card) {
            return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        }
        const runs = (await runRepository.listByCard(card.id)).filter(
            (run) => run.boardId === ctx.board.id
        );
        const attempts = runAttempts(runs);
        const newestFirst = [...runs].sort((left, right) =>
            right.queuedAt.localeCompare(left.queuedAt)
        );
        return Response.json({
            data: newestFirst
                .slice(0, CARD_RUN_LIST_MAX)
                .map((run) => toCardRunDTO(run, attempts.get(run.id) ?? 1)),
        });
    }
);
