import {
    BACKLOG_AUDIT_STATUSES,
    type BacklogAuditStatus,
    PULL_REQUEST_STATES,
    type PullRequestState,
    RUN_END_REASONS,
    type RunEndReason,
    type RunPerson,
} from "@repo/kanban-contract";
import type { BacklogAuditDTO } from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";
import { toRunPerson } from "./run.mapper";

export const BACKLOG_AUDIT_TABLE = "backlogAudit";

export type BacklogAuditFirestoreRow = Record<string, unknown> & {
    id: string;
};

export type BacklogAuditPullRequest = {
    number: number;
    url: string;
    state: PullRequestState;
    openedByBoard: boolean;
};

/** The stored audit as the API sees it; `BacklogAuditDTO` is what leaves the API. */
export type BacklogAuditRecord = {
    id: string;
    boardId: string;
    status: BacklogAuditStatus;
    endReason: RunEndReason | null;
    branch: string;
    runId: string;
    activeRunId: string | null;
    requestedBy: RunPerson;
    summary: string | null;
    pullRequest: BacklogAuditPullRequest | null;
    pullRequestError: string | null;
    pullRequestCheckedAt: string | null;
    createdAt: string;
    startedAt: string | null;
    finishedAt: string | null;
    updatedAt: string;
    deletedAt: string | null;
};

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

function toPullRequest(value: unknown): BacklogAuditPullRequest | null {
    const pullRequest = asRecord(value);
    const url = textOrNull(pullRequest.url);
    if (
        typeof pullRequest.number !== "number" ||
        url === null ||
        !PULL_REQUEST_STATES.includes(pullRequest.state as PullRequestState)
    ) {
        return null;
    }
    return {
        number: pullRequest.number,
        url,
        state: pullRequest.state as PullRequestState,
        openedByBoard: pullRequest.openedByBoard === true,
    };
}

/** What a new audit stores when it is queued. */
export type NewBacklogAudit = Pick<
    BacklogAuditRecord,
    "boardId" | "requestedBy"
>;

export function newBacklogAuditDocument(
    audit: NewBacklogAudit,
    ids: { runId: string; branch: string },
    now: Date
) {
    return {
        ...audit,
        status: "queued" satisfies BacklogAuditStatus,
        endReason: null,
        branch: ids.branch,
        runId: ids.runId,
        activeRunId: ids.runId,
        summary: null,
        pullRequest: null,
        pullRequestError: null,
        pullRequestCheckedAt: null,
        createdAt: now,
        startedAt: null,
        finishedAt: null,
        updatedAt: now,
        deletedAt: null,
    };
}

class BacklogAuditMapper extends Mapper<
    BacklogAuditFirestoreRow,
    BacklogAuditRecord
> {
    toDTO(row: BacklogAuditFirestoreRow): BacklogAuditRecord {
        const { id, ...record } = row;
        return {
            id,
            boardId: String(record.boardId ?? ""),
            status: BACKLOG_AUDIT_STATUSES.includes(
                record.status as BacklogAuditStatus
            )
                ? (record.status as BacklogAuditStatus)
                : "failed",
            endReason: RUN_END_REASONS.includes(
                record.endReason as RunEndReason
            )
                ? (record.endReason as RunEndReason)
                : null,
            branch: String(record.branch ?? ""),
            runId: String(record.runId ?? ""),
            activeRunId: textOrNull(record.activeRunId),
            requestedBy: toRunPerson(record.requestedBy) ?? {
                userId: "",
                login: "",
            },
            summary: textOrNull(record.summary),
            pullRequest: toPullRequest(record.pullRequest),
            pullRequestError: textOrNull(record.pullRequestError),
            pullRequestCheckedAt: instantOrNull(record.pullRequestCheckedAt),
            createdAt: normalizeFirestoreInstant(record.createdAt),
            startedAt: instantOrNull(record.startedAt),
            finishedAt: instantOrNull(record.finishedAt),
            updatedAt: normalizeFirestoreInstant(record.updatedAt),
            deletedAt: instantOrNull(record.deletedAt),
        };
    }

    /** Audits are written by the repository's transactions and patches, never through here. */
    toPersistence(
        input: AllOptional<BacklogAuditRecord> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const { id: _id, ...rest } = input as Record<string, unknown>;
        return rest as AllOptional<Record<string, unknown>>;
    }
}

export const backlogAuditMapper = new BacklogAuditMapper();

export function toBacklogAuditDTO(audit: BacklogAuditRecord): BacklogAuditDTO {
    return {
        id: audit.id,
        boardId: audit.boardId,
        status: audit.status,
        endReason: audit.endReason,
        branch: audit.branch,
        requestedByLogin: audit.requestedBy.login,
        summary: audit.summary,
        pullRequest: audit.pullRequest,
        pullRequestError: audit.pullRequestError,
        createdAt: audit.createdAt,
        startedAt: audit.startedAt,
        finishedAt: audit.finishedAt,
    };
}
