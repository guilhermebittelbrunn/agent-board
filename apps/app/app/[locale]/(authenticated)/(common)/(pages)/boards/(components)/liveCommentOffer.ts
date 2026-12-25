import { type BoardRole, canTriggerStages } from "@repo/kanban-contract";
import type { CardDTO } from "@repo/sdk/src/types";

export type LiveCommentOffer = "available" | "outdated" | "none";

/** What the comment field offers for the running session. A convenience: the API decides. */
export function liveCommentOffer(
    card: Pick<CardDTO, "activeRun" | "activeRunId">,
    role: BoardRole | null
): LiveCommentOffer {
    const run = card.activeRun;
    if (
        !run ||
        run.id !== card.activeRunId ||
        run.phase !== "running" ||
        !canTriggerStages(role)
    ) {
        return "none";
    }
    if (run.acceptsMessages) {
        return "available";
    }
    // A cloud run has no runner to update.
    return run.runnerName ? "outdated" : "none";
}
