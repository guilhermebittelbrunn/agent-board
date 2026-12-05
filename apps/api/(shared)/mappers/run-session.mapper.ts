import {
    type RunSessionEvent,
    runSessionEventSchema,
} from "@repo/kanban-contract";
import type { RunSessionDTO } from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";

export const RUN_SESSION_TABLE = "runSession";

export type RunSessionFirestoreRow = Record<string, unknown> & { id: string };

/** The stored session of a run; the document id is the run id. */
export type RunSessionRecord = {
    id: string;
    runId: string;
    boardId: string;
    cardId: string;
    slug: string;
    stageKey: string;
    events: RunSessionEvent[];
    lastSeq: number;
    droppedCount: number;
    truncated: boolean;
    closedAt: string | null;
    expiresAt: string | null;
    createdAt: string;
    updatedAt: string;
    deletedAt: string | null;
};

const instantOrNull = (value: unknown): string | null =>
    value == null ? null : normalizeFirestoreInstant(value);

const count = (value: unknown): number =>
    typeof value === "number" && Number.isFinite(value) ? value : 0;

function readEvents(value: unknown): RunSessionEvent[] {
    if (!Array.isArray(value)) {
        return [];
    }
    return value.flatMap((item) => {
        const parsed = runSessionEventSchema.safeParse(item);
        return parsed.success ? [parsed.data] : [];
    });
}

class RunSessionMapper extends Mapper<
    RunSessionFirestoreRow,
    RunSessionRecord
> {
    toDTO(row: RunSessionFirestoreRow): RunSessionRecord {
        return {
            id: row.id,
            runId: String(row.runId ?? row.id),
            boardId: String(row.boardId ?? ""),
            cardId: String(row.cardId ?? ""),
            slug: String(row.slug ?? ""),
            stageKey: String(row.stageKey ?? ""),
            events: readEvents(row.events),
            lastSeq: count(row.lastSeq),
            droppedCount: count(row.droppedCount),
            truncated: row.truncated === true,
            closedAt: instantOrNull(row.closedAt),
            expiresAt: instantOrNull(row.expiresAt),
            createdAt: normalizeFirestoreInstant(row.createdAt),
            updatedAt: normalizeFirestoreInstant(row.updatedAt),
            deletedAt: instantOrNull(row.deletedAt),
        };
    }

    toPersistence(
        input: AllOptional<RunSessionRecord> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const { id: _id, ...rest } = input as Record<string, unknown>;
        return rest as AllOptional<Record<string, unknown>>;
    }
}

export const runSessionMapper = new RunSessionMapper();

export function toRunSessionDTO(
    record: RunSessionRecord | null,
    runId: string
): RunSessionDTO {
    if (record === null) {
        return {
            runId,
            recorded: false,
            events: [],
            truncated: false,
            droppedCount: 0,
            closed: false,
            expiresAt: null,
        };
    }
    return {
        runId,
        recorded: true,
        events: record.events,
        truncated: record.truncated,
        droppedCount: record.droppedCount,
        closed: record.closedAt !== null,
        expiresAt: record.expiresAt,
    };
}
