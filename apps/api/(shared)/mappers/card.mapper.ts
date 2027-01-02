import {
    type ArtifactImageType,
    type AttachmentType,
    type BaseCheckFailure,
    CARD_BLOCKER_REASONS,
    CARD_LANES,
    CARD_RUN_PHASES,
    CARD_STATES,
    type CardActiveRun,
    type CardBlocker,
    type CardCycleWork,
    type CardDiscard,
    type CardLane,
    type CardLastRun,
    type CardLastRunContinuation,
    type CardOrigin,
    type CardPendingAsk,
    type CardPullRequest,
    type CardRunPhase,
    type CardStageResult,
    type CardState,
    checkLinkOf,
    type DeliveryRevert,
    headPreviews,
    isArtifactImageType,
    isAttachmentType,
    PULL_REQUEST_MERGEABILITIES,
    PULL_REQUEST_PREVIEW_STATES,
    PULL_REQUEST_REVIEW_STATES,
    PULL_REQUEST_STATES,
    type PullRequestCheck,
    type PullRequestMergeability,
    type PullRequestPreview,
    type PullRequestPreviewState,
    type PullRequestReview,
    type PullRequestReviewState,
    type PullRequestState,
    type RequestSplit,
    type RequestSplitOrigin,
    RUN_END_REASONS,
    RUN_STATUSES,
    type RunEndReason,
    type RunStatus,
    SPLIT_PART_STATUSES,
    type SplitPart,
    STAGE_EXECUTOR_KINDS,
    STAGE_OUTCOMES,
    STAGE_RESULT_LABEL_MAX,
    STAGE_RESULT_TONES,
    type StageOutcome,
    type StageResult,
    safePreviewUrl,
    summarizeChecks,
    summarizeReviews,
} from "@repo/kanban-contract";
import {
    SPEC_FRONTMATTER_ERROR_CODES,
    SPEC_FRONTMATTER_MESSAGE_MAX,
    type SpecFrontmatterError,
} from "@repo/kanban-contract/spec-frontmatter";
import type {
    CardAttachmentDTO,
    CardDTO,
    CardPullRequestErrorDTO,
    CardRequestDTO,
    CardSpecApprovalDTO,
    CardStartOnReleaseDTO,
} from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import { toCardCycleWork } from "./cycle-branch.mapper";
import Mapper from "./Mapper";
import { toRunPerson } from "./run.mapper";

export const CARD_TABLE = "card";

export type CardFirestoreRow = Record<string, unknown> & { id: string };

/** `path` is the object in the bucket; it stays in the API. */
export type CardAttachmentRecord = CardAttachmentDTO & { path: string };

export type CardRequestRecord = Omit<CardRequestDTO, "attachments"> & {
    attachments: CardAttachmentRecord[];
};

/** The card's newest uploaded picture; its object path is derived from the ids, so none is stored. */
export type CardCoverImageRecord = {
    eventId: string;
    contentType: ArtifactImageType;
    label: string | null;
};

/** Pictures the run uploaded so far, kept on the card so the per-stage limit costs no extra read. */
export type CardArtifactUploads = { runId: string; count: number };

/** `githubId` re-checks the role when nobody is signed in; it stays in the API. */
export type CardStartOnReleaseRecord = CardStartOnReleaseDTO & {
    githubId: string;
};

/** The stored card as the API sees it; `CardDTO` is what leaves the API. */
export type CardRecord = Omit<
    CardDTO,
    | "request"
    | "pullRequest"
    | "coverImage"
    | "split"
    | "deliveryRevert"
    | "startOnRelease"
> & {
    startOnRelease?: CardStartOnReleaseRecord | null;
    deliveryRevert?: DeliveryRevert | null;
    /** Absent on a card never worked in a cycle branch. */
    cycleWork?: CardCycleWork | null;
    request: CardRequestRecord | null;
    split?: RequestSplit | null;
    pullRequest: CardPullRequest | null;
    movedByUserId: string | null;
    /** Last attempt to read the pull request on GitHub; it stays in the API. */
    pullRequestCheckedAt: string | null;
    coverImage?: CardCoverImageRecord | null;
    artifactUploads?: CardArtifactUploads | null;
    /** The last comment with pictures, so the retention reaches a card without a cover. */
    attachmentEventId?: string | null;
    /** Version of the frontmatter reader that filled the card; the sync rereads an older one. */
    specReadVersion?: number | null;
};

