import {
    LEGACY_RUNNER_KINDS,
    RUN_KINDS,
    RUNNER_DEFAULT_SLOTS,
    RUNNER_MAX_SLOTS,
    type RunKind,
    type RunnerHealth,
    runnerHealthSchema,
} from "@repo/kanban-contract";
import type { RunnerDTO } from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import { isRunnerOnline } from "@/(shared)/lib/runner/runner-claim";
import Mapper from "./Mapper";
import type { RunRecord } from "./run.mapper";

export const RUNNER_TABLE = "runner";
export const RUNNER_REGISTRATION_TABLE = "runnerRegistration";

export type RunnerFirestoreRow = Record<string, unknown> & { id: string };

/**
 * The stored runner as the API sees it. The token hash is read apart (`toRunnerTokenHash`),
 * so it never travels with the runner into a log or a DTO.
 */
export type RunnerRecord = {
    id: string;
    userId: string;
    name: string;
    tokenLast4: string;
    lastSeenAt: string;
    /** The runs this runner claimed and has not finished, at most `slots`. */
    currentRunIds: string[];
    /** How many stages it runs at once, as reported on its last poll. */
    slots: number;
    /** When it last went from unable to take a run to having a free slot; `null` if never seen. */
    slotFreedAt: string | null;
    /** What the runner reported on its last poll; `null` for a runner too old to report it. */
    version: string | null;
    kinds: RunKind[];
    /** The last health report; `null` for a runner older than that report. */
    health: RunnerHealth | null;
    /** Until when the person's subscription is out of allowance; no run is handed out before it. */
    usageLimitedUntil: string | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

const textOrNull = (value: unknown): string | null =>
    typeof value === "string" && value.length > 0 ? value : null;

function toKinds(value: unknown): RunKind[] {
    const kinds = Array.isArray(value)
        ? RUN_KINDS.filter((kind) => value.includes(kind))
        : [];
    return kinds.length > 0 ? kinds : [...LEGACY_RUNNER_KINDS];
}

function toCurrentRunIds(record: Record<string, unknown>): string[] {
    if (Array.isArray(record.currentRunIds)) {
        return record.currentRunIds.filter(
            (id): id is string => typeof id === "string" && id.length > 0
        );
    }
    const legacy = textOrNull(record.currentRunId);
    return legacy === null ? [] : [legacy];
}

function toSlots(value: unknown): number {
    return typeof value === "number" &&
        Number.isInteger(value) &&
        value >= 1 &&
        value <= RUNNER_MAX_SLOTS
        ? value
        : RUNNER_DEFAULT_SLOTS;
}

const toHealth = (value: unknown): RunnerHealth | null => {
    const parsed = runnerHealthSchema.safeParse(value);
    return parsed.success ? parsed.data : null;
};

class RunnerMapper extends Mapper<RunnerFirestoreRow, RunnerRecord> {
    toDTO(row: RunnerFirestoreRow): RunnerRecord {
        const { id, ...record } = row;
        return {
            id,
            userId: String(record.userId ?? ""),
            name: String(record.name ?? ""),
            tokenLast4: String(record.tokenLast4 ?? ""),
            lastSeenAt: normalizeFirestoreInstant(record.lastSeenAt),
            currentRunIds: toCurrentRunIds(record),
            slots: toSlots(record.slots),
            slotFreedAt: instantOrNull(record.slotFreedAt),
            version: textOrNull(record.version),
            kinds: toKinds(record.kinds),
            health: toHealth(record.health),
            usageLimitedUntil: instantOrNull(record.usageLimitedUntil),
            createdAt: normalizeFirestoreInstant(record.createdAt),
            updatedAt: normalizeFirestoreInstant(record.updatedAt),
            deletedAt: instantOrNull(record.deletedAt),
        };
    }

    toPersistence(
        input: AllOptional<RunnerRecord> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const { id: _id, ...rest } = input as Record<string, unknown>;
        return rest as AllOptional<Record<string, unknown>>;
    }
}

export const runnerMapper = new RunnerMapper();

export function toRunnerTokenHash(row: Record<string, unknown>): string | null {
    return textOrNull(row.tokenHash);
}

export function toRunnerDTO(
    runner: RunnerRecord,
    runs: RunRecord[],
    now: Date,
    boardNames: ReadonlyMap<string, string>
): RunnerDTO {
    return {
        id: runner.id,
        name: runner.name,
        online: isRunnerOnline(runner, now),
        lastSeenAt: runner.lastSeenAt,
        createdAt: runner.createdAt,
        tokenLast4: runner.tokenLast4,
        version: runner.version,
        kinds: runner.kinds,
        health: runner.health,
        slots: runner.slots,
        currentRuns: runs
            .filter((run) => run.active)
            .map((run) => ({
                kind: run.kind,
                boardId: run.boardId,
                boardName: boardNames.get(run.boardId) ?? null,
                cardId: run.cardId,
                slug: run.slug,
                stageKey: run.stageKey,
            })),
    };
}
