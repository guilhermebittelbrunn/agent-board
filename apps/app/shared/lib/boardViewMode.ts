export const BOARD_VIEW_COOKIE = "x-board-view";

export const BOARD_VIEW_MODES = ["kanban", "list"] as const;
export type BoardViewMode = (typeof BOARD_VIEW_MODES)[number];

export function resolveBoardViewMode(
    value: string | null | undefined
): BoardViewMode {
    return BOARD_VIEW_MODES.find((mode) => mode === value) ?? "kanban";
}
