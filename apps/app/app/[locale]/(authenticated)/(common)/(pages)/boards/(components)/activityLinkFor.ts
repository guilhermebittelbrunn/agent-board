import { canManageMembers } from "@repo/kanban-contract";
import type { BoardViewDTO } from "@repo/sdk/src/types";

/** The Activity tab is offered only to who may read it; the API refuses everyone else. */
export function activityLinkFor(
    board: Pick<BoardViewDTO, "access"> | undefined,
    href: string
): string | undefined {
    return canManageMembers(board?.access.effectiveRole ?? null)
        ? href
        : undefined;
}
