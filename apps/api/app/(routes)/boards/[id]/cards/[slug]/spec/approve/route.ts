import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { recordCardAction } from "@/(shared)/lib/activity-log";
import { planBacklogApproval } from "@/(shared)/lib/backlog-approval";
import { presentCard } from "@/(shared)/lib/card-artifact-image";
import { nextTasksOrder } from "@/(shared)/lib/card-order";
import {
    type GithubFile,
    getGithubClient,
} from "@/(shared)/lib/github/github-client";
import {
    githubAppNotConfiguredResponse,
    githubErrorResponse,
} from "@/(shared)/lib/github/github-errors";
import { processReleaseQueue } from "@/(shared)/lib/orchestrator/release";
import {
    checkDraftApprovable,
    planSpecApproval,
} from "@/(shared)/lib/spec-draft";
import { specDraftRef } from "@/(shared)/lib/spec-draft-check";
import type { CardRecord } from "@/(shared)/mappers/card.mapper";
import { cardRepository } from "@/(shared)/repositories/card.repository";
import { type BoardAuthContext, requireBoardApi } from "@/app/(guards)/board";

type CardRouteParams = { id: string; slug: string };

const errorResponse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

const APPROVAL_REFUSAL_STATUS = {
    CARD_NOT_FOUND: HTTP_STATUS.NOT_FOUND,
    CARD_NOT_DRAFT: HTTP_STATUS.CONFLICT,
    CARD_RUN_ACTIVE: HTTP_STATUS.CONFLICT,
    CARD_SPEC_NOT_READY: HTTP_STATUS.CONFLICT,
} as const;

async function approveBacklogCard(card: CardRecord, ctx: BoardAuthContext) {
    const by = { userId: ctx.profile.id, login: ctx.member.login };
    const tasks = (await cardRepository.listByBoard(ctx.board.id)).filter(
        (candidate) => candidate.lane === "tasks"
    );
    const order = nextTasksOrder(tasks);
    const now = new Date();
    const decide = (current: CardRecord) =>
        planBacklogApproval({
            card: current,
            config: ctx.board.config,
            by,
            order,
            now,
        });

    const first = decide(card);
    if (!first.ok) {
        return errorResponse(first.code, first.status);
    }
    const approved = await cardRepository.approveBacklogSpec(card.id, decide);
    if (!approved.ok) {
        return errorResponse(approved.code, approved.status);
    }
    const marked = approved.card.startOnRelease != null;
    await recordCardAction(ctx, approved.card, "approve_spec");
    if (!marked) {
        return Response.json({ data: await presentCard(approved.card) });
    }
    await processReleaseQueue(ctx.board.id);
    const latest = await cardRepository.findById(card.id);
    return Response.json({ data: await presentCard(latest ?? approved.card) });
}

/**
 * Approves the spec written on the card branch and sends the draft to the end of Tasks, or
 * approves a backlog spec already in Tasks.
 */
export const POST = requireBoardApi<CardRouteParams>(
    "prioritize",
    async (_req, ctx) => {
        const card = await cardRepository.findBySlug(
            ctx.board.id,
            ctx.params.slug
        );
        if (!card) {
            return errorResponse("CARD_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
        }
        if (card.lane !== "drafts") {
            return await approveBacklogCard(card, ctx);
        }
        const refusal = checkDraftApprovable(card);
        if (refusal) {
            return errorResponse(refusal.code, refusal.status);
        }
        const github = getGithubClient();
        if (!github) {
            return githubAppNotConfiguredResponse();
        }

        let file: GithubFile | null;
        try {
            file = await github.readFile(
                ctx.board.repository,
                card.spec.path,
                specDraftRef(card, ctx.board.config)
            );
        } catch (error) {
            const response = githubErrorResponse(error);
            if (!response) {
                throw error;
            }
            return response;
        }

        const plan = planSpecApproval({
            card,
            file,
            config: ctx.board.config,
            by: { userId: ctx.profile.id, login: ctx.member.login },
            order: nextTasksOrder(
                (await cardRepository.listByBoard(ctx.board.id)).filter(
                    (candidate) => candidate.lane === "tasks"
                )
            ),
            now: new Date(),
        });
        if (!plan.ok) {
            return errorResponse(plan.code, plan.status);
        }

        const approved = await cardRepository.approveDraft(card.id, plan.patch);
        if (!approved.ok) {
            return errorResponse(
                approved.code,
                APPROVAL_REFUSAL_STATUS[approved.code]
            );
        }
        await recordCardAction(ctx, approved.card, "approve_spec");
        return Response.json({ data: await presentCard(approved.card) });
    }
);
