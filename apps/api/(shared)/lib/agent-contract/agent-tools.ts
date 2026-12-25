import {
    AGENT_CONTRACT_TOOLS,
    type AgentAttachmentContent,
    type AgentCompleteResult,
    type AgentContractTool,
    type AgentEventResult,
    type CompleteStageInput,
    type GetAttachmentInput,
    isAgentContractTool,
    reportedCliError,
    SPEC_STAGE_KEY,
    type SplitPart,
    splitProblem,
    verificationVerdict,
} from "@repo/kanban-contract";
import { HTTP_STATUS } from "@repo/shared/utils/helpers/httpStatus";
import { logEvent } from "@repo/shared/utils/helpers/log";
import { agentDiscardRefusal } from "@/(shared)/lib/card-discard-rules";
import {
    type AgentEventInput,
    agentEventFromTool,
} from "@/(shared)/lib/card-events";
import {
    type GithubFile,
    getGithubClient,
} from "@/(shared)/lib/github/github-client";
import { completeRun } from "@/(shared)/lib/orchestrator/orchestrator";
import { holdRunnersOnUsageLimit } from "@/(shared)/lib/runner/usage-hold";
import { checkSpecDraft, specDraftRef } from "@/(shared)/lib/spec-draft-check";
import { liveSplitDependencies } from "@/(shared)/lib/split-dependencies";
import { isStorageConfigured, readObject } from "@/(shared)/lib/storage";
import { cardEventRepository } from "@/(shared)/repositories/card-event.repository";
import { buildAgentCardView } from "./agent-card-view";
import type { AgentCallContext, AgentContext } from "./agent-context";
import type { AgentRefusal } from "./agent-error";
import { checkToolScope } from "./agent-scope";
import { callAuditTool } from "./audit-tools";
import { callDiscoveryTool, isDiscoveryTool } from "./discovery-tools";
import { callSetupTool } from "./setup-tools";
import {
    asFailedVerification,
    verificationReportOf,
} from "./stage-verification";

export type AgentToolOutcome =
    | { ok: true; data: unknown }
    | ({ ok: false; status: number } & AgentRefusal);

const refuse = (code: string, status: number): AgentToolOutcome => ({
    ok: false,
    code,
    status,
});

const EVENT_REFUSAL_STATUS = {
    CARD_STAGE_NOT_FOUND: HTTP_STATUS.NOT_FOUND,
    CARD_ARTIFACT_PATH_INVALID: HTTP_STATUS.UNPROCESSABLE_ENTITY,
} as const;

async function recordEvent(
    event: AgentEventInput,
    ctx: AgentContext
): Promise<AgentToolOutcome> {
    const written = agentEventFromTool(event, {
        card: ctx.card,
        config: ctx.board.config,
    });
    if (!written.ok) {
        return refuse(written.code, EVENT_REFUSAL_STATUS[written.code]);
    }
    const stored = await cardEventRepository.appendAgentEvent(ctx.card, {
        ...written.write,
        ...(event.tool === "complete_stage"
            ? {
                  verification: verificationReportOf(
                      ctx.run,
                      event.input.outcome
                  ),
              }
            : {}),
        runId: ctx.run.id,
        cycleId: ctx.run.cycleId,
    });
    if (!stored.ok) {
        return refuse(stored.code, HTTP_STATUS.CONFLICT);
    }
    return {
        ok: true,
        data: { eventId: stored.event.id } satisfies AgentEventResult,
    };
}

/** The report the board keeps for a refused discard: a failure that opens with the board's note. */
const asRefusedDiscard = (
    event: Extract<AgentEventInput, { tool: "complete_stage" }>,
    note: string
): Extract<AgentEventInput, { tool: "complete_stage" }> => ({
    ...event,
    input: {
        ...event.input,
        outcome: "failed",
        summary: `${note}\n\n${event.input.summary}`,
    },
});

async function refuseDiscard(
    event: Extract<AgentEventInput, { tool: "complete_stage" }>,
    ctx: AgentContext,
    refusal: NonNullable<ReturnType<typeof agentDiscardRefusal>>
): Promise<AgentToolOutcome> {
    const refused = asRefusedDiscard(event, refusal.note);
    const report = await recordEvent(refused, ctx);
    if (!report.ok) {
        return report;
    }
    await completeRun({
        board: ctx.board,
        runId: ctx.run.id,
        outcome: "failed",
        endReason: "agent",
        noRetry: true,
        summary: refused.input.summary,
        trigger: ctx.run.trigger,
        now: ctx.now,
    });
    return refuse(refusal.code, refusal.status);
}

/**
 * A writing round that ends in success must leave a draft the board can approve, so a broken
 * header is refused while the agent can still fix it. GitHub being unavailable does not keep
 * the run open: approving reads the file again.
 */
