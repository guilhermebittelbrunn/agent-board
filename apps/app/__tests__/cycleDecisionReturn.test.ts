import { describe, expect, it } from "vitest";
import { decisionReturn } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/cycleDecisionReturn";
import { RUN_CONFIG } from "./runCardFixtures";

const decision = (overrides: Record<string, unknown> = {}) =>
    ({
        eventId: "e1",
        index: 0,
        slug: "alpha",
        stageKey: "develop",
        review: null,
        ...overrides,
    }) as never;

describe("decisionReturn", () => {
    it("goes back to the stage of the decision and lists the stages run again", () => {
        const result = decisionReturn({
            config: RUN_CONFIG,
            decision: decision(),
            decisions: [],
            card: { lane: "stage", stageKey: "review" },
        });

        expect(result).toEqual({
            stageKey: "develop",
            redoStageKeys: ["develop", "review"],
            earlierStageKey: null,
        });
    });

    it("lists nothing when the card has not passed the stage", () => {
        expect(
            decisionReturn({
                config: RUN_CONFIG,
                decision: decision(),
                decisions: [],
                card: { lane: "stage", stageKey: "develop" },
            }).redoStageKeys
        ).toEqual([]);
    });

    it("warns when another pending change of the spec goes back earlier", () => {
        const earlier = decision({
            eventId: "e0",
            stageKey: "analyze",
            review: { verdict: "change", appliedAt: null },
        });

        const result = decisionReturn({
            config: RUN_CONFIG,
            decision: decision(),
            decisions: [earlier, decision()],
            card: undefined,
        });

        expect(result.stageKey).toBe("analyze");
        expect(result.earlierStageKey).toBe("analyze");
    });

    it("ignores applied changes and other specs", () => {
        const applied = decision({
            eventId: "e0",
            stageKey: "analyze",
            review: {
                verdict: "change",
                appliedAt: "2026-11-27T10:00:00.000Z",
            },
        });
        const other = decision({
            eventId: "e3",
            slug: "beta",
            stageKey: "analyze",
            review: { verdict: "change", appliedAt: null },
        });

        expect(
            decisionReturn({
                config: RUN_CONFIG,
                decision: decision(),
                decisions: [applied, other],
                card: undefined,
            }).earlierStageKey
        ).toBeNull();
    });
});
