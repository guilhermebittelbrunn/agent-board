import { describe, expect, it } from "vitest";
import { type BoardConfig, parseBoardConfig } from "../src/boardConfig";
import {
    autoResolvesConflicts,
    boardFlowSettingsSchema,
    effectiveConfig,
    effectiveLimits,
    mergeFlowOverrides,
    NO_FLOW_OVERRIDES,
    resolveFlowSettings,
} from "../src/flowSettings";

const parsed = parseBoardConfig({
    version: 1,
    name: "demo",
    stages: [
        { key: "develop", column: "Dev", command: "/develop" },
        {
            key: "pr",
            column: "PR",
            command: "/observe",
            onConflict: "/resolve-conflicts",
            pullRequest: {},
        },
    ],
});
if (!parsed.success) {
    throw new Error("config should parse");
}
const config: BoardConfig = parsed.data;

describe("resolveFlowSettings", () => {
    it("takes board.yml when the board has no override", () => {
        expect(resolveFlowSettings(config, NO_FLOW_OVERRIDES)).toEqual({
            maxStageRetries: { value: 2, source: "yml", yml: 2 },
            autoResolveConflicts: { value: true, source: "yml", yml: true },
        });
    });

    it("puts the board's own choice on top and keeps the yml value next to it", () => {
        expect(
            resolveFlowSettings(config, {
                maxStageRetries: 0,
                autoResolveConflicts: false,
            })
        ).toEqual({
            maxStageRetries: { value: 0, source: "board", yml: 2 },
            autoResolveConflicts: { value: false, source: "board", yml: true },
        });
    });

    it("reads no conflict resolution without a pull request stage", () => {
        expect(
            resolveFlowSettings(
                { ...config, stages: [config.stages[0] as never] },
                NO_FLOW_OVERRIDES
            ).autoResolveConflicts.value
        ).toBe(false);
    });
});

describe("effectiveLimits", () => {
    const flowSettings = resolveFlowSettings(config, {
        maxStageRetries: 3,
        autoResolveConflicts: false,
    });

    it("applies the retries override and leaves the other limits as board.yml says", () => {
        expect(effectiveLimits({ config, flowSettings })).toEqual({
            ...config.limits,
            maxStageRetries: 3,
        });
        expect(effectiveConfig({ config, flowSettings }).stages).toBe(
            config.stages
        );
        expect(effectiveLimits({ config })).toEqual(config.limits);
    });

    it("reads the conflict switch from the board, or from board.yml without it", () => {
        expect(autoResolvesConflicts({ config, flowSettings })).toBe(false);
        expect(autoResolvesConflicts({ config })).toBe(true);
    });
});

describe("boardFlowSettingsSchema and mergeFlowOverrides", () => {
    const current = resolveFlowSettings(config, {
        maxStageRetries: 1,
        autoResolveConflicts: null,
    });

    it("keeps what the request left out and clears what it sent as null", () => {
        expect(
            mergeFlowOverrides(current, { autoResolveConflicts: false })
        ).toEqual({ maxStageRetries: 1, autoResolveConflicts: false });
        expect(mergeFlowOverrides(current, { maxStageRetries: null })).toEqual(
            NO_FLOW_OVERRIDES
        );
    });

    it("refuses an empty body, an unknown key and retries out of 0..3", () => {
        for (const body of [
            {},
            { stageTimeoutMinutes: 10 },
            { maxStageRetries: 4 },
            { maxStageRetries: -1 },
        ]) {
            expect(boardFlowSettingsSchema.safeParse(body).success).toBe(false);
        }
        expect(
            boardFlowSettingsSchema.safeParse({ maxStageRetries: 0 }).success
        ).toBe(true);
    });
});