/**
 * Slugs only hold lowercase letters, digits and single hyphens, so `__` splits the board id
 * back out, and two syncs running at once write the same document instead of two cards.
 */
export const cardIdFor = (boardId: string, slug: string): string =>
    `${boardId}__${slug}`;

const PERSISTED_KEYS = [
    "boardId",
    "slug",
    "title",
    "spec",
    "ready",
    "orphan",
    "doneBySync",
    "lane",
    "discard",
    "origin",
    "request",
    "specApproval",
    "blockers",
    "stageKey",
    "state",
    "reworkLoops",
    "retries",
    "order",
    "branch",
    "activeRunId",
    "lastRun",
    "pullRequest",
    "pullRequestError",
    "deliveryRevert",
    "cycleId",
    "cycleWork",
    "startOnRelease",
    "movedAt",
    "movedByUserId",
    "syncedAt",
    "specReadVersion",
] as const;

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

const asLane = (value: unknown): CardLane =>
    CARD_LANES.includes(value as CardLane) ? (value as CardLane) : "tasks";

const asState = (value: unknown): CardState =>
    CARD_STATES.includes(value as CardState) ? (value as CardState) : "idle";

const asCount = (value: unknown): number =>
    typeof value === "number" && Number.isFinite(value) ? value : 0;

function toPendingAsk(value: unknown): CardPendingAsk | null {
    const pending = asRecord(value);
    const eventId = textOrNull(pending.eventId);
    const stageKey = textOrNull(pending.stageKey);
    if (eventId === null || stageKey === null) {
        return null;
    }
    return { eventId, stageKey, count: asCount(pending.count) };
}

function toDiscard(value: unknown): CardDiscard | null {
    if (value == null) {
        return null;
    }
    const discard = asRecord(value);
    const by = asRecord(discard.by);
    const reason = textOrNull(discard.reason);
    if (reason === null || discard.at == null) {
        return null;
    }
    const stageKey = textOrNull(discard.stageKey);
    const runId = textOrNull(by.runId);
    const agentStageKey = textOrNull(by.stageKey);
    const userId = textOrNull(by.userId);
    const login = textOrNull(by.login);
    let author: CardDiscard["by"];
    if (by.kind === "agent" && runId !== null && agentStageKey !== null) {
        author = { kind: "agent", runId, stageKey: agentStageKey };
    } else if (by.kind === "person" && userId !== null && login !== null) {
        author = { kind: "person", userId, login };
    } else {
        return null;
    }
    return {
        reason,
        stageKey,
        by: author,
        at: normalizeFirestoreInstant(discard.at),
        pending: discard.pending === true,
        recorded:
            typeof discard.recorded === "boolean" ? discard.recorded : null,
    };
}

/** The stored shape of a discard: the instant as a `Date`, which Firestore keeps as a `Timestamp`. */
export function discardDocument(discard: CardDiscard): Record<string, unknown> {
    return { ...discard, at: new Date(discard.at) };
}

/** The stored shape of one stage result: the instant as a `Date`, which Firestore keeps as a `Timestamp`. */
export function stageResultDocument(
    result: StageResult,
    at: Date
): Record<string, unknown> {
    return { label: result.label, tone: result.tone, at };
}

function toStageResults(value: unknown): CardStageResult[] {
    return Object.entries(asRecord(value))
        .map(([stageKey, entry]) => {
            const stored = asRecord(entry);
            const label = textOrNull(stored.label)
                ?.trim()
                .slice(0, STAGE_RESULT_LABEL_MAX);
            const tone = STAGE_RESULT_TONES.find(
                (candidate) => candidate === stored.tone
            );
            if (!(label && tone) || stored.at == null) {
                return null;
            }
            return {
                stageKey,
                label,
                tone,
                at: normalizeFirestoreInstant(stored.at),
            };
        })
        .filter((result): result is CardStageResult => result !== null)
        .sort(
            (left, right) =>
                left.at.localeCompare(right.at) ||
                left.stageKey.localeCompare(right.stageKey)
        );
}

const asOrigin = (value: unknown): CardOrigin =>
    value === "board" ? "board" : "repository";

