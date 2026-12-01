import {
    type AgentEventResult,
    ARTIFACT_IMAGES_PER_STAGE,
    findStageConfig,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { requireAgentApi } from "@/(shared)/lib/agent-contract/agent-guard";
import { artifactImagePath } from "@/(shared)/lib/card-artifact-image";
import {
    deleteObjectQuietly,
    isStorageConfigured,
    putObject,
} from "@/(shared)/lib/storage";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { parseArtifactImageUpload } from "@/(shared)/validation/agent-artifact.schema";

const refuse = (code: string, status: number) =>
    Response.json({ error: { code } }, { status });

const uploadsOf = (
    uploads: { runId: string; count: number } | null | undefined,
    runId: string
): number => (uploads?.runId === runId ? uploads.count : 0);

/**
 * A picture of what the stage built, uploaded by the agent of a card run as multipart
 * (`file`, `stage`, `label?`). It lands on the run's own card and becomes its cover.
 */
export const POST = requireAgentApi(async (req, ctx) => {
    if (ctx.kind !== "card") {
        return refuse("AGENT_TOOL_NOT_AVAILABLE", HTTP_STATUS.NOT_IMPLEMENTED);
    }
    const { run, card, board } = ctx;
    if (!run.active) {
        return refuse("AGENT_RUN_CLOSED", HTTP_STATUS.CONFLICT);
    }
    if (!isStorageConfigured()) {
        return refuse(
            "STORAGE_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }

    const parsed = await parseArtifactImageUpload(req);
    if (!parsed.ok) {
        return parsed.response;
    }
    const { body, contentType, stage: stageKey, label } = parsed.value;
    if (stageKey !== run.stageKey) {
        return refuse("AGENT_STAGE_MISMATCH", HTTP_STATUS.FORBIDDEN);
    }
    const stage = findStageConfig(board.config, stageKey);
    if (stage === undefined) {
        return refuse("CARD_STAGE_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    if (uploadsOf(card.artifactUploads, run.id) >= ARTIFACT_IMAGES_PER_STAGE) {
        return refuse("AGENT_ARTIFACT_LIMIT_REACHED", HTTP_STATUS.CONFLICT);
    }

    const eventId = cardEventRepository.newEventId();
    const path = artifactImagePath({
        boardId: board.id,
        cardId: card.id,
        eventId,
        contentType,
    });
    try {
        await putObject(path, body, contentType);
    } catch {
        return refuse("UPLOAD_FAILED", HTTP_STATUS.SERVICE_UNAVAILABLE);
    }

    const stored = await cardEventRepository.appendImageArtifact(card.id, {
        eventId,
        write: {
            boardId: board.id,
            cardId: card.id,
            stageKey: stage.key,
            lane: card.lane,
            type: "artifact",
            author: { kind: "agent", name: stage.agent ?? stage.command },
            runId: run.id,
            cycleId: run.cycleId,
        },
        image: { contentType, label },
        limit: ARTIFACT_IMAGES_PER_STAGE,
    });
    logEvent("agent", "artifact-image", {
        runId: run.id,
        code: stored.ok ? null : stored.code,
    });
    if (!stored.ok) {
        await deleteObjectQuietly(path);
        return refuse(stored.code, HTTP_STATUS.CONFLICT);
    }
    return Response.json(
        { data: { eventId } satisfies AgentEventResult },
        { status: HTTP_STATUS.CREATED }
    );
});
