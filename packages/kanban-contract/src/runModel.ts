import { z } from "zod";
import {
    effortSchema,
    modelAliasSchema,
    type StageConfig,
} from "./boardConfig";
import { EXECUTOR_INHERITING_TRIGGERS } from "./executorChoice";
import type { RunTrigger } from "./run";

export const runModelChoiceSchema = z.object({
    model: modelAliasSchema,
    effort: effortSchema,
});
export type RunModelChoice = z.infer<typeof runModelChoiceSchema>;

/** `override` is `null` when the run ends up with the stage's own model and effort. */
export function resolveRunModel(
    stage: Pick<StageConfig, "model" | "effort">,
    requested: Partial<RunModelChoice> | null | undefined
): RunModelChoice & { override: RunModelChoice | null } {
    const model = requested?.model ?? stage.model;
    const effort = requested?.effort ?? stage.effort;
    const differs = model !== stage.model || effort !== stage.effort;
    return { model, effort, override: differs ? { model, effort } : null };
}

export function inheritedModelOverride(
    trigger: RunTrigger,
    previous: RunModelChoice | null
): RunModelChoice | null {
    return EXECUTOR_INHERITING_TRIGGERS.includes(trigger) ? previous : null;
}
