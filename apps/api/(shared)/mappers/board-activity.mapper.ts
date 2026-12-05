import { boardActivityDetailSchema } from "@repo/kanban-contract";
import type { BoardActivityDTO } from "@repo/sdk/src/types";
import type { AllOptional } from "@repo/shared/utils";
import { normalizeFirestoreInstant } from "@repo/shared/utils";
import Mapper from "./Mapper";

export const BOARD_ACTIVITY_TABLE = "boardActivity";

export type BoardActivityFirestoreRow = Record<string, unknown> & {
    id: string;
};

const asRecord = (value: unknown): Record<string, unknown> =>
    value !== null && typeof value === "object"
        ? (value as Record<string, unknown>)
        : {};

const text = (value: unknown): string =>
    typeof value === "string" ? value : "";

class BoardActivityMapper extends Mapper<
    BoardActivityFirestoreRow,
    BoardActivityDTO
> {
    toDTO(row: BoardActivityFirestoreRow): BoardActivityDTO {
        const actor = asRecord(row.actor);
        const detail = boardActivityDetailSchema.safeParse(row.detail);
        return {
            id: row.id,
            boardId: text(row.boardId),
            actor: { userId: text(actor.userId), login: text(actor.login) },
            detail: detail.success ? detail.data : null,
            createdAt: normalizeFirestoreInstant(row.createdAt),
        };
    }

    toPersistence(
        input: AllOptional<BoardActivityDTO> | Record<string, unknown>
    ): AllOptional<Record<string, unknown>> {
        const source = input as Record<string, unknown>;
        const out: Record<string, unknown> = {};
        for (const key of ["boardId", "actor", "detail", "expiresAt"]) {
            if (source[key] !== undefined) {
                out[key] = source[key];
            }
        }
        return out as AllOptional<Record<string, unknown>>;
    }
}

export const boardActivityMapper = new BoardActivityMapper();
