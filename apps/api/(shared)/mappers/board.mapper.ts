import {
    type BoardColumnColors,
    type BoardConfig,
    type BoardFlowOverrides,
    boardColumns,
    CYCLE_SCHEDULE_OUTCOMES,
    type CycleScheduleOutcome,
    columnColorSchema,
    cycleScheduleInputSchema,
    MAX_STAGE_RETRIES,
    nextScheduleSlot,
    parseBoardConfig,
    resolveFlowSettings,
} from "@repo/kanban-contract";
import type {
    BacklogSuspectDTO,
    BoardBacklogSyncDTO,
    BoardConfigSourceDTO,
    BoardDiscoverySettingsDTO,
    BoardDispatchPauseDTO,
    BoardDTO,
    BoardRepositoryDTO,
    BoardStageSettingsDTO,
    CardSyncSkipDTO,
    CardSyncSkipReason,
    CycleScheduleDTO,
    CycleScheduleLastRunDTO,
} from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";

export type BoardFirestoreRow = Record<string, unknown> & { id: string };

/** What the API writes: the read instant is a `Date`, stored as a Firestore timestamp. */
export type BoardRecordInput = Omit<
    BoardDTO,
    | "id"
    | "createdAt"
    | "updatedAt"
    | "deletedAt"
    | "configSource"
    | "backlogSync"
    | "stageSettings"
    | "columnColors"
    | "discoverySettings"
    | "flowSettings"
    | "dispatchPause"
    | "cycleSchedule"
> & {
    configSource: Omit<BoardConfigSourceDTO, "readAt"> & { readAt: Date };
};

export type BoardBacklogSyncInput = Omit<BoardBacklogSyncDTO, "syncedAt"> & {
    syncedAt: Date;
};

/**
 * Counters the API keeps on the board document and never shows: `revision` moves on every
 * write to one of its cards or cycles, `activeRunCount` follows its live runs. `null` on a
 * board written before they existed.
 */
export type BoardSyncState = {
    revision: number | null;
    activeRunCount: number | null;
    /** Last pull request check of the board; `null` before the first one. */
    pullRequestCheckedAt: Date | null;
    /** Last time the board's clock moved; `null` before the first one. */
    clockMovedAt: Date | null;
    /** Deliveries whose dependents still have to be released; `null` when there are none. */
    releaseQueue: ReleaseQueue | null;
};

/** For a caller that did not read the counters: the runs are queried and the count is written back. */
export const UNREAD_BOARD_SYNC: BoardSyncState = {
    revision: null,
    activeRunCount: null,
    pullRequestCheckedAt: null,
    clockMovedAt: null,
    releaseQueue: null,
};

export type ReleaseQueue = {
    slugs: string[];
    attempts: number;
    leaseUntil: Date | null;
    nextAttemptAt: Date | null;
};

export const RELEASE_MAX_ATTEMPTS = 4;

const instantOrNull = (value: unknown): Date | null =>
    value == null ? null : new Date(normalizeFirestoreInstant(value));

export function toReleaseQueue(value: unknown): ReleaseQueue | null {
    const queue = asRecord(value);
    const slugs = Array.isArray(queue.slugs)
        ? queue.slugs.filter(
              (slug): slug is string => typeof slug === "string" && slug !== ""
          )
        : [];
    if (slugs.length === 0) {
        return null;
    }
    return {
        slugs,
        attempts: asCounter(queue.attempts) ?? 0,
        leaseUntil: instantOrNull(queue.leaseUntil),
        nextAttemptAt: instantOrNull(queue.nextAttemptAt),
    };
}

/** Nobody holds the queue and its wait is over. */
export const isReleaseDue = (queue: ReleaseQueue | null, now: Date): boolean =>
    queue != null &&
    (queue.leaseUntil === null || queue.leaseUntil <= now) &&
    (queue.nextAttemptAt === null || queue.nextAttemptAt <= now);

const asCounter = (value: unknown): number | null =>
    typeof value === "number" && Number.isInteger(value) && value >= 0
        ? value
        : null;

