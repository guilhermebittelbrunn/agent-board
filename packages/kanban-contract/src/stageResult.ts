import { z } from "zod";

export const STAGE_RESULT_TONES = [
    "positive",
    "caution",
    "negative",
    "neutral",
] as const;
export type StageResultTone = (typeof STAGE_RESULT_TONES)[number];

export const STAGE_RESULT_LABEL_MAX = 40;

export const stageResultSchema = z.object({
    label: z.string().trim().min(1).max(STAGE_RESULT_LABEL_MAX),
    tone: z.enum(STAGE_RESULT_TONES),
});
export type StageResult = z.infer<typeof stageResultSchema>;

/** The last result a stage reported on the card. */
export type CardStageResult = StageResult & { stageKey: string; at: string };
