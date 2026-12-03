import { z } from "zod";
import type { BoardConfig } from "./boardConfig";
import { type BoardColumn, boardColumns } from "./boardLanes";

export const COLUMN_COLORS = [
    "slate",
    "blue",
    "violet",
    "teal",
    "green",
    "amber",
    "orange",
    "rose",
] as const;
export type ColumnColor = (typeof COLUMN_COLORS)[number];
export type BoardColumnId = BoardColumn["id"];

const COLUMN_ID = /^(drafts|tasks|done|stage:[a-z][a-z0-9-]*)$/;
const MAX_STAGES = 50;
const FIXED_LANES = 3;
const MAX_COLUMNS = MAX_STAGES + FIXED_LANES;

export const columnColorSchema = z.enum(COLUMN_COLORS);
export const columnColorsSchema = z
    .record(z.string().regex(COLUMN_ID), columnColorSchema)
    .refine((colors) => Object.keys(colors).length <= MAX_COLUMNS);

export type BoardColumnColors = Partial<Record<string, ColumnColor>>;

export type ColumnColorChange = {
    columnId: string;
    field: "color";
    before: ColumnColor | null;
    after: ColumnColor | null;
};

export function defaultColumnColor(position: number): ColumnColor {
    return COLUMN_COLORS[position % COLUMN_COLORS.length];
}

/** The stored color, or the palette color of the column position when none was chosen. */
export function resolveColumnColors(
    config: BoardConfig,
    stored: BoardColumnColors
): Record<string, ColumnColor> {
    const resolved: Record<string, ColumnColor> = {};
    boardColumns(config).forEach((column, index) => {
        resolved[column.id] = stored[column.id] ?? defaultColumnColor(index);
    });
    return resolved;
}

/** `null` on either side is "automatic": the color the column position gives. */
export function diffColumnColors(
    before: BoardColumnColors,
    after: BoardColumnColors
): ColumnColorChange[] {
    const changes: ColumnColorChange[] = [];
    const ids = new Set([...Object.keys(before), ...Object.keys(after)]);
    for (const columnId of ids) {
        const was = before[columnId] ?? null;
        const now = after[columnId] ?? null;
        if (was !== now) {
            changes.push({ columnId, field: "color", before: was, after: now });
        }
    }
    return changes;
}