export const toBoardSyncState = (
    row: Record<string, unknown>
): BoardSyncState => ({
    revision: asCounter(row.revision),
    activeRunCount: asCounter(row.activeRunCount),
    pullRequestCheckedAt: instantOrNull(row.pullRequestCheckedAt),
    clockMovedAt: instantOrNull(row.clockMovedAt),
    releaseQueue: toReleaseQueue(row.releaseQueue),
});

const PERSISTED_KEYS = [
    "ownerUserId",
    "ownerGithubId",
    "name",
    "repository",
    "config",
    "configSource",
    "kitVersion",
] as const;

const toKitVersion = (value: unknown): number | null =>
    typeof value === "number" && Number.isInteger(value) && value >= 1
        ? value
        : null;

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

/**
 * Firestore refuses `undefined` anywhere in a document, and an optional key of the board
 * config (`agent`, `onRework`, ...) can arrive set to `undefined` instead of absent.
 */
export function withoutUndefined<T>(value: T): T {
    if (Array.isArray(value)) {
        return value.map((item) => withoutUndefined(item)) as T;
    }
    if (value === null || typeof value !== "object" || value instanceof Date) {
        return value;
    }
    const out: Record<string, unknown> = {};
    for (const [key, item] of Object.entries(value)) {
        if (item !== undefined) {
            out[key] = withoutUndefined(item);
        }
    }
    return out as T;
}

/**
 * The stored config is the one parsed at import or at the last reload, so a board read
 * after the schema gained a field (`specAuthoring`, `stages[].runners`, ...) lacks it.
 * Parsing again fills those defaults; a config the current rules refuse stays as stored.
 */
function toBoardConfig(value: unknown): BoardConfig {
    const parsed = parseBoardConfig(value);
    return parsed.success ? parsed.data : (value as BoardConfig);
}

const SYNC_SKIP_REASONS: readonly CardSyncSkipReason[] = [
    "not_found",
    "slug_invalid",
    "slug_duplicated",
    "limit",
];

function toSyncSkipped(value: unknown): CardSyncSkipDTO[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.flatMap((item) => {
        const skip = asRecord(item);
        const reason = SYNC_SKIP_REASONS.find(
            (candidate) => candidate === skip.reason
        );
        return typeof skip.path === "string" && reason
            ? [{ path: skip.path, reason }]
            : [];
    });
}

function toBacklogSuspects(value: unknown): BacklogSuspectDTO[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.flatMap((item) => {
        const suspect = asRecord(item);
        if (typeof suspect.slug !== "string") {
            return [];
        }
        const blocking = Array.isArray(suspect.blocking)
            ? suspect.blocking.flatMap((card) => {
                  const blocked = asRecord(card);
                  return typeof blocked.slug === "string"
                      ? [
                            {
                                slug: blocked.slug,
                                title: String(blocked.title ?? blocked.slug),
                            },
                        ]
                      : [];
              })
            : [];
        return [
            {
                slug: suspect.slug,
                title: String(suspect.title ?? suspect.slug),
                status: String(suspect.status ?? ""),
                pullRequestNumber:
                    typeof suspect.pullRequestNumber === "number"
                        ? suspect.pullRequestNumber
                        : null,
                blocking,
                blockingTotal:
                    typeof suspect.blockingTotal === "number"
                        ? suspect.blockingTotal
                        : blocking.length,
            },
        ];
    });
}

function toBacklogSync(value: unknown): BoardBacklogSyncDTO | null {
    if (value === null || typeof value !== "object") {
        return null;
    }
    const sync = value as Record<string, unknown>;
    return {
        indexPath: String(sync.indexPath ?? ""),
        indexSha: String(sync.indexSha ?? ""),
        ref: String(sync.ref ?? ""),
        syncedAt: normalizeFirestoreInstant(sync.syncedAt),
        specCount: typeof sync.specCount === "number" ? sync.specCount : 0,
        skipped: toSyncSkipped(sync.skipped),
        skippedTotal:
            typeof sync.skippedTotal === "number" ? sync.skippedTotal : 0,
        suspects: toBacklogSuspects(sync.suspects),
        suspectTotal:
            typeof sync.suspectTotal === "number" ? sync.suspectTotal : 0,
    };
}

