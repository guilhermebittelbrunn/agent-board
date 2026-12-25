import type {
    RunKind,
    RunnerHealth,
    RunnerQueueStatus,
} from "@repo/kanban-contract";

export type RunnerCurrentRunDTO = {
    kind: RunKind;
    boardId: string;
    /** `null` when the board is gone or could not be read. */
    boardName: string | null;
    cardId: string;
    slug: string;
    stageKey: string;
};

/** A local runner of the signed-in person. The token never leaves the API after registration. */
export type RunnerDTO = {
    id: string;
    name: string;
    online: boolean;
    lastSeenAt: string;
    createdAt: string;
    tokenLast4: string;
    /** As the runner reported on its last poll; `null` for a runner older than that report. */
    version: string | null;
    /** The kinds of run it takes; a runner that never said takes only card stages. */
    kinds: RunKind[];
    /** What the runner reported about its machine on its last poll; `null` for a runner older than that report. */
    health: RunnerHealth | null;
    /** How many stages it runs at once, as reported on its last poll; 1 for a runner that never said. */
    slots: number;
    currentRuns: RunnerCurrentRunDTO[];
};

export type RunnerRegistrationDTO = { code: string; expiresAt: string };

export type RunnerQueueItemDTO = {
    runId: string;
    kind: RunKind;
    boardId: string;
    /** `null` when the board is gone or could not be read. */
    boardName: string | null;
    cardId: string;
    slug: string;
    discoveryId: string | null;
    auditId: string | null;
    stageKey: string;
    status: RunnerQueueStatus;
    /** Instant the run may be claimed again: retry time or end of the Claude usage hold. */
    resumesAt: string | null;
    /** Name of the only runner that may take it (a continuation), else `null`. */
    pinnedRunnerName: string | null;
};

export type RunnerQueueDTO = {
    /** Waiting for a runner, in claim order; position = index + 1. */
    waiting: RunnerQueueItemDTO[];
    /** Held by a column WIP limit; read only, no position. */
    held: RunnerQueueItemDTO[];
};

export type ReorderRunnerQueueRequest = { runIds: string[] };
