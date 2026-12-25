import type {
    AttachmentType,
    BranchChangedFile,
    BranchChangesSummary,
    CardBlocker,
    CardDiscard,
    CardLane,
    CardOrigin,
    CardPendingAsk,
    CardPullRequest,
    CardReopenTarget,
    CardStageResult,
    CardState,
    DeliveryRevert,
    PullRequestChecksSummary,
    PullRequestPreview,
    PullRequestReviewState,
    RequestSplitOrigin,
    SplitPartStatus,
} from "@repo/kanban-contract";
import type { BacklogSuspectDTO } from "./backlogAudit";
import type { BoardDispatchPauseDTO } from "./board";
import type {
    CardActiveRunDTO,
    CardLastRunDTO,
    CardLiveActivityDTO,
    RunDTO,
} from "./run";

export type CardStageResultDTO = CardStageResult;

export type {
    AttachmentType,
    CardBlocker,
    CardOrigin,
} from "@repo/kanban-contract";
export type { SpecFrontmatterError } from "@repo/kanban-contract/spec-frontmatter";

/** `ref: null` reads the spec on the base branch; a draft points to the card branch. */
export type CardSpecDTO = {
    path: string;
    sha: string;
    status: string;
    ref: string | null;
    dependsOn: string[];
    contendsOn: string[];
};

export type CardAttachmentDTO = {
    id: string;
    name: string;
    contentType: AttachmentType;
    size: number;
};

/** What a person wrote on the board to start a spec draft. */
export type CardRequestDTO = {
    text: string;
    attachments: CardAttachmentDTO[];
    requestedBy: { userId: string; login: string };
    requestedAt: string;
    /** Set when the draft came from an accepted discovery proposal. */
    proposal: {
        discoveryId: string;
        proposalId: string;
        refine: boolean;
    } | null;
    /** Set when the draft came from a suggestion in another card's stage report. */
    followup: { cardSlug: string; cardTitle: string; eventId: string } | null;
    /** Set when the draft is one part of a split request. */
    split?: RequestSplitOrigin | null;
};

export type CardSplitDTO = {
    runId: string;
    /** `request` is `null` once decided: the text lives on the card the part became. */
    parts: {
        slug: string;
        title: string;
        summary: string;
        request: string | null;
        dependsOn: string[];
        status: SplitPartStatus;
        draftSlug: string | null;
    }[];
    decidedAt: string | null;
    decidedBy: { login: string } | null;
};

export type CreateSplitDraftsRequest = { runId: string; slugs: string[] };

/** `notQueued`: drafts created whose writing did not enter the queue. */
export type SplitDraftsResultDTO = {
    card: CardDTO;
    drafts: CardDTO[];
    notQueued: number;
};

/** `sha` is the spec version the person approved; empty for approvals saved before it was recorded. */
export type CardSpecApprovalDTO = {
    userId: string;
    login: string;
    at: string;
    sha: string;
};

/** The card's pull request as the screen sees it; who runs the comment command stays in the API. */
export type CardPullRequestDTO = Omit<
    CardPullRequest,
    | "dispatchAs"
    | "commentRunsAt"
    | "unhandledCommentAt"
    | "nodeId"
    | "conflictRunsAt"
    | "checksRunsAt"
    | "previews"
> & {
    checksSummary: PullRequestChecksSummary;
    reviewsSummary: PullRequestReviewState | null;
    /** A comment arrived and waits for the comment command to run. */
    pendingComment: boolean;
    /** Deploy previews of the current head, one per environment. */
    previews: PullRequestPreview[];
};

/** Who asked the card to start on its own once its dependencies are delivered. */
export type CardStartOnReleaseDTO = {
    userId: string;
    login: string;
    at: string;
};

/** The revert of the card's delivery; who runs what stays in the API. */
export type CardDeliveryRevertDTO = Omit<
    DeliveryRevert,
    "requestedBy" | "pullRequest"
> & {
    requestedBy: { login: string };
    pullRequest: CardPullRequestDTO | null;
};

/** `reason` goes to the body of the revert pull request. */
export type RevertDeliveryRequest = { reason?: string };

/** The first picture a stage uploaded to the card (cards covered before that rule keep the newest); `url` is a short-lived link. */
export type CardCoverImageDTO = {
    eventId: string;
    label: string | null;
    url: string;
};

/** The last attempt to open the pull request failed; `code` is an API error code. */
export type CardPullRequestErrorDTO = { code: string; at: string };

