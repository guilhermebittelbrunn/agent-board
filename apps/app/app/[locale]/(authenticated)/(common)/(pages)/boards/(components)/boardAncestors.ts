import type { COMMON_ROUTES } from "../../../paths";

export type BoardTrailSection = "cycles" | "discoveries";

/** The levels above a page of a board, the same on the full page and in the detail overlay. */
export function boardAncestors(
    routes: ReturnType<typeof COMMON_ROUTES>["boards"],
    boardId: string,
    boardName: string | undefined,
    section?: BoardTrailSection
): { label: string; href: string }[] {
    const board = routes.detail(boardId);
    const steps = [
        { label: routes.list.label, href: routes.list.url },
        { label: boardName ?? board.label, href: board.url },
    ];
    if (section) {
        const page = routes[section](boardId);
        steps.push({ label: page.label, href: page.url });
    }
    return steps;
}
