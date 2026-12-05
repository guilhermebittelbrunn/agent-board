import type { CycleDecisionDTO } from "@repo/sdk/src/types";

export const productDecisionsOf = (
    decisions: CycleDecisionDTO[]
): CycleDecisionDTO[] => decisions.filter((decision) => decision.product);
