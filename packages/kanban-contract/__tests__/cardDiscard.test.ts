import { describe, expect, it } from "vitest";
import {
    cardDiscardRefusal,
    cardReopenRefusal,
    discardCardSchema,
    discardReasonFromSummary,
    reopenCardSchema,
    reopenPlacement,
} from "../src/cardDiscard";
import { DISCARD_REASON_MAX } from "../src/discovery";

const card = (extra: Record<string, unknown> = {}) => ({
    lane: "stage" as const,
    activeRunId: null,
    pullRequest: null,
    discard: null,
    ...extra,
});

describe("discardReasonFromSummary", () => {
    it("takes the first non-empty line without heading marks", () => {
        expect(
            discardReasonFromSummary("\n\n### Nota 3 na Triagem\n\ncorpo")
        ).toBe("Nota 3 na Triagem");
    });

    it("cuts the reason at the limit", () => {
        expect(
            discardReasonFromSummary("a".repeat(DISCARD_REASON_MAX * 2))
        ).toHaveLength(DISCARD_REASON_MAX);
    });

    it("falls back to a fixed text for an empty summary", () => {
        expect(discardReasonFromSummary("  \n# \n")).toBe(
            "Descartado pelo agente."
        );
    });
});

describe("discardCardSchema", () => {
    it("trims the reason and bounds it between 1 and 300 characters", () => {
        expect(discardCardSchema.safeParse({ reason: "  " }).success).toBe(
            false
        );
        expect(
            discardCardSchema.safeParse({
                reason: "a".repeat(DISCARD_REASON_MAX),
            }).success
        ).toBe(true);
        expect(
            discardCardSchema.safeParse({
                reason: "a".repeat(DISCARD_REASON_MAX + 1),
            }).success
        ).toBe(false);
    });

    it("defaults the reopen target to the stage", () => {
        expect(reopenCardSchema.parse({}).target).toBe("stage");
        expect(reopenCardSchema.safeParse({ target: "done" }).success).toBe(
            false
        );
    });
});

describe("cardDiscardRefusal", () => {
    it("accepts Tasks and stage cards", () => {
        expect(cardDiscardRefusal(card())).toBeNull();
        expect(cardDiscardRefusal(card({ lane: "tasks" }))).toBeNull();
    });

    it("refuses a task already merged into a cycle branch", () => {
        expect(
            cardDiscardRefusal(card({ cycleWork: { state: "integrated" } }))
        ).toBe("CARD_INTEGRATED_IN_CYCLE");
        expect(
            cardDiscardRefusal(card({ cycleWork: { state: "left" } }))
        ).toBeNull();
    });

    it("refuses by lane, discard state, run and open pull request, in that order", () => {
        expect(cardDiscardRefusal(card({ lane: "drafts" }))).toBe(
            "CARD_NOT_DISCARDABLE"
        );
        expect(cardDiscardRefusal(card({ lane: "done" }))).toBe(
            "CARD_NOT_DISCARDABLE"
        );
        expect(cardDiscardRefusal(card({ lane: "discarded" }))).toBe(
            "CARD_ALREADY_DISCARDED"
        );
        expect(cardDiscardRefusal(card({ discard: { pending: true } }))).toBe(
            "CARD_ALREADY_DISCARDED"
        );
        expect(cardDiscardRefusal(card({ activeRunId: "r1" }))).toBe(
            "CARD_RUN_ACTIVE"
        );
        expect(
            cardDiscardRefusal(
                card({ activeRunId: "r1", pullRequest: { state: "open" } })
            )
        ).toBe("CARD_RUN_ACTIVE");
        expect(
            cardDiscardRefusal(card({ pullRequest: { state: "open" } }))
        ).toBe("CARD_HAS_OPEN_PULL_REQUEST");
        expect(
            cardDiscardRefusal(card({ pullRequest: { state: "merged" } }))
        ).toBeNull();
    });
});

describe("cardReopenRefusal", () => {
    it("refuses a card that is not discarded", () => {
        expect(cardReopenRefusal(card())).toBe("CARD_NOT_DISCARDED");
    });

    it("accepts a discarded or discarding card without run or open pull request", () => {
        expect(cardReopenRefusal(card({ lane: "discarded" }))).toBeNull();
        expect(
            cardReopenRefusal(card({ discard: { pending: true } }))
        ).toBeNull();
    });

    it("refuses an active run and a discarding card with an open pull request", () => {
        expect(
            cardReopenRefusal(card({ lane: "discarded", activeRunId: "r1" }))
        ).toBe("CARD_RUN_ACTIVE");
        expect(
            cardReopenRefusal(
                card({
                    discard: { pending: true },
                    pullRequest: { state: "open" },
                })
            )
        ).toBe("CARD_HAS_OPEN_PULL_REQUEST");
        expect(
            cardReopenRefusal(
                card({
                    lane: "discarded",
                    pullRequest: { state: "open" },
                })
            )
        ).toBeNull();
    });
});

describe("reopenPlacement", () => {
    const config = { stages: [{ key: "develop" }] } as Parameters<
        typeof reopenPlacement
    >[1];

    it("goes back to the origin stage when it still exists", () => {
        expect(
            reopenPlacement(
                { discard: { stageKey: "develop" } },
                config,
                "stage"
            )
        ).toEqual({ lane: "stage", stageKey: "develop" });
    });

    it("falls back to Tasks when the stage left the board, came from Tasks or Tasks was asked", () => {
        expect(
            reopenPlacement({ discard: { stageKey: "gone" } }, config, "stage")
        ).toEqual({ lane: "tasks" });
        expect(
            reopenPlacement({ discard: { stageKey: null } }, config, "stage")
        ).toEqual({ lane: "tasks" });
        expect(
            reopenPlacement(
                { discard: { stageKey: "develop" } },
                config,
                "tasks"
            )
        ).toEqual({ lane: "tasks" });
    });
});

describe("reopening a split request", () => {
    it("is refused once its drafts exist", () => {
        expect(
            cardReopenRefusal(
                card({
                    lane: "discarded",
                    split: { decidedAt: "2026-12-24T12:00:00.000Z" },
                })
            )
        ).toBe("CARD_SPLIT_NOT_REOPENABLE");
    });
});
