import type {
    BacklogAuditStatus,
    BacklogSuspect,
    PullRequestState,
    RunEndReason,
} from "@repo/kanban-contract";

export type BacklogSuspectDTO = BacklogSuspect;

export type BacklogAuditPullRequestDTO = {
    number: number;
    url: string;
    state: PullRequestState;
    openedByBoard: boolean;
};

export type BacklogAuditDTO = {
    id: string;
    boardId: string;
    status: BacklogAuditStatus;
    endReason: RunEndReason | null;
    branch: string;
    requestedByLogin: string;
    /** The audit report as the agent wrote it; `null` until the run ends or when it ended without one. */
    summary: string | null;
    pullRequest: BacklogAuditPullRequestDTO | null;
    pullRequestError: string | null;
    createdAt: string;
    startedAt: string | null;
    finishedAt: string | null;
};
