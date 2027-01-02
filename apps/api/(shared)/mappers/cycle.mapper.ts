import {
    CYCLE_END_REASONS,
    CYCLE_EXECUTOR_FALLBACKS,
    CYCLE_ITEM_STATUSES,
    CYCLE_ON_FAILURE,
    CYCLE_ORIGINS,
    CYCLE_STATUSES,
    CYCLE_UNTIL,
    type CycleBranch,
    type CycleEndReason,
    type CycleExecutorFallback,
    type CycleExecutorPlanEntry,
    type CycleItemProgress,
    type CycleItemState,
    type CycleItemStatus,
    type CycleOnFailure,
    type CycleOptions,
    type CycleOrigin,
    type CycleQueueChange,
    type CycleStartMode,
    type CycleStatus,
    type CycleUntil,
    REQUESTED_EXECUTORS,
    type RequestedExecutor,
    type RunPerson,
} from "@repo/kanban-contract";
import type { CycleDTO } from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import {
    deliveryRevertDocument,
    pullRequestDocument,
    toDeliveryRevert,
    toPullRequest,
    toPullRequestDTO,
} from "./card.mapper";
import { toCycleBranch, toItemProgress } from "./cycle-branch.mapper";
import Mapper from "./Mapper";
import { toRunPerson } from "./run.mapper";

export const CYCLE_TABLE = "cycle";

export type CycleFirestoreRow = Record<string, unknown> & { id: string };

export type CycleItemRecord = CycleItemState &
    Partial<CycleItemProgress> & {
        cardId: string;
        title: string;
        removedBy: RunPerson | null;
        /** The card's branch, recorded when the task joins a cycle with its own branch. */
        taskBranch?: string | null;
    };

export type CycleQueueChangeRecord = CycleQueueChange & {
    by: RunPerson;
    at: string;
};

