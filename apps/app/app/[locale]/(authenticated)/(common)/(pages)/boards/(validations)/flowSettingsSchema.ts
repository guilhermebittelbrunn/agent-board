import type { globalTranslations } from "@repo/internationalization/translations/global";
import { MAX_STAGE_RETRIES } from "@repo/kanban-contract";
import type {
    BoardFlowSettingsDTO,
    UpdateBoardFlowSettingsRequest,
} from "@repo/sdk/src/types";
import { z } from "zod";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

const WHOLE_NUMBER = /^\d+$/;

export type FlowSettingsFormValues = {
    maxStageRetries: string;
    autoResolveConflicts: boolean;
};

/** Mirrors the API: a whole number from 0 to `MAX_STAGE_RETRIES`. */
export function buildFlowSettingsSchema(dictionary: Dictionary) {
    const flowCopy = dictionary.apps.app.pages.common.boards.settings.flow;
    return z.object({
        maxStageRetries: z
            .string()
            .trim()
            .refine(
                (value) =>
                    WHOLE_NUMBER.test(value) &&
                    Number(value) <= MAX_STAGE_RETRIES,
                {
                    message: flowCopy.maxStageRetriesInvalid.replace(
                        "{max}",
                        String(MAX_STAGE_RETRIES)
                    ),
                }
            ),
        autoResolveConflicts: z.boolean(),
    });
}

export function flowSettingsFormValues(
    settings: BoardFlowSettingsDTO
): FlowSettingsFormValues {
    return {
        maxStageRetries: String(settings.maxStageRetries.value),
        autoResolveConflicts: settings.autoResolveConflicts.value,
    };
}

/**
 * Only what the person changed: sending an untouched value would pin the yml value on the
 * board, and a later change in `board.yml` would stop applying.
 */
export function toFlowSettingsRequest(
    values: FlowSettingsFormValues,
    changed: Partial<Record<keyof FlowSettingsFormValues, boolean>>
): UpdateBoardFlowSettingsRequest {
    return {
        ...(changed.maxStageRetries
            ? { maxStageRetries: Number(values.maxStageRetries.trim()) }
            : {}),
        ...(changed.autoResolveConflicts
            ? { autoResolveConflicts: values.autoResolveConflicts }
            : {}),
    };
}
