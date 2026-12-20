import { type BoardsDictionary, fillMessage } from "./boardConfigIssueMessage";
import {
    type BoardScreenColumn,
    isNotReadyColumn,
    isRemovedStage,
} from "./groupCardsByColumn";

export function boardColumnTitle(
    column: BoardScreenColumn,
    boardsDictionary: BoardsDictionary
): string {
    const columnsCopy = boardsDictionary.board.columns;
    if (isRemovedStage(column)) {
        return columnsCopy.removedStage;
    }
    if (isNotReadyColumn(column)) {
        return boardsDictionary.board.notReady.title;
    }
    if (column.lane === "drafts") {
        return columnsCopy.drafts;
    }
    if (column.lane === "tasks") {
        return columnsCopy.tasks;
    }
    if (column.lane === "done") {
        return columnsCopy.done;
    }
    if (column.lane === "discarded") {
        return columnsCopy.discarded;
    }
    return column.title;
}

/** The count a column shows and the one a screen reader hears; `total` is set only under a filter. */
export function columnCountText(
    count: number,
    total: number | undefined,
    boardsDictionary: BoardsDictionary
): { visible: string; label: string } {
    const columnsCopy = boardsDictionary.board.columns;
    if (total !== undefined) {
        return {
            visible: fillMessage(columnsCopy.countFiltered, { count, total }),
            label: fillMessage(columnsCopy.countFilteredLabel, {
                count,
                total,
            }),
        };
    }
    return {
        visible: String(count),
        label:
            count === 1
                ? columnsCopy.countOne
                : fillMessage(columnsCopy.countOther, { count }),
    };
}
