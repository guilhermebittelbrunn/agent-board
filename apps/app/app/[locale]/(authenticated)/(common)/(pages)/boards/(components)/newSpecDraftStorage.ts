const keyOf = (boardId: string) => `agent-board:new-task-draft:${boardId}`;

export function readDraftText(boardId: string): string | null {
    try {
        return window.localStorage.getItem(keyOf(boardId));
    } catch {
        return null;
    }
}

export function clearDraftText(boardId: string): void {
    try {
        window.localStorage.removeItem(keyOf(boardId));
    } catch {
        // Storage can be blocked (private mode) or full; the draft just isn't kept.
    }
}

export function storeDraftText(boardId: string, text: string): void {
    if (text.trim() === "") {
        clearDraftText(boardId);
        return;
    }
    try {
        window.localStorage.setItem(keyOf(boardId), text);
    } catch {
        // Same as clearDraftText: losing the draft must never break the dialog.
    }
}
