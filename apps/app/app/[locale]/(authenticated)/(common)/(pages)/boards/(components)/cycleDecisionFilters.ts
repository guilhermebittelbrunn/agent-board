import type { CycleDecisionDTO } from "@repo/sdk/src/types";

/** Product decisions nobody agreed with or changed yet. */
export const decisionsToReview = <
    Decision extends Pick<CycleDecisionDTO, "product" | "review">,
>(
    decisions: readonly Decision[]
): Decision[] =>
    decisions.filter(
        (decision) => decision.product && decision.review === null
    );