async function refuseUnapprovableDraft(
    ctx: AgentContext
): Promise<AgentToolOutcome | null> {
    const github = getGithubClient();
    if (github === null) {
        return null;
    }
    const path = ctx.card.spec.path;
    const ref = specDraftRef(ctx.card, ctx.board.config);
    let file: GithubFile | null;
    try {
        file = await github.readFile(ctx.board.repository, path, ref);
    } catch (error) {
        logEvent("agent", "spec_draft_unchecked", {
            runId: ctx.run.id,
            reason: error instanceof Error ? error.name : "unknown",
        });
        return null;
    }
    const checked = checkSpecDraft(ctx.card.slug, file);
    if (checked.ok) {
        const required = await liveSplitDependencies(ctx.card);
        const slugs = required
            .map(({ slug }) => slug)
            .filter((slug) => !checked.spec.dependsOn.includes(slug));
        return slugs.length === 0
            ? null
            : {
                  ok: false,
                  code: "AGENT_SPEC_DRAFT_INVALID",
                  status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
                  detail: {
                      path,
                      ref,
                      reason: "depends_on_missing",
                      slugs,
                  },
              };
    }
    return {
        ok: false,
        code:
            checked.problem.reason === "missing"
                ? "AGENT_SPEC_DRAFT_MISSING"
                : "AGENT_SPEC_DRAFT_INVALID",
        status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
        detail: { path, ref, ...checked.problem },
    };
}

function splitPlacementProblem(
    input: CompleteStageInput,
    ctx: AgentContext
): "outcome" | "stage" | "cycle" | "unrefined_proposal" | null {
    if (input.outcome !== "success") {
        return "outcome";
    }
    if (ctx.run.stageKey !== SPEC_STAGE_KEY || ctx.card.lane !== "drafts") {
        return "stage";
    }
    if (ctx.run.cycleId !== null) {
        return "cycle";
    }
    return ctx.card.request?.proposal?.refine === false
        ? "unrefined_proposal"
        : null;
}

/** Why the parts cannot end this round; the run stays open so the agent can fix the call. */
async function refuseSplit(
    input: CompleteStageInput,
    parts: SplitPart[],
    ctx: AgentContext
): Promise<AgentToolOutcome | null> {
    const reason = splitPlacementProblem(input, ctx);
    if (reason !== null) {
        return {
            ok: false,
            code: "AGENT_SPLIT_NOT_ALLOWED",
            status: HTTP_STATUS.CONFLICT,
            detail: { reason },
        };
    }
    const problem = splitProblem(parts);
    if (problem !== null) {
        return {
            ok: false,
            code: "AGENT_SPLIT_INVALID",
            status: HTTP_STATUS.UNPROCESSABLE_ENTITY,
            detail: problem,
        };
    }
    const events = await cardEventRepository.listByCard(ctx.card.id);
    return events.some(
        (event) => event.type === "answer" && event.stageKey === SPEC_STAGE_KEY
    )
        ? null
        : refuse("AGENT_SPLIT_NOT_CONFIRMED", HTTP_STATUS.CONFLICT);
}

/** The event as the board takes it, or `null` while the runner still has to measure the stage. */
function acceptedCompletion(
    event: CompleteStageEvent,
    ctx: AgentContext
): CompleteStageEvent | null {
    if (event.input.outcome !== "success") {
        return event;
    }
    const verdict = verificationVerdict(ctx.run);
    if (verdict === "pending") {
        return null;
    }
    return verdict === "exhausted" ? asFailedVerification(event, ctx) : event;
}

async function completeStage(
    event: Extract<AgentEventInput, { tool: "complete_stage" }>,
    ctx: AgentContext
): Promise<AgentToolOutcome> {
    const { split } = event.input;
    const endsWriting =
        event.input.outcome === "success" &&
        ctx.run.stageKey === SPEC_STAGE_KEY &&
        ctx.card.lane === "drafts";
    if (split !== undefined || endsWriting) {
        const refusal =
            split === undefined
                ? await refuseUnapprovableDraft(ctx)
                : await refuseSplit(event.input, split, ctx);
        if (refusal !== null) {
            return refusal;
        }
    }
    const accepted = acceptedCompletion(event, ctx);
    if (accepted === null) {
        return refuse("AGENT_VERIFICATION_PENDING", HTTP_STATUS.CONFLICT);
    }
    if (event.input.outcome === "discarded") {
        const refusal = agentDiscardRefusal({
            board: ctx.board,
            run: ctx.run,
            card: ctx.card,
        });
        if (refusal !== null) {
            return await refuseDiscard(event, ctx, refusal);
        }
    }
    const report = await recordEvent(accepted, ctx);
    if (!report.ok) {
        return report;
    }
    const closing = await holdRunnersOnUsageLimit({
        userId: ctx.run.triggeredBy.userId,
        runnerExit: event.input.runnerExit,
        usageResetAt: event.input.usageResetAt,
        now: ctx.now,
    });
    const result = await completeRun({
        board: ctx.board,
        runId: ctx.run.id,
        outcome: accepted.input.outcome,
        endReason: closing.endReason,
        usageResetAt: closing.usageResetAt,
        cliError: reportedCliError(event.input),
        summary: accepted.input.summary,
        checksReport: event.input.checksReport,
        stageResult: accepted.input.result,
        split:
            endsWriting && accepted.input.outcome === "success"
                ? (split ?? null)
                : undefined,
        trigger: ctx.run.trigger,
        now: ctx.now,
    });
    return {
        ok: true,
        data: { ignored: result.ignored } satisfies AgentCompleteResult,
    };
}

