import type { CardChangesDTO, CardDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import { mergeCardChanges } from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/mergeCardChanges";

const card = (slug: string, title = slug) => ({ slug, title }) as CardDTO;

const answer = (
    mode: CardChangesDTO["meta"]["mode"],
    cards: CardDTO[] = [],
    removedSlugs: string[] = []
): CardChangesDTO => ({
    cards,
    meta: {
        revision: 2,
        at: "2026-11-29T20:00:00.000Z",
        mode,
        removedSlugs,
        dispatchPause: null,
    },
});

describe("mergeCardChanges", () => {
    const current = [card("a"), card("b"), card("c")];

    it("keeps the very same array when nothing changed", () => {
        expect(mergeCardChanges(current, answer("unchanged"))).toBe(current);
    });

    it("replaces by slug, appends the new card and drops the removed one", () => {
        const merged = mergeCardChanges(
            current,
            answer("changes", [card("b", "B moved"), card("d")], ["c"])
        );

        expect(merged.map((item) => [item.slug, item.title])).toEqual([
            ["a", "a"],
            ["b", "B moved"],
            ["d", "d"],
        ]);
    });

    it("does not bring back a card removed in the same answer", () => {
        const merged = mergeCardChanges(
            current,
            answer("changes", [card("e")], ["e"])
        );

        expect(merged.map((item) => item.slug)).toEqual(["a", "b", "c"]);
    });

    it("takes a full answer as it is, and any answer when there is nothing yet", () => {
        const full = [card("z")];

        expect(mergeCardChanges(current, answer("full", full))).toBe(full);
        expect(mergeCardChanges(undefined, answer("changes", full))).toBe(full);
    });
});
