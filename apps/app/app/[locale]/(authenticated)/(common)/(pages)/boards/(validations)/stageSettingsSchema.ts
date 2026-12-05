import type { globalTranslations } from "@repo/internationalization/translations/global";
import {
    type BoardColumnColors,
    type BoardConfig,
    type ColumnColor,
    columnColorSchema,
    resolveColumnColors,
} from "@repo/kanban-contract";
import type {
    BoardStageSettingsDTO,
    UpdateBoardStageSettingsRequest,
} from "@repo/sdk/src/types";
import { z } from "zod";

type Dictionary = (typeof globalTranslations)[keyof typeof globalTranslations];

/** Mirrors the API: a whole number from 1 to 20, or nothing for no limit. */
export const MIN_WIP_LIMIT = 1;
export const MAX_WIP_LIMIT = 20;
const WHOLE_NUMBER = /^\d+$/;

export type StageSettingsFormValues = {
    stages: { key: string; wipLimit: string; approvalGate: boolean }[];
    /** Effective color per column id. */
    colors: Record<string, ColumnColor>;
};

export function buildStageSettingsSchema(dictionary: Dictionary) {
    const settingsCopy =
        dictionary.apps.app.pages.common.boards.settings.stageSettings;
    const wipLimit = z
        .string()
        .trim()
        .refine(
            (value) => {
                if (value === "") {
                    return true;
                }
                const limit = Number(value);
                return (
                    WHOLE_NUMBER.test(value) &&
                    limit >= MIN_WIP_LIMIT &&
                    limit <= MAX_WIP_LIMIT
                );
            },
            { message: settingsCopy.wipLimitInvalid }
        );

    return z.object({
        stages: z.array(
            z.object({ key: z.string(), wipLimit, approvalGate: z.boolean() })
        ),
        colors: z.record(z.string(), columnColorSchema),
    });
}

export function stageSettingsFormValues(
    config: BoardConfig,
    settings: BoardStageSettingsDTO,
    columnColors: BoardColumnColors
): StageSettingsFormValues {
    return {
        colors: resolveColumnColors(config, columnColors),
        stages: config.stages.map((stage) => ({
            key: stage.key,
            wipLimit: String(settings[stage.key]?.wipLimit ?? ""),
            approvalGate: settings[stage.key]?.approvalGate ?? false,
        })),
    };
}

/**
 * A color goes in the request when the board had stored it or when it differs from the
 * position default, so saving limits alone leaves the colors, and the activity, untouched.
 */
export function toStageSettingsRequest(
    values: StageSettingsFormValues,
    config: BoardConfig,
    storedColors: BoardColumnColors
): UpdateBoardStageSettingsRequest {
    const defaults = resolveColumnColors(config, {});
    return {
        colors: Object.fromEntries(
            Object.entries(values.colors).filter(
                ([id, color]) =>
                    storedColors[id] !== undefined || color !== defaults[id]
            )
        ),
        stages: Object.fromEntries(
            values.stages.map((stage) => [
                stage.key,
                {
                    wipLimit:
                        stage.wipLimit.trim() === ""
                            ? null
                            : Number(stage.wipLimit),
                    approvalGate: stage.approvalGate,
                },
            ])
        ),
    };
}