/** Only an attachment of this run's own card is found, so another card's id answers 404. */
async function readAttachment(
    input: GetAttachmentInput,
    ctx: AgentContext
): Promise<AgentToolOutcome> {
    const attachment =
        ctx.card.request?.attachments.find(
            (candidate) => candidate.id === input.attachmentId
        ) ??
        (await cardEventRepository.findAttachment(
            ctx.card.id,
            input.attachmentId
        ));
    if (!attachment) {
        return refuse("AGENT_ATTACHMENT_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    if (!isStorageConfigured()) {
        return refuse(
            "STORAGE_NOT_CONFIGURED",
            HTTP_STATUS.SERVICE_UNAVAILABLE
        );
    }
    let contents: Buffer;
    try {
        contents = await readObject(attachment.path);
    } catch {
        return refuse("AGENT_ATTACHMENT_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    const { id, name, contentType } = attachment;
    return {
        ok: true,
        data: {
            id,
            name,
            contentType,
            size: contents.length,
            base64: contents.toString("base64"),
        } satisfies AgentAttachmentContent,
    };
}

async function runTool(
    tool: AgentContractTool,
    input: unknown,
    ctx: AgentContext
): Promise<AgentToolOutcome> {
    switch (tool) {
        case "get_card":
            return { ok: true, data: await buildAgentCardView(ctx) };
        case "get_attachment":
            return await readAttachment(input as GetAttachmentInput, ctx);
        case "ask":
            // Nobody answers before a cycle ends, so its agent decides and records why instead.
            if (ctx.run.cycleId !== null) {
                return refuse("AGENT_ASK_IN_CYCLE", HTTP_STATUS.CONFLICT);
            }
            return await recordEvent({ tool, input } as AgentEventInput, ctx);
        case "post_update":
        case "attach_artifact":
            return await recordEvent({ tool, input } as AgentEventInput, ctx);
        case "complete_stage":
            return await completeStage(
                {
                    tool,
                    input,
                } as Extract<AgentEventInput, { tool: "complete_stage" }>,
                ctx
            );
        default:
            return refuse(
                "AGENT_TOOL_NOT_AVAILABLE",
                HTTP_STATUS.NOT_IMPLEMENTED
            );
    }
}

/** Discovery and audit runs have no card to discard: `discarded` ends them as failed and is refused. */
async function callOutsideCardTool(
    tool: AgentContractTool,
    data: unknown,
    ctx: Extract<AgentCallContext, { kind: "discovery" | "audit" }>
): Promise<AgentToolOutcome> {
    const discards =
        tool === "complete_stage" &&
        (data as { outcome?: string }).outcome === "discarded";
    const input = discards ? { ...(data as object), outcome: "failed" } : data;
    const outcome =
        ctx.kind === "discovery"
            ? await callDiscoveryTool(tool, input, ctx)
            : await callAuditTool(tool, input, ctx);
    return discards
        ? refuse("AGENT_DISCARD_NOT_ALLOWED", HTTP_STATUS.FORBIDDEN)
        : outcome;
}

/**
 * The one path every agent call takes, over HTTP or MCP: the input is validated with the
 * contract schema, kept inside the token's run, and written as data. Ending the stage goes
 * through `completeRun`, which alone decides where the card goes.
 */
export async function callAgentTool(
    tool: string,
    rawInput: unknown,
    ctx: AgentCallContext
): Promise<AgentToolOutcome> {
    if (!isAgentContractTool(tool)) {
        return refuse("AGENT_TOOL_NOT_FOUND", HTTP_STATUS.NOT_FOUND);
    }
    const parsed = AGENT_CONTRACT_TOOLS[tool].safeParse(rawInput);
    if (!parsed.success) {
        return refuse("VALIDATION_FAILED", HTTP_STATUS.BAD_REQUEST);
    }
    if (ctx.kind === "setup") {
        return await callSetupTool(tool, parsed.data, ctx);
    }
    if (ctx.kind === "discovery" || ctx.kind === "audit") {
        return await callOutsideCardTool(tool, parsed.data, ctx);
    }
    if (isDiscoveryTool(tool)) {
        return refuse("AGENT_TOOL_NOT_AVAILABLE", HTTP_STATUS.NOT_IMPLEMENTED);
    }
    const scope = checkToolScope(
        tool,
        parsed.data as { cardId?: string; stage?: string },
        ctx.run
    );
    if (scope !== null) {
        return refuse(scope, HTTP_STATUS.FORBIDDEN);
    }
    // After the run ends the token only serves to repeat `complete_stage`, harmlessly.
    if (!ctx.run.active) {
        return tool === "complete_stage"
            ? {
                  ok: true,
                  data: { ignored: true } satisfies AgentCompleteResult,
              }
            : refuse("AGENT_RUN_CLOSED", HTTP_STATUS.CONFLICT);
    }
    return await runTool(tool, parsed.data, ctx);
}
