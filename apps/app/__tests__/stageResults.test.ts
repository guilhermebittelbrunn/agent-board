import type { CardDTO, CardStageResultDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    latestStageResult,
    sortByStageResult,
    stageResultsInColumnOrder,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/stageResults";
import { RUN_CONFIG, runCard } from "./runCardFixtures";

const result = (
    stageKey: string,
    tone: CardStageResultDTO["tone"],
    at: string
): CardStageResultDTO => ({ stageKey, label: `${stageKey} ${tone}`, tone, at });

const withResults = (
    slug: string,
    stageResults?: CardStageResultDTO[]
): CardDTO => runCard(slug, { stageResults });

describe("latestStageResult", () => {
    it("picks the result reported last, and none for a card without any", () => {
        const card = withResults("a", [
            result("analyze", "positive", "2026-11-26T10:00:00.000Z"),
            result("review", "negative", "2026-11-26T12:00:00.000Z"),
            result("develop", "caution", "2026-11-26T11:00:00.000Z"),
        ]);

        expect(latestStageResult(card)?.stageKey).toBe("review");
        expect(latestStageResult(withResults("b"))).toBeNull();
        expect(latestStageResult(withResults("c", []))).toBeNull();
    });
});

describe("stageResultsInColumnOrder", () => {
    it("follows the columns and sends a stage gone from board.yml last", () => {
        const ordered = stageResultsInColumnOrder(
            [
                result("review", "positive", "2026-11-26T10:00:00.000Z"),
                result("old-stage", "neutral", "2026-11-26T09:00:00.000Z"),
                result("analyze", "negative", "2026-11-26T11:00:00.000Z"),
                result("another-gone", "neutral", "2026-11-26T08:00:00.000Z"),
            ],
            RUN_CONFIG
        );

        expect(ordered.map((entry) => entry.stageKey)).toEqual([
            "analyze",
            "review",
            "another-gone",
            "old-stage",
        ]);
    });
});

describe("sortByStageResult", () => {
    const AT = "2026-11-26T10:00:00.000Z";
    const LATER = "2026-11-26T11:00:00.000Z";

    it("orders by tone, newest first on a tie, and leaves cards without result last", () => {
        const cards = [
            withResults("none"),
            withResults("neutral", [result("analyze", "neutral", AT)]),
            withResults("negative", [result("analyze", "negative", AT)]),
            withResults("old-positive", [result("analyze", "positive", AT)]),
            withResults("new-positive", [result("analyze", "positive", LATER)]),
            withResults("caution", [result("analyze", "caution", AT)]),
        ];

        expect(sortByStageResult(cards).map((card) => card.slug)).toEqual([
            "new-positive",
            "old-positive",
            "caution",
            "negative",
            "neutral",
            "none",
        ]);
    });

    it("keeps the board's order on a full tie and does not mutate the input", () => {
        const cards = [withResults("first"), withResults("second")];

        expect(sortByStageResult(cards).map((card) => card.slug)).toEqual([
            "first",
            "second",
        ]);
        expect(cards.map((card) => card.slug)).toEqual(["first", "second"]);
        expect(sortByStageResult(cards)).not.toBe(cards);
    });
});
