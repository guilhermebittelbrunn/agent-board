import { describe, expect, it } from "vitest";
import {
    type CardFilter,
    type CardFilterTarget,
    EMPTY_CARD_FILTER,
    filterCards,
    isCardFilterActive,
    normalizeCardFilter,
} from "../src/cardFilter";

type TestCard = CardFilterTarget & { slug: string };

const pullRequest = (
    overrides: Partial<NonNullable<TestCard["pullRequest"]>> = {}
): NonNullable<TestCard["pullRequest"]> =>
    ({
        state: "open",
        draft: false,
        mergeability: "clean",
        behindBy: null,
        checks: [],
        headSha: null,
        reviewsSummary: null,
        ...overrides,
    }) as NonNullable<TestCard["pullRequest"]>;

const card = (slug: string, overrides: Partial<TestCard> = {}): TestCard => ({
    slug,
    lane: "stage",
    stageKey: "develop",
    state: "idle",
    activeRunId: null,
    pendingAsk: null,
    lastRun: null,
    activeRun: null,
    pullRequest: null,
    cycleId: null,
    ...overrides,
});

const filter = (overrides: Partial<CardFilter>): CardFilter => ({
    ...EMPTY_CARD_FILTER,
    ...overrides,
});

const slugs = (cards: TestCard[]) => cards.map((item) => item.slug);

const running = card("running", {
    state: "running",
    activeRunId: "r1",
    activeRun: {
        id: "r1",
        phase: "running",
        runnerName: "m",
        claimedAt: null,
        startedAt: null,
        notBefore: null,
    } as TestCard["activeRun"],
});
const queued = card("queued", { state: "queued", activeRunId: "r2" });
const failed = card("failed", { state: "failed" });
const asking = card("asking", {
    state: "failed",
    pendingAsk: { eventId: "e", stageKey: "develop", count: 1 },
});
const failedWithPr = card("failed-pr", {
    state: "failed",
    pullRequest: pullRequest(),
});
const readyToMerge = card("ready", { pullRequest: pullRequest() });
const merged = card("merged", {
    pullRequest: pullRequest({ state: "merged" }),
});
const idle = card("idle");
const NO_CHECKS = { requireChecks: false };
const all = [
    running,
    queued,
    failed,
    asking,
    failedWithPr,
    readyToMerge,
    merged,
    idle,
];

describe("filterCards", () => {
    it("turn you follows requested changes while no run is on the card", () => {
        const asked = pullRequest({
            draft: true,
            reviewsSummary: "changes_requested",
        });
        const cards = [
            card("asked", { pullRequest: asked }),
            card("fixing", {
                pullRequest: asked,
                state: "running",
                activeRunId: "r3",
            }),
        ];

        expect(slugs(filterCards(cards, filter({ turns: ["you"] })))).toEqual([
            "asked",
        ]);
    });

    it("keeps every card in order when the filter is empty", () => {
        expect(slugs(filterCards(all, EMPTY_CARD_FILTER))).toEqual(slugs(all));
    });

    it("turn you matches questions, failures and merges, not the runner", () => {
        expect(
            slugs(filterCards(all, filter({ turns: ["you"] }), NO_CHECKS))
        ).toEqual(["failed", "asking", "failed-pr", "ready"]);
    });

    it("turn runner includes the queued run waiting for a runner", () => {
        expect(slugs(filterCards(all, filter({ turns: ["runner"] })))).toEqual([
            "running",
            "queued",
        ]);
    });

    it("status running excludes the queued card", () => {
        expect(
            slugs(filterCards(all, filter({ statuses: ["running"] })))
        ).toEqual(["running"]);
    });

    it("status waiting uses the displayed state, failed excludes a card with a question", () => {
        expect(
            slugs(filterCards(all, filter({ statuses: ["waiting"] })))
        ).toEqual(["asking"]);
        expect(
            slugs(filterCards(all, filter({ statuses: ["failed"] })))
        ).toEqual(["failed", "failed-pr"]);
    });

    it("status pull request open ignores merged and missing pull requests", () => {
        expect(
            slugs(filterCards(all, filter({ statuses: ["pull_request_open"] })))
        ).toEqual(["failed-pr", "ready"]);
    });

    it("ORs values of one field", () => {
        expect(
            slugs(
                filterCards(
                    all,
                    filter({ statuses: ["failed", "pull_request_open"] })
                )
            )
        ).toEqual(["failed", "failed-pr", "ready"]);
    });

    it("ANDs different fields", () => {
        expect(
            slugs(
                filterCards(
                    all,
                    filter({ turns: ["you"], statuses: ["failed"] }),
                    NO_CHECKS
                )
            )
        ).toEqual(["failed", "failed-pr"]);
        expect(
            slugs(
                filterCards(
                    all,
                    filter({
                        turns: ["you"],
                        statuses: ["pull_request_open"],
                    }),
                    NO_CHECKS
                )
            )
        ).toEqual(["failed-pr", "ready"]);
    });

    it("matches the cycle of the card and ANDs it with the rest", () => {
        const inCycle = card("in-cycle", { cycleId: "c1", state: "failed" });
        const other = card("other", { cycleId: "c2", state: "failed" });
        const cards = [inCycle, other, idle];
        expect(slugs(filterCards(cards, filter({ cycleIds: ["c1"] })))).toEqual(
            ["in-cycle"]
        );
        expect(
            slugs(
                filterCards(
                    cards,
                    filter({ cycleIds: ["c1", "c2"], statuses: ["failed"] })
                )
            )
        ).toEqual(["in-cycle", "other"]);
    });

    it("cycleIdOf replaces card.cycleId", () => {
        const cards = [idle, card("with-cycle", { cycleId: "c1" })];
        expect(
            slugs(
                filterCards(cards, filter({ cycleIds: ["c9"] }), {
                    cycleIdOf: (item) => (item.slug === "idle" ? "c9" : null),
                })
            )
        ).toEqual(["idle"]);
    });

    it("requireChecks changes whether a merge-ready card is the person's turn", () => {
        const needsChecks = [readyToMerge];
        expect(
            filterCards(needsChecks, filter({ turns: ["you"] }), {
                requireChecks: true,
            })
        ).toHaveLength(0);
        expect(
            filterCards(needsChecks, filter({ turns: ["you"] }), {
                requireChecks: false,
            })
        ).toHaveLength(1);
    });
});

describe("normalizeCardFilter", () => {
    it("drops unknown values, dedupes and orders by contract order", () => {
        expect(
            normalizeCardFilter({
                turns: ["runner", "xyz", "you", "you"],
                statuses: ["failed", "running", "nope"],
                cycleIds: [" c1 ", "c1", "", "c2"],
            })
        ).toEqual({
            turns: ["you", "runner"],
            statuses: ["running", "failed"],
            cycleIds: ["c1", "c2"],
        });
    });
});

describe("isCardFilterActive", () => {
    it("is inactive only when every field is empty", () => {
        expect(isCardFilterActive(EMPTY_CARD_FILTER)).toBe(false);
        expect(isCardFilterActive(filter({ cycleIds: ["c1"] }))).toBe(true);
    });
});
