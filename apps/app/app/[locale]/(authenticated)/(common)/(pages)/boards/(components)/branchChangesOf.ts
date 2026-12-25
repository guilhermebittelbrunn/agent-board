import type { CardDTO } from "@repo/sdk/src/types";

type BranchCard = Pick<
    CardDTO,
    "branch" | "lane" | "pullRequest" | "activeRunId"
>;

/** With a pull request the diff follows its head; without one, a run starting or ending is the sign of a push. */
export const branchChangesVersion = (
    card: Pick<BranchCard, "pullRequest" | "activeRunId">
): string | null => card.pullRequest?.headSha ?? card.activeRunId ?? null;

export function readsBranchChangesOnLoad(card: BranchCard): boolean {
    if (card.branch === null) {
        return false;
    }
    return card.pullRequest
        ? card.pullRequest.state === "open"
        : card.lane === "stage";
}