function toAttachment(value: unknown): CardAttachmentRecord | null {
    const attachment = asRecord(value);
    const id = textOrNull(attachment.id);
    const path = textOrNull(attachment.path);
    const contentType = String(attachment.contentType ?? "");
    if (id === null || path === null || !isAttachmentType(contentType)) {
        return null;
    }
    return {
        id,
        name: String(attachment.name ?? id),
        contentType: contentType as AttachmentType,
        size: asCount(attachment.size),
        path,
    };
}

function toRequestProposal(value: unknown): CardRequestDTO["proposal"] {
    const proposal = asRecord(value);
    const discoveryId = textOrNull(proposal.discoveryId);
    const proposalId = textOrNull(proposal.proposalId);
    if (discoveryId === null || proposalId === null) {
        return null;
    }
    return { discoveryId, proposalId, refine: proposal.refine === true };
}

function toRequestFollowup(value: unknown): CardRequestDTO["followup"] {
    const followup = asRecord(value);
    const cardSlug = textOrNull(followup.cardSlug);
    const eventId = textOrNull(followup.eventId);
    if (cardSlug === null || eventId === null) {
        return null;
    }
    return {
        cardSlug,
        cardTitle: String(followup.cardTitle ?? ""),
        eventId,
    };
}

function toRequestSplit(value: unknown): RequestSplitOrigin | null {
    const split = asRecord(value);
    const cardSlug = textOrNull(split.cardSlug);
    if (cardSlug === null) {
        return null;
    }
    return {
        cardSlug,
        cardTitle: String(split.cardTitle ?? ""),
        part: asCount(split.part),
        total: asCount(split.total),
        dependsOn: listOf(split.dependsOn, (item) => {
            const dependency = asRecord(item);
            const slug = textOrNull(dependency.slug);
            return slug === null
                ? null
                : { slug, title: String(dependency.title ?? "") };
        }),
        missing: stringList(split.missing),
    };
}

function toSplitPart(value: unknown): RequestSplit["parts"][number] | null {
    const part = asRecord(value);
    const slug = textOrNull(part.slug);
    const title = textOrNull(part.title);
    if (slug === null || title === null) {
        return null;
    }
    return {
        slug,
        title,
        summary: String(part.summary ?? ""),
        request: String(part.request ?? ""),
        dependsOn: stringList(part.dependsOn),
        status:
            SPLIT_PART_STATUSES.find((status) => status === part.status) ??
            "pending",
        draftSlug: textOrNull(part.draftSlug),
    };
}

function toSplit(value: unknown): RequestSplit | null {
    const split = asRecord(value);
    const runId = textOrNull(split.runId);
    const parts = listOf(split.parts, toSplitPart);
    if (runId === null || parts.length === 0) {
        return null;
    }
    const decidedBy = asRecord(split.decidedBy);
    const userId = textOrNull(decidedBy.userId);
    return {
        runId,
        parts,
        decidedAt: instantOrNull(split.decidedAt),
        decidedBy:
            userId === null
                ? null
                : { userId, login: String(decidedBy.login ?? "") },
    };
}

/** The stored shape of a proposal nobody has decided on yet. */
export const splitDocument = (runId: string, parts: SplitPart[]) => ({
    runId,
    parts: parts.map((part) => ({
        ...part,
        dependsOn: [...new Set(part.dependsOn)],
        status: "pending",
        draftSlug: null,
    })),
    decidedAt: null,
    decidedBy: null,
});

function toRequest(value: unknown): CardRequestRecord | null {
    if (value == null) {
        return null;
    }
    const request = asRecord(value);
    const requestedBy = asRecord(request.requestedBy);
    const attachments = Array.isArray(request.attachments)
        ? request.attachments
              .map(toAttachment)
              .filter(
                  (attachment): attachment is CardAttachmentRecord =>
                      attachment !== null
              )
        : [];
    return {
        text: String(request.text ?? ""),
        attachments,
        requestedBy: {
            userId: String(requestedBy.userId ?? ""),
            login: String(requestedBy.login ?? ""),
        },
        requestedAt: normalizeFirestoreInstant(request.requestedAt),
        proposal: toRequestProposal(request.proposal),
        followup: toRequestFollowup(request.followup),
        split: toRequestSplit(request.split),
    };
}

function toSpecApproval(value: unknown): CardSpecApprovalDTO | null {
    if (value == null) {
        return null;
    }
    const approval = asRecord(value);
    return {
        userId: String(approval.userId ?? ""),
        login: String(approval.login ?? ""),
        at: normalizeFirestoreInstant(approval.at),
        sha: String(approval.sha ?? ""),
    };
}

