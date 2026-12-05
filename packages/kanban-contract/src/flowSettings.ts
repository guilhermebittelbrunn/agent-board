import { z } from "zod";
import {
    type BoardConfig,
    DEFAULT_MAX_STAGE_RETRIES,
    findPullRequestStage,
    MAX_STAGE_RETRIES,
} from "./boardConfig";

/**
 * The flow choices a board admin makes on the board instead of in `board.yml`. `null` clears
 * the override and the value of `board.yml` applies again; an absent key keeps what is stored.
 */
export const boardFlowSettingsSchema = z
    .object({
        maxStageRetries: z
            .number()
            .int()
            .min(0)
            .max(MAX_STAGE_RETRIES)
            .nullable()
            .optional(),
        autoResolveConflicts: z.boolean().nullable().optional(),
    })
    .strict()
    .refine((input) => Object.keys(input).length > 0);
export type BoardFlowSettingsInput = z.infer<typeof boardFlowSettingsSchema>;

/** What the board stores; `null` means "as `board.yml` says". */
export type BoardFlowOverrides = {
    maxStageRetries: number | null;
    autoResolveConflicts: boolean | null;
};

export const FLOW_SETTING_SOURCES = ["yml", "board"] as const;
export type FlowSettingSource = (typeof FLOW_SETTING_SOURCES)[number];

export type FlowSettingView<T> = {
    value: T;
    source: FlowSettingSource;
    /** The value of `board.yml`, which comes back when the override is cleared. */
    yml: T;
};

export type BoardFlowSettings = {
    maxStageRetries: FlowSettingView<number>;
    autoResolveConflicts: FlowSettingView<boolean>;
};

function view<T>(yml: T, override: T | null): FlowSettingView<T> {
    return override === null
        ? { value: yml, source: "yml", yml }
        : { value: override, source: "board", yml };
}

/**
 * Without a pull request stage there is no conflict to resolve, so the yml value reads `false`.
 * A stored config the schema no longer accepts may lack its limits; the defaults stand in.
 */
export function resolveFlowSettings(
    config: Partial<Pick<BoardConfig, "limits" | "stages">> | undefined,
    overrides: BoardFlowOverrides
): BoardFlowSettings {
    return {
        maxStageRetries: view(
            config?.limits?.maxStageRetries ?? DEFAULT_MAX_STAGE_RETRIES,
            overrides.maxStageRetries
        ),
        autoResolveConflicts: view(
            findPullRequestStage({ stages: config?.stages ?? [] })?.pullRequest
                ?.autoResolveConflicts ?? false,
            overrides.autoResolveConflicts
        ),
    };
}

export const NO_FLOW_OVERRIDES: BoardFlowOverrides = {
    maxStageRetries: null,
    autoResolveConflicts: null,
};

type FlowBoard = {
    config: BoardConfig;
    flowSettings?: BoardFlowSettings;
};

/** The limits the orchestrator applies: `board.yml` with the board's own overrides on top. */
export function effectiveLimits(board: FlowBoard): BoardConfig["limits"] {
    const { limits } = board.config;
    return {
        ...limits,
        maxStageRetries:
            board.flowSettings?.maxStageRetries.value ?? limits.maxStageRetries,
    };
}

/** The board config with `effectiveLimits`, for the code that reads `config.limits`. */
export function effectiveConfig(board: FlowBoard): BoardConfig {
    return { ...board.config, limits: effectiveLimits(board) };
}

export function autoResolvesConflicts(board: FlowBoard): boolean {
    return (
        board.flowSettings?.autoResolveConflicts.value ??
        findPullRequestStage(board.config)?.pullRequest?.autoResolveConflicts ??
        false
    );
}

const overrideOf = <T>(setting: FlowSettingView<T>): T | null =>
    setting.source === "board" ? setting.value : null;

export function flowOverridesOf(
    settings: BoardFlowSettings
): BoardFlowOverrides {
    return {
        maxStageRetries: overrideOf(settings.maxStageRetries),
        autoResolveConflicts: overrideOf(settings.autoResolveConflicts),
    };
}

/** What the board stores after a change: absent keys keep the stored override, `null` clears it. */
export function mergeFlowOverrides(
    current: BoardFlowSettings,
    input: BoardFlowSettingsInput
): BoardFlowOverrides {
    return {
        maxStageRetries:
            input.maxStageRetries === undefined
                ? overrideOf(current.maxStageRetries)
                : input.maxStageRetries,
        autoResolveConflicts:
            input.autoResolveConflicts === undefined
                ? overrideOf(current.autoResolveConflicts)
                : input.autoResolveConflicts,
    };
}
