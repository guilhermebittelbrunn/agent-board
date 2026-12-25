import { z } from "zod";
import { STAGE_OUTCOMES } from "./cardState";
import {
    discoveryEvidenceSchema,
    EVIDENCE_PER_PROPOSAL_MAX,
    PROPOSAL_DEPENDS_ITEM_MAX,
    PROPOSAL_DEPENDS_MAX,
    PROPOSAL_EFFORTS,
    PROPOSAL_SPEC_MAX,
    PROPOSAL_SUMMARY_MAX,
    PROPOSAL_TITLE_MAX,
    PROPOSAL_VALUES,
    proposalSlugSchema,
} from "./discovery";
import { cliErrorSchema } from "./failure";
import { splitPartsSchema } from "./requestSplit";
import { RUNNER_EXITS } from "./runner";
import { stageResultSchema } from "./stageResult";

export const MAX_MARKDOWN = 20_000;
const MAX_HEADER = 24;
const MIN_OPTIONS = 2;
const MAX_OPTIONS = 4;
const MAX_QUESTIONS = 4;
const MAX_QUESTION = 1000;
const MAX_OPTION_LABEL = 120;
const MAX_OPTION_DESCRIPTION = 500;
const MAX_ARTIFACT_PATH = 1024;
const COMMIT_SHA = /^[0-9a-f]{40}$/;
export const MAX_STAGE_DECISIONS = 20;
export const MAX_INFRA_PENDING = 10;
export const MAX_INFRA_PENDING_TEXT = 300;
export const MAX_DECISION_TEXT = 500;
export const MAX_STAGE_SUGGESTIONS = 5;
export const MAX_SUGGESTION_TITLE = 140;
export const MAX_SUGGESTION_BODY = 1000;

/** Where the agent took a decision from, in the order it is expected to look. */
export const DECISION_RULES = [
    "policy",
    "spec",
    "repo_pattern",
    "least_impact",
] as const;
export type DecisionRule = (typeof DECISION_RULES)[number];
const ATTACHMENT_ID = /^[0-9a-f-]{36}$/;

// In a discovery or audit run, `cardId` carries the id given to `--board`: the discovery or the audit, not a card.
const cardRef = { cardId: z.string().min(1) };
const stageRef = { ...cardRef, stage: z.string().min(1) };

export const questionSchema = z.object({
    question: z.string().min(1).max(MAX_QUESTION),
    header: z.string().min(1).max(MAX_HEADER),
    options: z
        .array(
            z.object({
                label: z.string().min(1).max(MAX_OPTION_LABEL),
                description: z.string().max(MAX_OPTION_DESCRIPTION).optional(),
            })
        )
        .min(MIN_OPTIONS)
        .max(MAX_OPTIONS),
    recommended: z
        .number()
        .int()
        .min(0)
        .max(MAX_OPTIONS - 1)
        .optional(),
});

/** `product: true` marks what a person would have been asked outside a cycle. */
export const stageDecisionSchema = z.object({
    decision: z.string().trim().min(1).max(MAX_DECISION_TEXT),
    rule: z.enum(DECISION_RULES),
    product: z.boolean(),
});

/** A task outside the stage's scope the agent would turn into a card; a person decides. */
export const stageSuggestionSchema = z.object({
    title: z.string().trim().min(1).max(MAX_SUGGESTION_TITLE),
    body: z.string().trim().min(1).max(MAX_SUGGESTION_BODY),
});

export const getCardInputSchema = z.object(cardRef);

export const postUpdateInputSchema = z.object({
    ...stageRef,
    markdown: z.string().min(1).max(MAX_MARKDOWN),
});

export const askInputSchema = z.object({
    ...stageRef,
    questions: z.array(questionSchema).min(1).max(MAX_QUESTIONS),
});

export const MAX_ARTIFACT_SUMMARY = 280;

export const attachArtifactInputSchema = z.object({
    ...stageRef,
    path: z.string().min(1).max(MAX_ARTIFACT_PATH),
    commitSha: z.string().regex(COMMIT_SHA),
    summary: z.string().trim().max(MAX_ARTIFACT_SUMMARY).optional(),
});

export const MAX_UNFIXABLE_CHECKS = 20;
const MAX_CHECK_TEXT = 300;

export const unfixableCheckSchema = z.object({
    check: z.string().trim().min(1).max(MAX_CHECK_TEXT),
    reason: z.string().trim().min(1).max(MAX_CHECK_TEXT),
    action: z.string().trim().min(1).max(MAX_CHECK_TEXT),
});

/** What a `pr_checks` run found: whether a commit went to the branch and what code cannot fix. */
export const checksReportSchema = z.object({
    pushed: z.boolean(),
    unfixable: z.array(unfixableCheckSchema).max(MAX_UNFIXABLE_CHECKS),
});

export const MAX_UNPUSHED_FILES = 20;
export const MAX_UNPUSHED_FILE_LENGTH = 200;

