import { describe, expect, it } from "vitest";
import type { CardBlocker } from "../src/backlogApproval";
import {
    isHeldByDependencies,
    isStartOnReleaseDue,
    releasedCards,
} from "../src/startOnRelease";

const pending: CardBlocker = {
    reason: "dependency_pending",
    slug: "a",
    status: "approved",
};
const missing: CardBlocker = { reason: "dependency_missing", slug: "z" };

const card = (patch: Record<string, unknown> = {}) => ({
    id: "b__x",
    lane: "tasks" as const,
    orphan: false,
    ready: true,
    activeRunId: null,
    cycleId: null,
    blockers: [] as CardBlocker[],
    startOnRelease: {},
    ...patch,
});

describe("isHeldByDependencies", () => {
    it("accepts pending and missing dependencies", () => {
        expect(
            isHeldByDependencies(card({ blockers: [pending, missing] }))
        ).toBe(true);
    });

    it.each([
        ["no blocker", {}],
        [
            "a status blocker",
            { blockers: [{ reason: "status_blocked", status: "deferred" }] },
        ],
        [
            "a dependency and another blocker",
            {
                blockers: [
                    pending,
                    { reason: "status_blocked", status: "deferred" },
                ],
            },
        ],
        ["an orphan", { blockers: [pending], orphan: true }],
        ["a card outside Tasks", { blockers: [pending], lane: "stage" }],
    ])("refuses %s", (_label, patch) => {
        expect(isHeldByDependencies(card(patch))).toBe(false);
    });
});

describe("isStartOnReleaseDue", () => {
    it("takes a marked, ready, idle card in Tasks", () => {
        expect(isStartOnReleaseDue(card())).toBe(true);
    });

    it.each([
        ["no mark", { startOnRelease: null }],
        ["not ready", { ready: false }],
        ["a live run", { activeRunId: "r1" }],
        ["a cycle", { cycleId: "c1" }],
        ["an orphan", { orphan: true }],
        ["another lane", { lane: "done" }],
    ])("refuses %s", (_label, patch) => {
        expect(isStartOnReleaseDue(card(patch))).toBe(false);
    });
});

describe("releasedCards", () => {
    it("answers the cards that lost their last dependency blocker", () => {
        const previous = [
            card({ id: "freed", blockers: [pending] }),
            card({ id: "still", blockers: [pending, missing] }),
            card({ id: "never" }),
            card({ id: "delivered", blockers: [pending] }),
        ];
        const current = [
            card({ id: "freed" }),
            card({ id: "still", blockers: [missing] }),
            card({ id: "never" }),
            card({ id: "delivered", lane: "done" }),
        ];

        expect(releasedCards(previous, current).map(({ id }) => id)).toEqual([
            "freed",
        ]);
    });
});