function toStartOnRelease(value: unknown): CardStartOnReleaseRecord | null {
    const mark = asRecord(value);
    const userId = textOrNull(mark.userId);
    const login = textOrNull(mark.login);
    if (userId === null || login === null || mark.at == null) {
        return null;
    }
    return {
        userId,
        login,
        githubId: String(mark.githubId ?? ""),
        at: normalizeFirestoreInstant(mark.at),
    };
}

function toFrontmatterError(value: unknown): SpecFrontmatterError | null {
    const error = asRecord(value);
    const code = SPEC_FRONTMATTER_ERROR_CODES.find(
        (candidate) => candidate === error.code
    );
    if (code === undefined) {
        return null;
    }
    const message = textOrNull(error.message);
    return {
        code,
        message: message?.slice(0, SPEC_FRONTMATTER_MESSAGE_MAX) ?? null,
        line:
            typeof error.line === "number" && Number.isInteger(error.line)
                ? error.line
                : null,
    };
}

function toBlocker(value: unknown): CardBlocker | null {
    const blocker = asRecord(value);
    const reason = CARD_BLOCKER_REASONS.find(
        (candidate) => candidate === blocker.reason
    );
    const slug = textOrNull(blocker.slug);
    const status = textOrNull(blocker.status);
    switch (reason) {
        case "frontmatter_invalid": {
            const error = toFrontmatterError(blocker.error);
            return error === null ? null : { reason, error };
        }
        case "status_blocked":
            return status === null ? null : { reason, status };
        case "dependency_pending":
            return slug === null ? null : { reason, slug, status };
        case "dependency_missing":
            return slug === null ? null : { reason, slug };
        default:
            return null;
    }
}

function toLastRun(value: unknown): CardLastRun | null {
    const run = asRecord(value);
    const id = textOrNull(run.id);
    const stageKey = textOrNull(run.stageKey);
    const status = run.status as RunStatus;
    if (id === null || stageKey === null || !RUN_STATUSES.includes(status)) {
        return null;
    }
    return {
        id,
        stageKey,
        status,
        outcome: STAGE_OUTCOMES.includes(run.outcome as StageOutcome)
            ? (run.outcome as StageOutcome)
            : null,
        endReason: RUN_END_REASONS.includes(run.endReason as RunEndReason)
            ? (run.endReason as RunEndReason)
            : null,
        stoppedByLogin: textOrNull(run.stoppedByLogin),
        finishedAt: instantOrNull(run.finishedAt),
        summary: textOrNull(run.summary),
        continuation: toLastRunContinuation(run.continuation),
        cliError: textOrNull(run.cliError),
        // Absent stays absent: a run that never started has no session log, an old document may have one.
        executor:
            run.executor === undefined
                ? undefined
                : (STAGE_EXECUTOR_KINDS.find((kind) => kind === run.executor) ??
                  null),
        triggeredBy:
            run.triggeredBy === undefined
                ? undefined
                : toRunPerson(run.triggeredBy),
    };
}

function toLastRunContinuation(value: unknown): CardLastRunContinuation | null {
    const continuation = asRecord(value);
    const runnerName = textOrNull(continuation.runnerName);
    const ownerLogin = textOrNull(continuation.ownerLogin);
    const keptAt = instantOrNull(continuation.keptAt);
    const { continuations } = continuation;
    if (
        runnerName === null ||
        ownerLogin === null ||
        keptAt === null ||
        typeof continuations !== "number" ||
        !Number.isInteger(continuations) ||
        continuations < 0
    ) {
        return null;
    }
    return { runnerName, ownerLogin, keptAt, continuations };
}

/** Only the active run's own entry counts: one left behind by an earlier run reads as none. */
function toActiveRun(
    value: unknown,
    activeRunId: string | null
): CardActiveRun | null {
    const run = asRecord(value);
    const phase = run.phase as CardRunPhase;
    if (
        activeRunId === null ||
        run.id !== activeRunId ||
        !CARD_RUN_PHASES.includes(phase)
    ) {
        return null;
    }
    return {
        id: activeRunId,
        phase,
        runnerName: textOrNull(run.runnerName),
        claimedAt: instantOrNull(run.claimedAt),
        startedAt: instantOrNull(run.startedAt),
        notBefore: instantOrNull(run.notBefore),
        waitsForUsageLimit: run.waitsForUsageLimit === true,
        ...(textOrNull(run.continuesOn) === null
            ? {}
            : { continuesOn: textOrNull(run.continuesOn) }),
        acceptsMessages: run.acceptsMessages === true,
    };
}