const MIN_WIP_LIMIT = 1;

/** Only the columns `board.yml` still declares, and only colors the palette knows. */
export function toColumnColors(
    value: unknown,
    config: BoardConfig | undefined
): BoardColumnColors {
    const stored = asRecord(value);
    const colors: BoardColumnColors = {};
    if (!config) {
        return colors;
    }
    for (const column of boardColumns(config)) {
        const parsed = columnColorSchema.safeParse(stored[column.id]);
        if (parsed.success) {
            colors[column.id] = parsed.data;
        }
    }
    return colors;
}

/**
 * Only the stages `board.yml` still declares, and the approval gate only where the stage
 * lets the board choose: `required` always asks and `none` never does.
 */
export function toStageSettings(
    value: unknown,
    config: BoardConfig | undefined
): BoardStageSettingsDTO {
    const stored = asRecord(value);
    const settings: BoardStageSettingsDTO = {};
    for (const stage of config?.stages ?? []) {
        if (!(stage.key in stored)) {
            continue;
        }
        const entry = asRecord(stored[stage.key]);
        const wipLimit =
            typeof entry.wipLimit === "number" &&
            Number.isInteger(entry.wipLimit) &&
            entry.wipLimit >= MIN_WIP_LIMIT
                ? entry.wipLimit
                : null;
        settings[stage.key] = {
            wipLimit,
            approvalGate:
                stage.approval === "optional" && entry.approvalGate === true,
        };
    }
    return settings;
}

/** Web search is on until the owner turns it off; a board written before the setting has it on. */
export function toDiscoverySettings(value: unknown): BoardDiscoverySettingsDTO {
    return { webSearch: asRecord(value).webSearch !== false };
}

/** A stored value outside what the schema accepts reads as no override. */
export function toFlowOverrides(value: unknown): BoardFlowOverrides {
    const stored = asRecord(value);
    const retries = stored.maxStageRetries;
    return {
        maxStageRetries:
            typeof retries === "number" &&
            Number.isInteger(retries) &&
            retries >= 0 &&
            retries <= MAX_STAGE_RETRIES
                ? retries
                : null,
        autoResolveConflicts:
            typeof stored.autoResolveConflicts === "boolean"
                ? stored.autoResolveConflicts
                : null,
    };
}

/** Missing or malformed reads as not paused, so a board written before the pause dispatches as usual. */
export function toDispatchPause(value: unknown): BoardDispatchPauseDTO | null {
    if (value === null || typeof value !== "object") {
        return null;
    }
    const stored = value as Record<string, unknown>;
    const by = asRecord(stored.pausedBy);
    if (
        stored.pausedAt == null ||
        typeof by.userId !== "string" ||
        typeof by.login !== "string"
    ) {
        return null;
    }
    return {
        pausedAt: normalizeFirestoreInstant(stored.pausedAt),
        pausedBy: { userId: by.userId, login: by.login },
    };
}

export type CycleScheduleOwner = {
    userId: string;
    login: string;
    githubId: string;
};

export function toCycleScheduleOwner(
    value: unknown
): CycleScheduleOwner | null {
    const owner = asRecord(value);
    return typeof owner.userId === "string" &&
        typeof owner.login === "string" &&
        typeof owner.githubId === "string"
        ? {
              userId: owner.userId,
              login: owner.login,
              githubId: owner.githubId,
          }
        : null;
}

function toCycleScheduleLastRun(
    value: unknown
): CycleScheduleLastRunDTO | null {
    const stored = asRecord(value);
    const outcome = CYCLE_SCHEDULE_OUTCOMES.find(
        (candidate: CycleScheduleOutcome) => candidate === stored.outcome
    );
    if (outcome === undefined || stored.slot == null) {
        return null;
    }
    return {
        slot: normalizeFirestoreInstant(stored.slot),
        outcome,
        code: typeof stored.code === "string" ? stored.code : null,
        cycleId: typeof stored.cycleId === "string" ? stored.cycleId : null,
        at: normalizeFirestoreInstant(stored.at ?? stored.slot),
    };
}

