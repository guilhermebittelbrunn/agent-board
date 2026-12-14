import { describe, expect, it } from "vitest";
import { RUN_TRIGGERS } from "../src/run";
import { inheritedModelOverride, resolveRunModel } from "../src/runModel";

const stage = { model: "sonnet", effort: "medium" } as const;
const opusHigh = { model: "opus", effort: "high" } as const;

describe("resolveRunModel", () => {
    it("uses the stage values when nothing is requested", () => {
        expect(resolveRunModel(stage, undefined)).toEqual({
            ...stage,
            override: null,
        });
        expect(resolveRunModel(stage, null).override).toBeNull();
    });

    it("is not an override when the request equals the stage", () => {
        expect(resolveRunModel(stage, stage).override).toBeNull();
    });

    it("fills the missing half from the stage", () => {
        expect(resolveRunModel(stage, { effort: "max" })).toEqual({
            model: "sonnet",
            effort: "max",
            override: { model: "sonnet", effort: "max" },
        });
    });

    it("records both values when they differ", () => {
        expect(resolveRunModel(stage, opusHigh)).toEqual({
            ...opusHigh,
            override: opusHigh,
        });
    });
});

describe("inheritedModelOverride", () => {
    it("keeps the choice only for retry and usage_limit", () => {
        for (const trigger of RUN_TRIGGERS) {
            const expected =
                trigger === "retry" || trigger === "usage_limit"
                    ? opusHigh
                    : null;
            expect(inheritedModelOverride(trigger, opusHigh)).toEqual(expected);
        }
    });
});