const dateOrNull = (iso: string | null): Date | null =>
    iso === null ? null : new Date(iso);

/** The stored shape of `activeRun`: its instants as `Date`, kept as `Timestamp`. */
export function activeRunDocument(
    activeRun: CardActiveRun
): Record<string, unknown> {
    return {
        ...activeRun,
        claimedAt: dateOrNull(activeRun.claimedAt),
        startedAt: dateOrNull(activeRun.startedAt),
        notBefore: dateOrNull(activeRun.notBefore),
    };
}

const stringList = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.filter(
              (item): item is string => typeof item === "string" && item !== ""
          )
        : [];

const instantList = (value: unknown): string[] =>
    Array.isArray(value)
        ? value
              .filter((item) => item != null)
              .map((item) => normalizeFirestoreInstant(item))
        : [];

function storedCheckLink(value: unknown): string | null | undefined {
    if (value === null) {
        return null;
    }
    return typeof value === "string" ? checkLinkOf(value) : undefined;
}

function toCheck(value: unknown): PullRequestCheck | null {
    const check = asRecord(value);
    const app = textOrNull(check.app);
    const conclusion = textOrNull(check.conclusion);
    if (app === null || conclusion === null) {
        return null;
    }
    const url = storedCheckLink(check.url);
    return {
        app,
        name: String(check.name ?? app),
        conclusion,
        headSha: String(check.headSha ?? ""),
        at: normalizeFirestoreInstant(check.at),
        ...(check.source === "status"
            ? {
                  source: "status" as const,
                  description: textOrNull(check.description),
              }
            : {}),
        ...(url === undefined ? {} : { url }),
    };
}

function toPreview(value: unknown): PullRequestPreview | null {
    const preview = asRecord(value);
    const environment = textOrNull(preview.environment);
    const state = PULL_REQUEST_PREVIEW_STATES.find(
        (item) => item === preview.state
    ) as PullRequestPreviewState | undefined;
    if (
        environment === null ||
        state === undefined ||
        typeof preview.deploymentId !== "number" ||
        typeof preview.statusId !== "number"
    ) {
        return null;
    }
    return {
        environment,
        state,
        url: safePreviewUrl(textOrNull(preview.url)),
        deploymentId: preview.deploymentId,
        statusId: preview.statusId,
        headSha: String(preview.headSha ?? ""),
        at: normalizeFirestoreInstant(preview.at),
    };
}

function toReview(value: unknown): PullRequestReview | null {
    const review = asRecord(value);
    const login = textOrNull(review.login);
    const state = review.state as PullRequestReviewState;
    if (login === null || !PULL_REQUEST_REVIEW_STATES.includes(state)) {
        return null;
    }
    return {
        login,
        state,
        at: normalizeFirestoreInstant(review.at),
        ...(typeof review.reviewId === "number"
            ? { reviewId: review.reviewId }
            : {}),
    };
}

const listOf = <T>(value: unknown, map: (item: unknown) => T | null): T[] =>
    Array.isArray(value)
        ? value.map(map).filter((item): item is T => item !== null)
        : [];

function toChecksFields(
    pr: Record<string, unknown>
): Pick<
    CardPullRequest,
    | "checksAttemptSha"
    | "checksAttempts"
    | "checksRunsAt"
    | "checksEscalatedSha"
> {
    return {
        checksAttemptSha: textOrNull(pr.checksAttemptSha),
        checksAttempts:
            typeof pr.checksAttempts === "number" &&
            Number.isFinite(pr.checksAttempts)
                ? pr.checksAttempts
                : 0,
        checksRunsAt: instantList(pr.checksRunsAt),
        checksEscalatedSha: textOrNull(pr.checksEscalatedSha),
    };
}

function toBaseCheckFailure(value: unknown): BaseCheckFailure | null {
    const failure = asRecord(value);
    const url = textOrNull(failure.url);
    if (url === null) {
        return null;
    }
    return {
        app: String(failure.app ?? ""),
        name: String(failure.name ?? ""),
        conclusion: String(failure.conclusion ?? ""),
        url,
        at: normalizeFirestoreInstant(failure.at),
    };
}

