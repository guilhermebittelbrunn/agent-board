import type {
    CardChangesDTO,
    CardDTO,
    CardLiveActivityDTO,
} from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    applyLiveActivity,
    mergeCardChanges,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/mergeCardChanges";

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

describe("applyLiveActivity", () => {
    const action = (overrides: Partial<CardLiveActivityDTO> = {}) => ({
        cardId: "a",
        runId: "r1",
        name: "Bash",
        detail: "pnpm test",
        subagent: false,
        at: "2026-12-19T14:00:00.000Z",
        ...overrides,
    });
    const running = (slug: string, extra: Partial<CardDTO> = {}) =>
        ({
            ...card(slug),
            id: slug,
            activeRunId: `r-${slug}`,
            ...extra,
        }) as CardDTO;

    it("keeps the very same array when the runs were not read", () => {
        const cards = [running("a")];

        expect(applyLiveActivity(cards, null)).toBe(cards);
        expect(applyLiveActivity(cards, undefined)).toBe(cards);
    });

    it("keeps the same array and objects when the action did not change", () => {
        const cards = [running("a", { activeRunId: "r1" })];
        const first = applyLiveActivity(cards, [action()]);

        expect(applyLiveActivity(first, [action()])).toBe(first);
    });

    it("replaces only the card whose action changed", () => {
        const cards = [
            running("a", { activeRunId: "r1" }),
            running("b", { activeRunId: "r2" }),
        ];
        const first = applyLiveActivity(cards, [
            action(),
            action({ cardId: "b", runId: "r2" }),
        ]);
        const next = applyLiveActivity(first, [
            action({ detail: "pnpm lint", at: "2026-12-19T14:01:00.000Z" }),
            action({ cardId: "b", runId: "r2" }),
        ]);

        expect(next[0].liveActivity?.detail).toBe("pnpm lint");
        expect(next[1]).toBe(first[1]);
    });

    it("drops the action of another run and of a card without a live run", () => {
        const cards = [
            running("a", { activeRunId: "r1" }),
            running("b", { activeRunId: "r2" }),
        ];
        const first = applyLiveActivity(cards, [
            action(),
            action({ cardId: "b", runId: "r2" }),
        ]);
        const next = applyLiveActivity(first, [action({ runId: "old-run" })]);

        expect(next[0].liveActivity).toBeNull();
        expect(next[1].liveActivity).toBeNull();
    });
});
