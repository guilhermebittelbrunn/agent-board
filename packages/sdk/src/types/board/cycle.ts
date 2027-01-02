import type {
    CycleBranch,
    CycleBranchRequest,
    CycleEndReason,
    CycleExecutorPlanEntry,
    CycleIntegration,
    CycleItemStatus,
    CycleMerge,
    CycleOptions,
    CycleOrigin,
    CycleQueueChange,
    CycleQueueEdit,
    CycleStartMode,
    CycleStatus,
    DecisionVerdict,
    ReviewCycleDecisionInput,
    StageDecision,
} from "@repo/kanban-contract";
import type { CardDTO, CardPullRequestDTO } from "./card";
import type { InfraPendingDoneDTO } from "./cardEvent";

export type CycleOptionsDTO = CycleOptions;

export type CycleItemDTO = {
    slug: string;
    title: string;
    status: CycleItemStatus;
    /** The API error code that kept the item from starting, when that happened. */
    code: string | null;
    startedAt: string | null;
    endedAt: string | null;
    /** Files the spec changes, as read when the cycle was created. */
    contendsOn: string[];
    /** Who took the item out of the cycle; `null` for every other status. */
    removedByLogin: string | null;
    /** The fields below only matter in a cycle with its own branch; absent from an older API. */
    dependsOn?: string[];
    merges?: CycleMerge[];
    reverts?: string[];
    integration?: CycleIntegration | null;
    redo?: "working" | "integrating" | null;
};

export type CycleBranchDTO = Pick<
    CycleBranch,
    "name" | "phase" | "error" | "isolatedRevert" | "log"
> & {
    /** A run of the cycle itself is queued or running. */
    working: boolean;
    /** What a person asked for and has not run yet. */
    requested: CycleBranchRequest["kind"] | null;
    pullRequest: CardPullRequestDTO | null;
};

export type CycleDTO = {
    /** `null` when each task keeps its own branch and pull request; absent from an older API. */
    branch?: CycleBranchDTO | null;
    startMode?: CycleStartMode;
    startError?: { code: string; at: string } | null;
    id: string;
    boardId: string;
    status: CycleStatus;
    endReason: CycleEndReason | null;
    origin: CycleOrigin;
    options: CycleOptionsDTO;
    /** Where each stage runs, fixed when the cycle was created; empty on cycles that predate it. */
    executorPlan: CycleExecutorPlanEntry[];
    /** In the order they run; the ones taken out come last. */
    items: CycleItemDTO[];
    startedByLogin: string;
    stoppedByLogin: string | null;
    pausedAt: string | null;
    pausedByLogin: string | null;
    /** `null` while the cycle waits in the queue. */
    startedAt: string | null;
    finishedAt: string | null;
    createdAt: string;
    updatedAt: string;
};

export type CycleDecisionReviewDTO = {
    verdict: DecisionVerdict;
    /** Only on `change`. */
    answer: string | null;
    byLogin: string;
    at: string;
    /** When the card went back to the stage; `null` while the change is pending. */
    appliedAt: string | null;
    /** The error code that kept the change from being applied. */
    applyCode: string | null;
};

export type CycleDecisionDTO = StageDecision & {
    eventId: string;
    index: number;
    slug: string;
    stageKey: string | null;
    at: string;
    review: CycleDecisionReviewDTO | null;
};

export type CycleInfraPendingDTO = {
    eventId: string;
    slug: string;
    stageKey: string | null;
    text: string;
    at: string;
    index: number;
    done: InfraPendingDoneDTO | null;
};

export type CycleActivityDTO = {
    eventId: string;
    slug: string;
    stageKey: string | null;
    type: "update" | "report";
    markdown: string;
    at: string;
};

export type CycleQueueChangeDTO = CycleQueueChange & {
    byLogin: string;
    at: string;
};

export type CycleDetailDTO = {
    cycle: CycleDTO;
    /** The cards of the items, in the cycle's order; a card deleted since is left out. */
    cards: CardDTO[];
    /** Newest first. */
    decisions: CycleDecisionDTO[];
    /** Newest first. */
    infraPending: CycleInfraPendingDTO[];
    /** The latest updates and reports, newest first. */
    activity: CycleActivityDTO[];
    /** The latest changes people made to the queue, oldest first. */
    queueChanges: CycleQueueChangeDTO[];
};

export type CreateCycleRequest = {
    slugs: string[];
    options: CycleOptionsDTO;
};

export type ReviewCycleDecisionRequest = ReviewCycleDecisionInput;

export type EditCycleQueueRequest = CycleQueueEdit;