export function toPullRequest(value: unknown): CardPullRequest | null {
    const pr = asRecord(value);
    if (typeof pr.number !== "number" || !Number.isInteger(pr.number)) {
        return null;
    }
    const dispatchAs = asRecord(pr.dispatchAs);
    return {
        number: pr.number,
        url: String(pr.url ?? ""),
        title: String(pr.title ?? ""),
        draft: pr.draft === true,
        state: PULL_REQUEST_STATES.includes(pr.state as PullRequestState)
            ? (pr.state as PullRequestState)
            : "open",
        headRef: String(pr.headRef ?? ""),
        baseRef: String(pr.baseRef ?? ""),
        headSha: textOrNull(pr.headSha),
        commits:
            typeof pr.commits === "number" && Number.isFinite(pr.commits)
                ? pr.commits
                : null,
        openedAt: normalizeFirestoreInstant(pr.openedAt),
        openedByBoard: pr.openedByBoard !== false,
        dispatchAs: {
            userId: String(dispatchAs.userId ?? ""),
            login: String(dispatchAs.login ?? ""),
        },
        closedAt: instantOrNull(pr.closedAt),
        closedByLogin: textOrNull(pr.closedByLogin),
        nodeId: textOrNull(pr.nodeId),
        mergeability: PULL_REQUEST_MERGEABILITIES.includes(
            pr.mergeability as PullRequestMergeability
        )
            ? (pr.mergeability as PullRequestMergeability)
            : "unknown",
        behindBy:
            typeof pr.behindBy === "number" && Number.isFinite(pr.behindBy)
                ? pr.behindBy
                : null,
        checks: listOf(pr.checks, toCheck),
        previews: listOf(pr.previews, toPreview),
        reviews: listOf(pr.reviews, toReview),
        commentRunsAt: instantList(pr.commentRunsAt),
        unhandledCommentAt: instantOrNull(pr.unhandledCommentAt),
        conflictAttemptSha: textOrNull(pr.conflictAttemptSha),
        conflictRunsAt: instantList(pr.conflictRunsAt),
        ...toChecksFields(pr),
        mergeCommitSha: textOrNull(pr.mergeCommitSha),
        baseCheckFailure: toBaseCheckFailure(pr.baseCheckFailure),
    };
}

const toDate = (iso: string): Date => new Date(iso);

/** The stored shape: every instant as a `Date`, which Firestore keeps as a `Timestamp`. */
export function pullRequestDocument(
    pullRequest: CardPullRequest
): Record<string, unknown> {
    return {
        ...pullRequest,
        openedAt: toDate(pullRequest.openedAt),
        closedAt:
            pullRequest.closedAt === null ? null : toDate(pullRequest.closedAt),
        checks: pullRequest.checks.map((check) => ({
            ...check,
            at: toDate(check.at),
        })),
        previews: (pullRequest.previews ?? []).map((preview) => ({
            ...preview,
            at: toDate(preview.at),
        })),
        reviews: pullRequest.reviews.map((review) => ({
            ...review,
            at: toDate(review.at),
        })),
        commentRunsAt: pullRequest.commentRunsAt.map(toDate),
        unhandledCommentAt:
            pullRequest.unhandledCommentAt === null
                ? null
                : toDate(pullRequest.unhandledCommentAt),
        conflictAttemptSha: pullRequest.conflictAttemptSha ?? null,
        conflictRunsAt: (pullRequest.conflictRunsAt ?? []).map(toDate),
        checksAttemptSha: pullRequest.checksAttemptSha ?? null,
        checksAttempts: pullRequest.checksAttempts ?? 0,
        checksRunsAt: (pullRequest.checksRunsAt ?? []).map(toDate),
        checksEscalatedSha: pullRequest.checksEscalatedSha ?? null,
        mergeCommitSha: pullRequest.mergeCommitSha ?? null,
        baseCheckFailure: pullRequest.baseCheckFailure
            ? {
                  ...pullRequest.baseCheckFailure,
                  at: toDate(pullRequest.baseCheckFailure.at),
              }
            : null,
    };
}

function toCoverImage(value: unknown): CardCoverImageRecord | null {
    const cover = asRecord(value);
    const eventId = textOrNull(cover.eventId);
    if (eventId === null || !isArtifactImageType(cover.contentType)) {
        return null;
    }
    return {
        eventId,
        contentType: cover.contentType,
        label: textOrNull(cover.label),
    };
}

