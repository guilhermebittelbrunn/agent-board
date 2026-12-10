import type {
    BoardConfig,
    BoardConfigIssue,
    BoardDispatchPause,
    BoardFlowSettings,
    BoardFlowSettingsInput,
    BoardStagesDiff,
    CycleScheduleInput,
    CycleScheduleOutcome,
    GithubRepoRole,
} from "@repo/kanban-contract";
import type { BoardBacklogSyncDTO } from "./card";
import type { BoardDiscoverySettingsDTO } from "./discovery";
import type { BoardViewDTO } from "./member";
import type { BoardColumnColorsDTO, BoardStageSettingsDTO } from "./run";

export type BoardRepositoryDTO = {
    installationId: number;
    owner: string;
    name: string;
    fullName: string;
    defaultBranch: string;
    private: boolean;
};

export type BoardConfigSourceDTO = {
    path: string;
    ref: string;
    sha: string;
    readAt: string;
};

export type BoardDTO = {
    id: string;
    ownerUserId: string;
    ownerGithubId: string;
    name: string;
    repository: BoardRepositoryDTO;
    config: BoardConfig;
    configSource: BoardConfigSourceDTO;
    /** Kit version read from `.kanban/kit-version` on the default branch; `null` when the file is missing or invalid. */
    kitVersion: number | null;
    /** `null` until the backlog is synced for the first time. */
    backlogSync: BoardBacklogSyncDTO | null;
    /** The board's own choices per stage key; a stage without an entry has no limit nor gate. */
    stageSettings: BoardStageSettingsDTO;
    /** Color per column id (`drafts`, `tasks`, `done`, `stage:<key>`); a column without an entry takes the palette color of its position. */
    columnColors: BoardColumnColorsDTO;
    /** Whether a discovery may search the web; on until the owner turns it off. */
    discoverySettings: BoardDiscoverySettingsDTO;
    /** Retries and automatic conflict resolution in effect, and whether each comes from board.yml or the board. */
    flowSettings: BoardFlowSettingsDTO;
    /** `null` while the board dispatches; set while every new run waits in the queue. */
    dispatchPause: BoardDispatchPauseDTO | null;
    /** `null` until someone saves a schedule. */
    cycleSchedule: CycleScheduleDTO | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

export type CycleScheduleLastRunDTO = {
    /** The scheduled instant the run answers to. */
    slot: string;
    outcome: CycleScheduleOutcome;
    /** The API error code that kept the cycle from starting, on `refused`. */
    code: string | null;
    cycleId: string | null;
    at: string;
};

export type CycleScheduleDTO = CycleScheduleInput & {
    ownerUserId: string | null;
    ownerLogin: string | null;
    armedAt: string;
    disabledReason: "owner_lost" | null;
    lastRun: CycleScheduleLastRunDTO | null;
    /** Computed on read; `null` while the schedule is off. */
    nextRunAt: string | null;
    updatedAt: string;
};

export type UpdateBoardCycleScheduleRequest = CycleScheduleInput;

export type BoardDispatchPauseDTO = BoardDispatchPause;
export type PauseBoardDispatchesRequest = { stopRuns: boolean };

export type BoardFlowSettingsDTO = BoardFlowSettings;
/** `null` on a key clears the board's choice and board.yml applies again. */
export type UpdateBoardFlowSettingsRequest = BoardFlowSettingsInput;

/** `"taken"`: the repository already has a board that belongs to someone else. */
export type RepositoryBoardLink = { boardId: string } | "taken" | null;

export type ImportableRepositoryDTO = BoardRepositoryDTO & {
    board: RepositoryBoardLink;
};

export type BoardConfigFileStatus = "valid" | "invalid" | "missing";

/**
 * A stage as written in a file that failed the schema: only the text fields that were
 * strings, so the preview can still draw the column next to its error.
 */
export type BoardRawStageDTO = {
    key: string | null;
    column: string | null;
    command: string | null;
    model: string | null;
    onRework: string | null;
};

export type BoardImportPreviewDTO = {
    repository: BoardRepositoryDTO;
    githubRole: GithubRepoRole;
    board: RepositoryBoardLink;
    status: BoardConfigFileStatus;
    file: { path: string; ref: string; sha: string } | null;
    config: BoardConfig | null;
    rawStages: BoardRawStageDTO[] | null;
    issues: BoardConfigIssue[];
};

export type CreateBoardRequest = { repository: string };

export type BoardReloadOutcome =
    | "unchanged"
    | "updated"
    | "invalid"
    | "missing";

export type BoardReloadResultDTO = {
    outcome: BoardReloadOutcome;
    board: BoardViewDTO;
    changes: BoardStagesDiff | null;
    issues: BoardConfigIssue[];
};
