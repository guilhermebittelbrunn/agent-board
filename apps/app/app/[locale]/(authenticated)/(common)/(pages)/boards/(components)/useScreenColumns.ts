import { useMemo } from "react";
import type { BoardScreenColumn, GroupedColumn } from "./groupCardsByColumn";

/**
 * The columns of the screen, with one identity while their content stays the same. Grouping
 * the cards builds new column objects on every poll; keeping the old ones lets a memoized
 * card skip the render when only another card changed.
 */
export function useScreenColumns(
    columns: readonly GroupedColumn[]
): BoardScreenColumn[] {
    const key = JSON.stringify(columns.map(({ column }) => column));
    return useMemo(() => JSON.parse(key) as BoardScreenColumn[], [key]);
}