export const unpushedWorkSchema = z.discriminatedUnion("state", [
    z.object({
        state: z.literal("pending"),
        commits: z.number().int().min(0),
        fileCount: z.number().int().min(0),
        files: z
            .array(z.string().min(1).max(MAX_UNPUSHED_FILE_LENGTH))
            .max(MAX_UNPUSHED_FILES),
    }),
    z.object({ state: z.literal("unchecked") }),
]);
export type UnpushedWork = z.infer<typeof unpushedWorkSchema>;

export const completeStageInputSchema = z.object({
    ...stageRef,
    outcome: z.enum(STAGE_OUTCOMES),
    summary: z.string().min(1).max(MAX_MARKDOWN),
    result: stageResultSchema.optional(),
    decisions: z.array(stageDecisionSchema).max(MAX_STAGE_DECISIONS).optional(),
    infraPending: z
        .array(z.string().trim().min(1).max(MAX_INFRA_PENDING_TEXT))
        .max(MAX_INFRA_PENDING)
        .optional(),
    suggestions: z
        .array(stageSuggestionSchema)
        .max(MAX_STAGE_SUGGESTIONS)
        .optional(),
    /** Only when a writing round ends in success: the parts a person agreed to split the request into. */
    split: splitPartsSchema.optional(),
    checksReport: checksReportSchema.optional(),
    /** Sent by the runner when it closes the stage for the agent; tells a turn limit from other failures. */
    runnerExit: z.enum(RUNNER_EXITS).optional(),
    /** Sent with `runnerExit: "usage_limited"` when the CLI said when the allowance comes back. */
    usageResetAt: z.iso.datetime({ offset: true }).optional(),
    /** Filled by the runner, never by the agent: what was not on the remote branch when the stage closed. */
    unpushedWork: unpushedWorkSchema.optional().catch(undefined),
    /** Sent by the runner when Claude Code reported why the session broke. */
    cliError: cliErrorSchema.optional().catch(undefined),
});

export const getAttachmentInputSchema = z.object({
    ...stageRef,
    attachmentId: z.string().regex(ATTACHMENT_ID),
});

export const getDiscoveryInputSchema = z.object({
    discoveryId: z.string().min(1),
});

export const proposeSpecInputSchema = z.object({
    discoveryId: z.string().min(1),
    slug: proposalSlugSchema,
    title: z.string().trim().min(1).max(PROPOSAL_TITLE_MAX),
    summary: z.string().trim().min(1).max(PROPOSAL_SUMMARY_MAX),
    specMarkdown: z.string().min(1).max(PROPOSAL_SPEC_MAX),
    value: z.enum(PROPOSAL_VALUES),
    effort: z.enum(PROPOSAL_EFFORTS),
    dependsOn: z
        .array(z.string().trim().min(1).max(PROPOSAL_DEPENDS_ITEM_MAX))
        .max(PROPOSAL_DEPENDS_MAX)
        .default([]),
    evidence: z
        .array(discoveryEvidenceSchema)
        .min(1)
        .max(EVIDENCE_PER_PROPOSAL_MAX),
});

export const AGENT_CONTRACT_TOOLS = {
    get_card: getCardInputSchema,
    post_update: postUpdateInputSchema,
    ask: askInputSchema,
    attach_artifact: attachArtifactInputSchema,
    complete_stage: completeStageInputSchema,
    get_attachment: getAttachmentInputSchema,
    get_discovery: getDiscoveryInputSchema,
    propose_spec: proposeSpecInputSchema,
} as const;

export type AgentContractTool = keyof typeof AGENT_CONTRACT_TOOLS;
export type Question = z.infer<typeof questionSchema>;
export type PostUpdateInput = z.infer<typeof postUpdateInputSchema>;
export type AskInput = z.infer<typeof askInputSchema>;
export type AttachArtifactInput = z.infer<typeof attachArtifactInputSchema>;
export type StageSuggestion = z.infer<typeof stageSuggestionSchema>;
export type StageDecision = z.infer<typeof stageDecisionSchema>;
export type CompleteStageInput = z.infer<typeof completeStageInputSchema>;
export type ChecksReport = z.infer<typeof checksReportSchema>;
export type UnfixableCheck = z.infer<typeof unfixableCheckSchema>;

/** A `pr_checks` run that stopped for a person without pushing: nothing in the failures is fixable by code. */
export function isUnfixableChecksRun(input: {
    trigger: string | null | undefined;
    outcome: string;
    checksReport: ChecksReport | undefined;
}): boolean {
    return (
        input.trigger === "pr_checks" &&
        input.outcome === "needs_input" &&
        input.checksReport !== undefined &&
        !input.checksReport.pushed &&
        input.checksReport.unfixable.length > 0
    );
}
export type GetAttachmentInput = z.infer<typeof getAttachmentInputSchema>;
export type GetDiscoveryInput = z.infer<typeof getDiscoveryInputSchema>;
export type ProposeSpecInput = z.infer<typeof proposeSpecInputSchema>;

export const AGENT_MCP_TOOLS = [
    "get_card",
    "post_update",
    "ask",
    "attach_artifact",
    "complete_stage",
    "get_attachment",
    "get_discovery",
    "propose_spec",
] as const satisfies readonly AgentContractTool[];

export const isAgentContractTool = (name: string): name is AgentContractTool =>
    Object.hasOwn(AGENT_CONTRACT_TOOLS, name);