/** Missing or malformed reads as no schedule, so a board written before the feature has it off. */
export function toCycleSchedule(
    value: unknown,
    now: Date
): CycleScheduleDTO | null {
    const stored = asRecord(value);
    const input = cycleScheduleInputSchema.safeParse({
        enabled: stored.enabled,
        time: stored.time,
        days: stored.days,
        specCount: stored.specCount,
        timeZone: stored.timeZone,
        options: stored.options,
    });
    if (!input.success || stored.armedAt == null) {
        return null;
    }
    const owner = toCycleScheduleOwner(stored.owner);
    return {
        ...input.data,
        ownerUserId: owner?.userId ?? null,
        ownerLogin: owner?.login ?? null,
        armedAt: normalizeFirestoreInstant(stored.armedAt),
        disabledReason:
            stored.disabledReason === "owner_lost" ? "owner_lost" : null,
        lastRun: toCycleScheduleLastRun(stored.lastRun),
        nextRunAt: input.data.enabled
            ? (nextScheduleSlot(input.data, now)?.toISOString() ?? null)
            : null,
        updatedAt: normalizeFirestoreInstant(
            stored.updatedAt ?? stored.armedAt
        ),
    };
}

class BoardMapper extends Mapper<BoardFirestoreRow, BoardDTO> {
    toDTO(row: BoardFirestoreRow): BoardDTO {
        const { id, ...record } = row;
        const repository = asRecord(record.repository);
        const source = asRecord(record.configSource);
        const config = toBoardConfig(record.config);

        return {
            id,
            ownerUserId: String(record.ownerUserId ?? ""),
            ownerGithubId: String(record.ownerGithubId ?? ""),
            name: String(record.name ?? ""),
            repository: {
                installationId: Number(repository.installationId ?? 0),
                owner: String(repository.owner ?? ""),
                name: String(repository.name ?? ""),
                fullName: String(repository.fullName ?? ""),
                defaultBranch: String(repository.defaultBranch ?? ""),
                private: Boolean(repository.private ?? false),
            } satisfies BoardRepositoryDTO,
            config,
            configSource: {
                path: String(source.path ?? ""),
                ref: String(source.ref ?? ""),
                sha: String(source.sha ?? ""),
                readAt: normalizeFirestoreInstant(source.readAt),
            },
            kitVersion: toKitVersion(record.kitVersion),
            backlogSync: toBacklogSync(record.backlogSync),
            stageSettings: toStageSettings(record.stageSettings, config),
            columnColors: toColumnColors(record.columnColors, config),
            discoverySettings: toDiscoverySettings(record.discoverySettings),
            flowSettings: resolveFlowSettings(
                config,
                toFlowOverrides(record.flowSettings)
            ),
            dispatchPause: toDispatchPause(record.dispatchPause),
            cycleSchedule: toCycleSchedule(record.cycleSchedule, new Date()),
            createdAt: normalizeFirestoreInstant(record.createdAt),
            updatedAt: normalizeFirestoreInstant(record.updatedAt),
            deletedAt:
                record.deletedAt == null
                    ? null
                    : normalizeFirestoreInstant(record.deletedAt),
        };
    }

    toPersistence(
        input: AllOptional<BoardDTO> | Partial<BoardRecordInput>
    ): AllOptional<Record<string, unknown>> {
        const source = input as Record<string, unknown>;
        const out: Record<string, unknown> = {};
        for (const key of PERSISTED_KEYS) {
            if (source[key] !== undefined) {
                out[key] = withoutUndefined(source[key]);
            }
        }
        return out as AllOptional<Record<string, unknown>>;
    }
}

export const boardMapper = new BoardMapper();
