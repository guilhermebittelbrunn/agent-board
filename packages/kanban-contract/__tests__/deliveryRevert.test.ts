import { describe, expect, it } from "vitest";
import type { CardLane } from "../src/boardLanes";
import {
    canOfferDeliveryRevert,
    DELIVERY_REVERT_CLAIM_MS,
    DELIVERY_REVERT_REASON_MAX,
    declaredDependents,
    deliveryRevertRefusal,
    deliveryRevertStatus,
    keepsRevertedInDone,
    type RevertibleCard,
    revertDeliverySchema,
} from "../src/deliveryRevert";
import type { PullRequestState } from "../src/pullRequest";

const NOW = new Date("2026-12-24T12:00:00.000Z");

type Revert = NonNullable<RevertibleCard["deliveryRevert"]>;

const revert = (overrides: Partial<Revert> = {}): Revert => ({
    deliveryNumber: 12,
    requestedAt: NOW.toISOString(),
    pullRequest: null,
    error: null,
    ...overrides,
});

const card = (deliveryRevert: Revert | null = null) => ({
    lane: "done" as CardLane,
    pullRequest: { number: 12, state: "merged" as PullRequestState },
    deliveryRevert,
});

const stale = new Date(NOW.getTime() - DELIVERY_REVERT_CLAIM_MS).toISOString();

describe("deliveryRevertStatus", () => {
    it.each([
        ["none", null],
        ["none", revert({ deliveryNumber: 11 })],
        ["requesting", revert()],
        ["stalled", revert({ requestedAt: stale })],
        ["failed", revert({ error: { code: "X" } })],
        ["open", revert({ pullRequest: { state: "open" } })],
        ["closed", revert({ pullRequest: { state: "closed" } })],
        ["merged", revert({ pullRequest: { state: "merged" } })],
    ] as const)("answers %s", (status, stored) => {
        expect(deliveryRevertStatus(card(stored), NOW)).toBe(status);
    });
});

describe("deliveryRevertRefusal", () => {
    it.each([
        ["outside Done", { ...card(), lane: "tasks" as CardLane }],
        ["without a pull request", { ...card(), pullRequest: null }],
        [
            "with a closed pull request",
            {
                ...card(),
                pullRequest: {
                    number: 12,
                    state: "closed" as PullRequestState,
                },
            },
        ],
    ])("refuses a card %s", (_label, input) => {
        expect(deliveryRevertRefusal(input, NOW)).toBe(
            "DELIVERY_NOT_REVERTIBLE"
        );
        expect(canOfferDeliveryRevert(input, NOW)).toBe(false);
    });

    it("refuses a reverted delivery and a request still running", () => {
        expect(
            deliveryRevertRefusal(
                card(revert({ pullRequest: { state: "merged" } })),
                NOW
            )
        ).toBe("DELIVERY_ALREADY_REVERTED");
        expect(deliveryRevertRefusal(card(revert()), NOW)).toBe(
            "DELIVERY_REVERT_IN_PROGRESS"
        );
    });

    it.each([
        ["never asked", null],
        ["stalled", revert({ requestedAt: stale })],
        ["failed", revert({ error: { code: "X" } })],
        ["closed", revert({ pullRequest: { state: "closed" } })],
    ])("offers the action when %s", (_label, stored) => {
        expect(canOfferDeliveryRevert(card(stored), NOW)).toBe(true);
    });

    it("does not offer the action while the revert is open, without refusing it", () => {
        const open = card(revert({ pullRequest: { state: "open" } }));
        expect(deliveryRevertRefusal(open, NOW)).toBeNull();
        expect(canOfferDeliveryRevert(open, NOW)).toBe(false);
    });
});

describe("keepsRevertedInDone", () => {
    it.each([
        ["open", true],
        ["merged", true],
        ["closed", false],
    ] as const)("for a %s revert answers %s", (state, kept) => {
        expect(
            keepsRevertedInDone(card(revert({ pullRequest: { state } })))
        ).toBe(kept);
    });
});

describe("declaredDependents", () => {
    it("lists the cards that declare the dependency, without the discarded ones", () => {
        const dependent = (slug: string, lane: CardLane, on: string[]) => ({
            slug,
            lane,
            spec: { dependsOn: on },
        });
        const cards = [
            dependent("a", "done", []),
            dependent("b", "tasks", ["a"]),
            dependent("c", "discarded", ["a"]),
            dependent("d", "done", ["a"]),
            dependent("e", "tasks", ["x"]),
        ];
        expect(declaredDependents(cards, "a").map((item) => item.slug)).toEqual(
            ["b", "d"]
        );
    });
});

describe("revertDeliverySchema", () => {
    it("trims the reason and limits its length", () => {
        expect(revertDeliverySchema.parse({ reason: "  quebrou  " })).toEqual({
            reason: "quebrou",
        });
        expect(revertDeliverySchema.parse({})).toEqual({});
        expect(
            revertDeliverySchema.safeParse({
                reason: "a".repeat(DELIVERY_REVERT_REASON_MAX + 1),
            }).success
        ).toBe(false);
    });
});