export function coverAfterUpload(
    stored: unknown,
    uploaded: CardCoverImageRecord
): CardCoverImageRecord | null {
    return toCoverImage(stored) === null ? uploaded : null;
}

function toArtifactUploads(value: unknown): CardArtifactUploads | null {
    const uploads = asRecord(value);
    const runId = textOrNull(uploads.runId);
    return runId === null ? null : { runId, count: asCount(uploads.count) };
}

function toPullRequestError(value: unknown): CardPullRequestErrorDTO | null {
    const error = asRecord(value);
    const code = textOrNull(error.code);
    return code === null
        ? null
        : { code, at: normalizeFirestoreInstant(error.at) };
}

export function toDeliveryRevert(value: unknown): DeliveryRevert | null {
    const revert = asRecord(value);
    if (
        typeof revert.deliveryNumber !== "number" ||
        !Number.isInteger(revert.deliveryNumber)
    ) {
        return null;
    }
    const requestedBy = asRecord(revert.requestedBy);
    const error = asRecord(revert.error);
    const code = textOrNull(error.code);
    return {
        deliveryNumber: revert.deliveryNumber,
        requestedBy: {
            userId: String(requestedBy.userId ?? ""),
            login: String(requestedBy.login ?? ""),
        },
        requestedAt: normalizeFirestoreInstant(revert.requestedAt),
        reason: textOrNull(revert.reason),
        pullRequest: toPullRequest(revert.pullRequest),
        error:
            code === null
                ? null
                : { code, at: normalizeFirestoreInstant(error.at) },
    };
}

/** The stored shape of `deliveryRevert`, with every instant as a `Date`. */
export function deliveryRevertDocument(
    revert: DeliveryRevert
): Record<string, unknown> {
    return {
        ...revert,
        requestedAt: toDate(revert.requestedAt),
        pullRequest:
            revert.pullRequest === null
                ? null
                : pullRequestDocument(revert.pullRequest),
        error:
            revert.error === null
                ? null
                : { code: revert.error.code, at: toDate(revert.error.at) },
    };
}

class CardMapper extends Mapper<CardFirestoreRow, CardRecord> {
    toDTO(row: CardFirestoreRow): CardRecord {
        const { id, ...record } = row;
        const spec = asRecord(record.spec);
        const stageKey = textOrNull(record.stageKey);
        // A stage card without its stage key would sit in no column, so it falls back to Tasks.
        const lane =
            asLane(record.lane) === "stage" && stageKey === null
                ? "tasks"
                : asLane(record.lane);
        const keepsStageKey = lane === "stage" || lane === "drafts";

        return {
            id,
            boardId: String(record.boardId ?? ""),
            slug: String(record.slug ?? ""),
            title: String(record.title ?? record.slug ?? ""),
            spec: {
                path: String(spec.path ?? ""),
                sha: String(spec.sha ?? ""),
                status: String(spec.status ?? ""),
                ref: textOrNull(spec.ref),
                dependsOn: stringList(spec.dependsOn),
                contendsOn: stringList(spec.contendsOn),
            },
            ready: record.ready === true,
            orphan: record.orphan === true,
            doneBySync: record.doneBySync === true,
            lane,
            discard: toDiscard(record.discard),
            origin: asOrigin(record.origin),
            request: toRequest(record.request),
            split: toSplit(record.split),
            specApproval: toSpecApproval(record.specApproval),
            blockers: listOf(record.blockers, toBlocker),
            stageKey: keepsStageKey ? stageKey : null,
            state: asState(record.state),
            pendingAsk: toPendingAsk(record.pendingAsk),
            reworkLoops: asCount(record.reworkLoops),
            retries: asCount(record.retries),
            order: asCount(record.order),
            branch: textOrNull(record.branch),
            activeRunId: textOrNull(record.activeRunId),
            activeRun: toActiveRun(
                record.activeRun,
                textOrNull(record.activeRunId)
            ),
            lastRun: toLastRun(record.lastRun),
            stageResults: toStageResults(record.stageResults),
            pullRequest: toPullRequest(record.pullRequest),
            pullRequestError: toPullRequestError(record.pullRequestError),
            deliveryRevert: toDeliveryRevert(record.deliveryRevert),
            pullRequestSyncedAt: instantOrNull(record.pullRequestSyncedAt),
            pullRequestCheckedAt: instantOrNull(record.pullRequestCheckedAt),
            cycleId: textOrNull(record.cycleId),
            cycleWork: toCardCycleWork(record.cycleWork),
            coverImage: toCoverImage(record.coverImage),
            startOnRelease: toStartOnRelease(record.startOnRelease),
            artifactUploads: toArtifactUploads(record.artifactUploads),
            attachmentEventId:
                typeof record.attachmentEventId === "string"
                    ? record.attachmentEventId
                    : null,
            movedAt: instantOrNull(record.movedAt),
            movedByUserId: textOrNull(record.movedByUserId),
            specReadVersion:
                typeof record.specReadVersion === "number"
                    ? record.specReadVersion
                    : null,
            syncedAt: normalizeFirestoreInstant(record.syncedAt),
            createdAt: normalizeFirestoreInstant(record.createdAt),
            updatedAt: normalizeFirestoreInstant(record.updatedAt),
            deletedAt: instantOrNull(record.deletedAt),
        };
    }