/** The stored cycle as the API sees it; `CycleDTO` is what leaves the API. */
export type CycleRecord = {
    id: string;
    boardId: string;
    status: CycleStatus;
    endReason: CycleEndReason | null;
    origin: CycleOrigin;
    options: CycleOptions;
    /** Where each stage runs, fixed at creation; empty on cycles that predate it. */
    executorPlan: CycleExecutorPlanEntry[];
    items: CycleItemRecord[];
    queueChanges: CycleQueueChangeRecord[];
    startedBy: RunPerson;
    stoppedBy: RunPerson | null;
    /** `null` on a cycle whose tasks keep their own branch and pull request. */
    branch?: CycleBranch | null;
    startMode?: CycleStartMode;
    /** Why a queued cycle could not start on its turn. */
    startError?: { code: string; at: string } | null;
    pausedAt: string | null;
    pausedBy: RunPerson | null;
    startedAt: string | null;
    finishedAt: string | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

const PERSISTED_KEYS = [
    "boardId",
    "status",
    "endReason",
    "origin",
    "options",
    "executorPlan",
    "items",
    "queueChanges",
    "startedBy",
    "stoppedBy",
    "pausedAt",
    "pausedBy",
    "startedAt",
    "finishedAt",
    "branch",
    "startMode",
    "startError",
] as const;

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

function oneOf<T extends string>(
    values: readonly T[],
    value: unknown,
    fallback: T
): T {
    return values.includes(value as T) ? (value as T) : fallback;
}

function toOptions(value: unknown): CycleOptions {
    const options = asRecord(value);
    return {
        until: oneOf<CycleUntil>(CYCLE_UNTIL, options.until, "pull_request"),
        concurrency: options.concurrency === 2 ? 2 : 1,
        onFailure: oneOf<CycleOnFailure>(
            CYCLE_ON_FAILURE,
            options.onFailure,
            "skip"
        ),
        requestedExecutor: oneOf<RequestedExecutor>(
            REQUESTED_EXECUTORS,
            options.requestedExecutor,
            "auto"
        ),
    };
}

function toExecutorPlan(value: unknown): CycleExecutorPlanEntry[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.flatMap((raw) => {
        const entry = asRecord(raw);
        const stageKey = textOrNull(entry.stageKey);
        if (
            stageKey === null ||
            !REQUESTED_EXECUTORS.includes(entry.executor as RequestedExecutor)
        ) {
            return [];
        }
        return [
            {
                stageKey,
                executor: entry.executor as RequestedExecutor,
                fallback: CYCLE_EXECUTOR_FALLBACKS.includes(
                    entry.fallback as CycleExecutorFallback
                )
                    ? (entry.fallback as CycleExecutorFallback)
                    : null,
            },
        ];
    });
}

const textList = (value: unknown): string[] =>
    Array.isArray(value)
        ? value.filter(
              (item): item is string => typeof item === "string" && item !== ""
          )
        : [];

function toItem(value: unknown): CycleItemRecord | null {
    const item = asRecord(value);
    const slug = textOrNull(item.slug);
    if (slug === null) {
        return null;
    }
    return {
        slug,
        cardId: String(item.cardId ?? ""),
        title: String(item.title ?? slug),
        status: oneOf<CycleItemStatus>(
            CYCLE_ITEM_STATUSES,
            item.status,
            "pending"
        ),
        code: textOrNull(item.code),
        startedAt: instantOrNull(item.startedAt),
        endedAt: instantOrNull(item.endedAt),
        contendsOn: textList(item.contendsOn),
        removedBy: toRunPerson(item.removedBy),
        ...toItemProgress(item),
    };
}

function toQueueChange(value: unknown): CycleQueueChangeRecord | null {
    const change = asRecord(value);
    const slug = textOrNull(change.slug);
    const by = toRunPerson(change.by);
    const at = instantOrNull(change.at);
    if (slug === null || by === null || at === null) {
        return null;
    }
    if (change.kind === "remove") {
        return { kind: "remove", slug, by, at };
    }
    const { from, to } = change;
    return change.kind === "move" &&
        typeof from === "number" &&
        typeof to === "number"
        ? { kind: "move", slug, from, to, by, at }
        : null;
}

function toStartError(value: unknown): CycleRecord["startError"] {
    const error = asRecord(value);
    const code = textOrNull(error.code);
    return code === null ? null : { code, at: instantOrNull(error.at) ?? "" };
}

const toDate = (iso: string | null): Date | null =>
    iso === null ? null : new Date(iso);

/** The stored shape of the items: every instant as a `Date`, kept as a `Timestamp`. */
export const cycleItemsDocument = (items: CycleItemRecord[]) =>
    items.map((item) => ({
        ...item,
        startedAt: toDate(item.startedAt),
        endedAt: toDate(item.endedAt),
        ...(item.integration
            ? {
                  integration: {
                      ...item.integration,
                      queuedAt: toDate(item.integration.queuedAt || null),
                  },
              }
            : {}),
    }));

/** The stored shape of `branch`, with every instant as a `Date`. */
export const cycleBranchDocument = (branch: CycleBranch) => ({
    ...branch,
    request: branch.request && {
        ...branch.request,
        at: new Date(branch.request.at),
    },
    pullRequest: branch.pullRequest && pullRequestDocument(branch.pullRequest),
    error: branch.error && { ...branch.error, at: new Date(branch.error.at) },
    revert: branch.revert && deliveryRevertDocument(branch.revert),
    log: branch.log.map((entry) => ({ ...entry, at: new Date(entry.at) })),
});

export const cycleQueueChangesDocument = (changes: CycleQueueChangeRecord[]) =>
    changes.map((change) => ({ ...change, at: new Date(change.at) }));

class CycleMapper extends Mapper<CycleFirestoreRow, CycleRecord> {
    toDTO(row: CycleFirestoreRow): CycleRecord {
        const { id, ...record } = row;
        return {
            id,
            boardId: String(record.boardId ?? ""),
            status: oneOf(CYCLE_STATUSES, record.status, "finished"),
            endReason: CYCLE_END_REASONS.includes(
                record.endReason as CycleEndReason
            )
                ? (record.endReason as CycleEndReason)
                : null,
            origin: oneOf(CYCLE_ORIGINS, record.origin, "manual"),
            options: toOptions(record.options),
            executorPlan: toExecutorPlan(record.executorPlan),
            items: Array.isArray(record.items)
                ? record.items
                      .map(toItem)
                      .filter((item): item is CycleItemRecord => item !== null)
                : [],
            queueChanges: Array.isArray(record.queueChanges)
                ? record.queueChanges
                      .map(toQueueChange)
                      .filter(
                          (change): change is CycleQueueChangeRecord =>
                              change !== null
                      )
                : [],
            startedBy: toRunPerson(record.startedBy) ?? {
                userId: "",
                login: "",
            },
            stoppedBy: toRunPerson(record.stoppedBy),
            branch: toCycleBranch(record.branch, {
                pullRequest: toPullRequest,
                revert: toDeliveryRevert,
            }),
            startMode: record.startMode === "queue" ? "queue" : "now",
            startError: toStartError(record.startError),
            pausedAt: instantOrNull(record.pausedAt),
            pausedBy: toRunPerson(record.pausedBy),
            startedAt: instantOrNull(record.startedAt),
            finishedAt: instantOrNull(record.finishedAt),
            createdAt: normalizeFirestoreInstant(record.createdAt),
            updatedAt: normalizeFirestoreInstant(record.updatedAt),
            deletedAt: instantOrNull(record.deletedAt),
        };
    }

    toPersistence(
        input: AllOptional<CycleRecord> | Record<string, unknown>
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

export const cycleMapper = new CycleMapper();

function toCycleBranchDTO(branch: CycleBranch | null): CycleDTO["branch"] {
    if (branch === null) {
        return null;
    }
    const {
        activeRunId,
        request,
        gateFailures: _gateFailures,
        conflictRuns: _conflictRuns,
        pullRequest,
        revert: _revert,
        ...visible
    } = branch;
    return {
        ...visible,
        working: activeRunId !== null,
        requested: request?.kind ?? null,
        pullRequest: toPullRequestDTO(pullRequest),
    };
}

export function toCycleDTO(cycle: CycleRecord): CycleDTO {
    return {
        id: cycle.id,
        boardId: cycle.boardId,
        status: cycle.status,
        endReason: cycle.endReason,
        origin: cycle.origin,
        options: cycle.options,
        executorPlan: cycle.executorPlan,
        items: cycle.items.map(
            ({
                cardId: _cardId,
                removedBy,
                files: _files,
                taskBranch: _taskBranch,
                ...item
            }) => ({
                ...item,
                removedByLogin: removedBy?.login ?? null,
            })
        ),
        startedByLogin: cycle.startedBy.login,
        stoppedByLogin: cycle.stoppedBy?.login ?? null,
        branch: toCycleBranchDTO(cycle.branch ?? null),
        startMode: cycle.startMode ?? "now",
        startError: cycle.startError ?? null,
        pausedAt: cycle.pausedAt,
        pausedByLogin: cycle.pausedBy?.login ?? null,
        startedAt: cycle.startedAt,
        finishedAt: cycle.finishedAt,
        createdAt: cycle.createdAt,
        updatedAt: cycle.updatedAt,
    };
}
