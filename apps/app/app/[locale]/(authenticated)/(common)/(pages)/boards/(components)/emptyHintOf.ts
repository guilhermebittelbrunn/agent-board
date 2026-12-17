import type { BoardsDictionary } from "./boardConfigIssueMessage";
import type { BoardScreenColumn } from "./groupCardsByColumn";

export function emptyHintOf(
    column: BoardScreenColumn,
    isFirstStage: boolean,
    canPrioritize: boolean,
    boardsDictionary: BoardsDictionary
): string {
    const emptyCopy = boardsDictionary.board.columns.empty;
    if (column.lane === "drafts") {
        return emptyCopy.drafts;
    }
    if (column.lane === "tasks") {
        return emptyCopy.tasks;
    }
    if (column.lane === "discarded") {
        return emptyCopy.discarded;
    }
    return isFirstStage && canPrioritize
        ? emptyCopy.firstStage
        : emptyCopy.other;
}
