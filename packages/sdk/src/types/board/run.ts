import type {
    AttachmentLink,
    BoardColumnColors,
    CardActiveRun,
    CardLastRun,
    CardLiveActivity,
    RequestedExecutor,
    RunEndReason,
    RunModelChoice,
    RunRestartReason,
    RunSessionEvent,
    RunStatus,
    RunTrigger,
    StageConfig,
    StageExecutorKind,
    StageOutcome,
} from "@repo/kanban-contract";
import type { CardDTO } from "./card";

export type CardLastRunDTO = CardLastRun;
export type CardActiveRunDTO = CardActiveRun;
export type CardLiveActivityDTO = CardLiveActivity;

export type RunDTO = {
    id: string;
    boardId: string;
    cardId: string;
    stageKey: string;
    command: string;
    model: StageConfig["model"];
    effort: StageConfig["effort"];
    maxTurns: number;
    branch: string;
    trigger: RunTrigger;
    triggeredByLogin: string;
    cycleId: string | null;
    /** `null` while the run waits in the queue; set when an executor takes it. */
    executor: StageExecutorKind | null;
    /** What the person who triggered asked for; `executor` says who ran it. */
    requestedExecutor: RequestedExecutor;
    /** What the person chose when it differs from the stage; `null` when the run uses the stage's model and effort. */
    modelOverride: RunModelChoice | null;
    status: RunStatus;
    outcome: StageOutcome | null;
    endReason: RunEndReason | null;
    queuedAt: string;
    startedAt: string | null;
    deadlineAt: string | null;
    finishedAt: string | null;
    /** Whether the runner opened the session in the Claude Code sandbox; `null` when it did not say. */
    sandboxed: boolean | null;
};

export type TriggerStageRequest = {
    stageKey: string;
    feedback?: string;
    feedbackAttachments?: AttachmentLink[];
    requestedExecutor?: RequestedExecutor;
    model?: RunModelChoice["model"];
    effort?: RunModelChoice["effort"];
};
export type TriggerStageResultDTO = { card: CardDTO; run: RunDTO };

/** `wipLimit: null` runs every card of the stage at once. */
export type BoardStageSettingDTO = {
    wipLimit: number | null;
    approvalGate: boolean;
};
export type BoardStageSettingsDTO = Record<string, BoardStageSettingDTO>;
export type BoardColumnColorsDTO = BoardColumnColors;
/** `colors` absent keeps the stored colors; present replaces the whole map. */
export type UpdateBoardStageSettingsRequest = {
    stages: BoardStageSettingsDTO;
    colors?: BoardColumnColorsDTO;
};

export type RunSessionEventDTO = RunSessionEvent;

export type CardRunDTO = {
    id: string;
    stageKey: string;
    command: string;
    trigger: RunTrigger;
    /** 1 on the first run of a stage; each `retry` run adds one. */
    attempt: number;
    executor: StageExecutorKind | null;
    requestedExecutor: RequestedExecutor;
    /** What the person chose when it differs from the stage; `null` when the run uses the stage's model and effort. */
    modelOverride: RunModelChoice | null;
    status: RunStatus;
    outcome: StageOutcome | null;
    endReason: RunEndReason | null;
    /** The error Claude Code reported when the session broke; `null` otherwise. */
    cliError: string | null;
    runnerName: string | null;
    runnerShortId: string | null;
    queuedAt: string;
    startedAt: string | null;
    finishedAt: string | null;
    /** `null` until the run finishes. */
    durationMs: number | null;
    turns: number | null;
    /** Calls the permission policy refused in this run; 0 for cloud runs and runs older than the count. */
    permissionDenials: number;
    /** Set on a run the board resumed by itself: it continued the session or started over, and why. */
    resume?: "continued" | RunRestartReason | null;
};

export type RunSessionDTO = {
    runId: string;
    /** `false` when no session document exists for the run. */
    recorded: boolean;
    events: RunSessionEventDTO[];
    truncated: boolean;
    droppedCount: number;
    /** The runner already sent the end of the run. */
    closed: boolean;
    expiresAt: string | null;
};