export type CardDTO = {
    id: string;
    boardId: string;
    slug: string;
    title: string;
    spec: CardSpecDTO;
    /** The spec has the board's ready status and is still in the backlog. */
    ready: boolean;
    /** The spec is no longer in the backlog (spec folders or index); the card is kept. */
    orphan: boolean;
    /** The sync put the card in Done because its spec already had the delivered status. */
    doneBySync: boolean;
    lane: CardLane;
    /** Why and by whom the card was discarded, while it is discarded or being recorded; `null` otherwise. */
    discard: CardDiscard | null;
    /** `board` for a card born as a spec draft on the board. */
    origin: CardOrigin;
    request: CardRequestDTO | null;
    /** The parts the last writing round proposed and what a person decided. */
    split?: CardSplitDTO | null;
    specApproval: CardSpecApprovalDTO | null;
    /** What keeps the spec out of the Tasks queue, from the last sync; empty when nothing does. */
    blockers: CardBlocker[];
    /** Set when `lane` is `"stage"`, and `"spec"` while the card is a draft. */
    stageKey: string | null;
    state: CardState;
    /** Questions of a stage waiting for an answer; the screen shows `waiting_input` while set. */
    pendingAsk: CardPendingAsk | null;
    reworkLoops: number;
    /** Automatic runs the current stage got after failing; 0 when it did not fail. */
    retries: number;
    /** Position in Tasks, 0 on top. */
    order: number;
    branch: string | null;
    /** The queued or running run; a card holds at most one. */
    activeRunId: string | null;
    /** What the active run is doing; absent or `null` without one, or on a card written before it existed. */
    activeRun?: CardActiveRunDTO | null;
    /** The last action of the running stage. The API sends it in `CardListMeta.liveActivity`; the app copies it here. */
    liveActivity?: CardLiveActivityDTO | null;
    lastRun: CardLastRunDTO | null;
    /** The last result each stage reported, oldest first; absent on a card written before results existed. */
    stageResults?: CardStageResultDTO[];
    pullRequest: CardPullRequestDTO | null;
    pullRequestError: CardPullRequestErrorDTO | null;
    /** Absent or `null` while nobody asked to revert the delivery. */
    deliveryRevert?: CardDeliveryRevertDTO | null;
    /** Last time the pull request was checked on GitHub and the card showed it; `null` before the first. */
    pullRequestSyncedAt: string | null;
    /** The cycle the card runs in; `null` outside a cycle. */
    cycleId: string | null;
    /** Absent or `null` while the card has no picture, or when its link could not be signed. */
    coverImage?: CardCoverImageDTO | null;
    /** Absent or `null` while nobody asked the card to start on release. */
    startOnRelease?: CardStartOnReleaseDTO | null;
    movedAt: string | null;
    syncedAt: string;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

/** `expectedHeadSha` is the head the person saw; the API refuses if the branch moved since. */
export type PullRequestActionRequest = { expectedHeadSha: string };

/** What the app knows of the board's cards; sent back to read only what changed since. */
export type CardListCursor = { revision: number | null; since: string };

export type CardListMeta = {
    /** `null` while the board has no revision yet: the app keeps asking for the whole list. */
    revision: number | null;
    /** Server time of the read; goes back as `since` on the next one. */
    at: string;
    /** `unchanged` sends no card, `changes` only the changed ones, `full` every live card. */
    mode: "full" | "changes" | "unchanged";
    /** Cards deleted since the cursor, sent only in `changes`. */
    removedSlugs: string[];
    /** The board's pause as of this read, so an open board learns about it while it polls. */
    dispatchPause: BoardDispatchPauseDTO | null;
    /** One per running card run with an action; `null` or absent when the runs were not read. */
    liveActivity?: CardLiveActivityDTO[] | null;
};

export type CardBranchChangedFileDTO = BranchChangedFile & {
    url: string;
    /** The file governs what the agent or the CI runs. */
    sensitive: boolean;
};

/** `missing`: the branch is not on GitHub and there is no pull request to read. */
export type CardBranchChangesDTO =
    | { status: "missing"; base: string; branch: string | null }
    | (Omit<BranchChangesSummary, "files"> & {
          status: "ready";
          /** The pull request files tab, or the comparison while there is none. */
          url: string;
          files: CardBranchChangedFileDTO[];
      });

export type CardChangesDTO = { cards: CardDTO[]; meta: CardListMeta };

/** `card: null` when the board revision is the one the app already has. */
export type CardIfChangedDTO = {
    card: CardDTO | null;
    revision: number | null;
};

export type CardSyncSkipReason =
    | "not_found"
    | "slug_invalid"
    | "slug_duplicated"
    | "limit";

export type CardSyncSkipDTO = { path: string; reason: CardSyncSkipReason };

export type BoardBacklogSyncDTO = {
    indexPath: string;
    indexSha: string;
    ref: string;
    syncedAt: string;
    /** Specs found in the backlog on the last sync, ready or not. */
    specCount: number;
    /** Backlog files that did not become a card, at most 200. */
    skipped: CardSyncSkipDTO[];
    skippedTotal: number;
    /** Specs that look delivered and not archived, at most 50; `[]` on a sync older than this list. */
    suspects: BacklogSuspectDTO[];
    suspectTotal: number;
};

export type CardSyncResultDTO = {
    created: number;
    updated: number;
    orphaned: number;
    unchanged: number;
    skipped: CardSyncSkipDTO[];
    cards: CardDTO[];
    backlogSync: BoardBacklogSyncDTO;
};

export type ReorderCardsRequest = { slugs: string[] };

export type DiscardCardRequest = { reason: string };

/** `target` defaults to the stage the card left; it falls back to Tasks when that stage is gone. */
export type ReopenCardRequest = { target?: CardReopenTarget };

/** Entering a stage column triggers the stage instead (`TriggerStageRequest`). */
export type MoveCardRequest = { lane: "tasks" } | { lane: "done" };

/** `content: null` when the file is no longer in the repository. */
export type CardSpecContentDTO = {
    path: string;
    ref: string;
    sha: string | null;
    /** Markdown of the spec without its frontmatter block; `null` when the file is gone. */
    content: string | null;
};

export type UploadedAttachmentDTO = {
    path: string;
    name: string;
    contentType: AttachmentType;
    size: number;
};

export type CreateSpecDraftRequest = {
    text: string;
    attachments: { path: string; name: string }[];
};

/** `run: null` when the card was created but the writing could not be queued. */
export type CreateSpecDraftResultDTO = { card: CardDTO; run: RunDTO | null };