    toPersistence(
        input: AllOptional<CardRecord> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const source = input as Record<string, unknown>;
        const out: Record<string, unknown> = {};
        for (const key of PERSISTED_KEYS) {
            if (source[key] !== undefined) {
                out[key] = source[key];
            }
        }
        return out as AllOptional<Record<string, unknown>>;
    }
}

export const cardMapper = new CardMapper();

export function toPullRequestDTO(
    pullRequest: CardPullRequest | null
): CardDTO["pullRequest"] {
    if (pullRequest === null) {
        return null;
    }
    const {
        dispatchAs: _dispatchAs,
        commentRunsAt: _commentRunsAt,
        unhandledCommentAt,
        nodeId: _nodeId,
        conflictRunsAt: _conflictRunsAt,
        checksRunsAt: _checksRunsAt,
        previews,
        ...visible
    } = pullRequest;
    return {
        ...visible,
        previews: headPreviews(previews, pullRequest.headSha),
        checksSummary: summarizeChecks(pullRequest.checks, pullRequest.headSha),
        reviewsSummary: summarizeReviews(pullRequest.reviews),
        pendingComment:
            pullRequest.state === "open" && unhandledCommentAt !== null,
    };
}

function toSplitDTO(split: RequestSplit | null): CardDTO["split"] {
    if (split === null) {
        return null;
    }
    const decided = split.decidedAt !== null;
    return {
        ...split,
        parts: split.parts.map((part) => ({
            ...part,
            request: decided ? null : part.request,
        })),
        decidedBy:
            split.decidedBy === null ? null : { login: split.decidedBy.login },
    };
}

function toDeliveryRevertDTO(
    revert: DeliveryRevert | null
): CardDTO["deliveryRevert"] {
    if (revert === null) {
        return null;
    }
    const { requestedBy, pullRequest, ...visible } = revert;
    return {
        ...visible,
        requestedBy: { login: requestedBy.login },
        pullRequest: toPullRequestDTO(pullRequest),
    };
}

/** `coverUrl` is the signed link to the card's cover; without one the card leaves with no cover. */
export function toCardDTO(
    card: CardRecord,
    coverUrl: string | null = null
): CardDTO {
    const {
        movedByUserId: _movedBy,
        pullRequestCheckedAt: _checkedAt,
        artifactUploads: _uploads,
        attachmentEventId: _attachmentEventId,
        specReadVersion: _specReadVersion,
        coverImage,
        request,
        pullRequest,
        startOnRelease,
        split,
        deliveryRevert,
        cycleWork: _cycleWork,
        ...dto
    } = card;
    return {
        ...dto,
        startOnRelease: startOnRelease
            ? {
                  userId: startOnRelease.userId,
                  login: startOnRelease.login,
                  at: startOnRelease.at,
              }
            : null,
        coverImage:
            coverImage && coverUrl
                ? {
                      eventId: coverImage.eventId,
                      label: coverImage.label,
                      url: coverUrl,
                  }
                : null,
        pullRequest: toPullRequestDTO(pullRequest),
        split: toSplitDTO(split ?? null),
        deliveryRevert: toDeliveryRevertDTO(deliveryRevert ?? null),
        request:
            request === null
                ? null
                : {
                      ...request,
                      attachments: request.attachments.map(
                          ({ path: _path, ...attachment }) => attachment
                      ),
                  },
    };
}
