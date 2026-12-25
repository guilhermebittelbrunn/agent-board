/** biome-ignore-all lint/style/noMagicNumbers: ages, limits and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import {
    isStalledDays,
    type StalledCardInput,
    stalledCards,
} from "../src/stalledCards";

const NOW = new Date("2026-12-20T12:00:00.000Z");
const HOUR = 3_600_000;
const ago = (hours: number) =>
    new Date(NOW.getTime() - hours * HOUR).toISOString();

type Input = StalledCardInput & { id: string; updatedAt?: string };

const card = (id: string, overrides: Partial<Input> = {}): Input => ({
    id,
    lane: "stage",
    createdAt: ago(240),
    movedAt: ago(96),
    lastRun: null,
    activeRun: null,
    pullRequest: null,
    ...overrides,
});

const ids = (cards: Input[], days = 3) =>
    stalledCards(cards, NOW, days).map((entry) => entry.card.id);

describe("stalledCards", () => {
    it("takes a card at exactly 72 hours and leaves one a millisecond short", () => {
        const exact = card("exact", { movedAt: ago(72) });
        const short = card("short", {
            movedAt: new Date(NOW.getTime() - 72 * HOUR + 1).toISOString(),
        });

        const found = stalledCards([exact, short], NOW, 3);

        expect(found.map((entry) => entry.card.id)).toEqual(["exact"]);
        expect(found[0]).toMatchObject({ days: 3, lastMovementAt: ago(72) });
    });

    it("ignores a recent updatedAt", () => {
        expect(ids([card("synced", { updatedAt: ago(0) })])).toEqual([
            "synced",
        ]);
    });

    it("counts the end of a run, the run in progress and an opened pull request as movement", () => {
        expect(
            ids([
                card("finished", { lastRun: { finishedAt: ago(1) } }),
                card("claimed", {
                    activeRun: { claimedAt: ago(1), startedAt: null },
                }),
                card("started", {
                    activeRun: { claimedAt: null, startedAt: ago(1) },
                }),
                card("opened", { pullRequest: { openedAt: ago(1) } }),
            ])
        ).toEqual([]);
    });

    it("falls back to the creation date on a card that never moved", () => {
        expect(ids([card("new", { movedAt: null })])).toEqual(["new"]);
    });

    it("keeps drafts and stage cards only", () => {
        expect(
            ids([
                card("tasks", { lane: "tasks" }),
                card("done", { lane: "done" }),
                card("discarded", { lane: "discarded" }),
                card("draft", { lane: "drafts" }),
                card("stage"),
            ])
        ).toEqual(["draft", "stage"]);
    });

    it("takes a card that has been queued for days", () => {
        expect(
            ids([
                card("queued", {
                    activeRun: { claimedAt: null, startedAt: null },
                }),
            ])
        ).toEqual(["queued"]);
    });

    it("leaves out instants in the future and dates it cannot read", () => {
        expect(
            ids([
                card("future", { movedAt: ago(-200) }),
                card("broken", { createdAt: "nope", movedAt: null }),
            ])
        ).toEqual([]);
    });

    it("sorts the longest stopped first without reordering the input", () => {
        const cards = [
            card("four", { movedAt: ago(96) }),
            card("nine", { movedAt: ago(216) }),
        ];

        expect(ids(cards)).toEqual(["nine", "four"]);
        expect(cards.map((entry) => entry.id)).toEqual(["four", "nine"]);
    });
});

describe("isStalledDays", () => {
    it("accepts only the offered limits", () => {
        expect([1, 3, 7, 14].every(isStalledDays)).toBe(true);
        expect([0, 2, -3, Number.NaN, "3"].some(isStalledDays)).toBe(false);
    });
});
