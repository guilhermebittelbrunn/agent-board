/** biome-ignore-all lint/style/noMagicNumbers: counts, durations and instants are the fixtures of these cases; naming each one would hide what the case proves. */
import { describe, expect, it } from "vitest";
import { CARD_ACTIONS } from "../src/cardEvent";
import {
    type ComputeFlowMetricsInput,
    computeFlowMetrics,
    flowMetricsDays,
    flowMetricsQueryStart,
    isFlowMetricsPeriod,
    personEventGroup,
    zonedDateKey,
} from "../src/flowMetrics";

const NOW = new Date("2026-12-05T20:52:00.000Z");
const SAO_PAULO = "America/Sao_Paulo";

const run = (
    overrides: Partial<ComputeFlowMetricsInput["runs"][number]> = {}
): ComputeFlowMetricsInput["runs"][number] => ({
    kind: "card",
    cardId: "c1",
    stageKey: "analyze",
    trigger: "drag",
    status: "finished",
    outcome: "success",
    endReason: "agent",
    claimedAt: null,
    startedAt: "2026-12-05T10:00:00.000Z",
    finishedAt: "2026-12-05T10:10:00.000Z",
    ...overrides,
});

const doneCard = (
    overrides: Partial<ComputeFlowMetricsInput["doneCards"][number]> = {}
): ComputeFlowMetricsInput["doneCards"][number] => ({
    id: "b1__card",
    slug: "card",
    title: "Card",
    movedAt: "2026-12-05T09:00:00.000Z",
    doneBySync: false,
    deletedAt: null,
    pullRequest: null,
    ...overrides,
});

const mergedPr = (closedAt: string) => ({
    number: 7,
    url: "https://github.com/o/r/pull/7",
    state: "merged" as const,
    closedAt,
});

const compute = (overrides: Partial<ComputeFlowMetricsInput> = {}) =>
    computeFlowMetrics({
        now: NOW,
        period: 7,
        timeZone: "UTC",
        stageKeys: ["analyze", "develop", "pr"],
        pullRequestStageKey: "pr",
        runs: [],
        personEvents: [],
        doneCards: [],
        cycleStarts: [],
        truncated: false,
        doneCardsTruncated: false,
        ...overrides,
    });

describe("personEventGroup", () => {
    it("classifies every card action", () => {
        const groups = Object.fromEntries(
            CARD_ACTIONS.map((action) => [
                action,
                personEventGroup({ type: "action", action }),
            ])
        );
        expect(groups).toEqual({
            move: "intervention",
            trigger: "intervention",
            rerun: "intervention",
            continue_stage: "intervention",
            stop: "intervention",
            approve_stage: "approval",
            approve_spec: "approval",
            discard_spec: "approval",
            spec_split: "approval",
            infra_pending_done: null,
            infra_pending_reopened: null,
            suggestion_drafted: null,
            suggestion_dismissed: null,
        });
    });

    it("counts an answer apart and ignores other events", () => {
        expect(personEventGroup({ type: "answer", action: null })).toBe(
            "answer"
        );
        expect(personEventGroup({ type: "comment", action: null })).toBeNull();
    });
});

describe("period and days", () => {
    it("accepts only 7 and 30", () => {
        expect(isFlowMetricsPeriod(7)).toBe(true);
        expect(isFlowMetricsPeriod(30)).toBe(true);
        expect(isFlowMetricsPeriod(14)).toBe(false);
    });

    it("reads the day in the zone of the reader", () => {
        const instant = new Date("2026-12-06T02:30:00.000Z");
        expect(zonedDateKey(instant, SAO_PAULO)).toBe("2026-12-05");
        expect(zonedDateKey(instant, "UTC")).toBe("2026-12-06");
    });

    it("lists the days ending today, oldest first", () => {
        expect(flowMetricsDays(NOW, 7, "UTC")).toEqual([
            "2026-11-29",
            "2026-11-30",
            "2026-12-01",
            "2026-12-02",
            "2026-12-03",
            "2026-12-04",
            "2026-12-05",
        ]);
    });

    it("starts the query one day before the period", () => {
        expect(flowMetricsQueryStart(NOW, 7).toISOString()).toBe(
            "2026-11-27T20:52:00.000Z"
        );
    });
});

describe("computeFlowMetrics", () => {
    it("counts a continuation as an intervention", () => {
        const result = compute({
            timeZone: SAO_PAULO,
            personEvents: [
                {
                    type: "action",
                    action: "continue_stage",
                    createdAt: "2026-12-05T15:00:00.000Z",
                },
            ],
        });
        expect(result.interventions.byKind.continue_stage).toBe(1);
        expect(result.interventions.total).toBe(1);
    });

    it("counts an intervention at 02:30Z on the previous local day", () => {
        const result = compute({
            timeZone: SAO_PAULO,
            personEvents: [
                {
                    type: "action",
                    action: "move",
                    createdAt: "2026-12-05T02:30:00.000Z",
                },
            ],
        });
        expect(result.interventions.byKind.move).toBe(1);
        expect(result.daysWithoutIntervention).toBe(6);
        expect(result.lastDay).toBe("2026-12-05");
    });

    it("keeps answers and approvals out of the days without intervention", () => {
        const result = compute({
            personEvents: [
                {
                    type: "answer",
                    action: null,
                    createdAt: "2026-12-05T10:00:00.000Z",
                },
                {
                    type: "action",
                    action: "approve_spec",
                    createdAt: "2026-12-04T10:00:00.000Z",
                },
                {
                    type: "action",
                    action: "trigger",
                    createdAt: "2026-12-05T11:00:00.000Z",
                },
            ],
        });
        expect(result.answers).toBe(1);
        expect(result.approvals).toBe(1);
        expect(result.interventions.total).toBe(1);
        expect(result.daysWithoutIntervention).toBe(6);
        expect(result.days).toBe(7);
    });

    it("counts a manual cycle as an intervention", () => {
        const result = compute({
            cycleStarts: [{ createdAt: "2026-12-03T10:00:00.000Z" }],
        });
        expect(result.interventions.byKind.cycle_start).toBe(1);
        expect(result.daysWithoutIntervention).toBe(6);
    });

    it("drops records before the first day", () => {
        const result = compute({
            personEvents: [
                {
                    type: "action",
                    action: "stop",
                    createdAt: "2026-11-28T23:00:00.000Z",
                },
            ],
            runs: [run({ finishedAt: "2026-11-28T10:00:00.000Z" })],
            doneCards: [doneCard({ movedAt: "2026-11-28T10:00:00.000Z" })],
        });
        expect(result.interventions.total).toBe(0);
        expect(result.done).toBe(0);
        expect(result.stages.every((stage) => stage.succeeded === 0)).toBe(
            true
        );
    });

    it("counts cards that reached the pull request stage once, without follow-ups", () => {
        const result = compute({
            runs: [
                run({ cardId: "a", stageKey: "pr" }),
                run({ cardId: "a", stageKey: "pr", trigger: "retry" }),
                run({ cardId: "b", stageKey: "pr", trigger: "pr_comment" }),
                run({ cardId: "c", stageKey: "pr", trigger: "pr_conflict" }),
                run({ cardId: "d", stageKey: "pr", trigger: "pr_checks" }),
                run({ cardId: "e", stageKey: "develop" }),
            ],
        });
        expect(result.reachedPullRequest).toBe(1);
    });

    it("does not count a card whose only pull request run repeats the stage", () => {
        const result = compute({
            runs: [
                run({ cardId: "a", stageKey: "pr", trigger: "retry" }),
                run({ cardId: "b", stageKey: "pr", trigger: "usage_limit" }),
                run({ cardId: "c", stageKey: "pr", trigger: "rerun" }),
                run({ cardId: "d", stageKey: "pr", trigger: "answer" }),
            ],
        });
        expect(result.reachedPullRequest).toBe(0);
    });

    it("returns null for a board without a pull request stage", () => {
        expect(
            compute({
                pullRequestStageKey: null,
                runs: [run({ stageKey: "pr" })],
            }).reachedPullRequest
        ).toBeNull();
    });

    it("leaves discovery runs out of every number", () => {
        const result = compute({
            runs: [run({ kind: "discovery", outcome: "failed" })],
        });
        expect(result.failures).toEqual([]);
        expect(result.stages.every((stage) => stage.failed === 0)).toBe(true);
    });

    it("groups failures by stage and reason, falling back to agent", () => {
        const result = compute({
            runs: [
                run({ outcome: "failed", endReason: null }),
                run({ outcome: "failed", endReason: "agent" }),
                run({ outcome: "failed", endReason: "no_runner" }),
                run({
                    stageKey: "develop",
                    outcome: "failed",
                    endReason: "timeout",
                }),
                run({
                    stageKey: "develop",
                    outcome: "failed",
                    endReason: "timeout",
                }),
                run({ outcome: "failed", endReason: "timeout" }),
            ],
        });
        expect(result.failures).toEqual([
            { stageKey: "analyze", endReason: "agent", count: 2 },
            { stageKey: "develop", endReason: "timeout", count: 2 },
            { stageKey: "analyze", endReason: "no_runner", count: 1 },
            { stageKey: "analyze", endReason: "timeout", count: 1 },
        ]);
        expect(result.stages[0]?.failed).toBe(4);
    });

    it("counts retries and the ones that succeeded", () => {
        const result = compute({
            runs: [
                run({ trigger: "retry", outcome: "failed" }),
                run({ trigger: "retry", outcome: "success" }),
                run({ trigger: "rerun", outcome: "success" }),
            ],
        });
        expect(result.stages[0]).toMatchObject({
            retries: 2,
            retriesSucceeded: 1,
            succeeded: 2,
        });
    });

    it("averages only successful runs that have a duration", () => {
        const result = compute({
            runs: [
                run({
                    startedAt: "2026-12-05T10:00:00.000Z",
                    finishedAt: "2026-12-05T10:01:00.000Z",
                }),
                run({
                    startedAt: "2026-12-05T10:00:00.000Z",
                    finishedAt: "2026-12-05T10:03:00.000Z",
                }),
                run({ startedAt: null }),
                run({
                    outcome: "failed",
                    startedAt: "2026-12-05T10:00:00.000Z",
                    finishedAt: "2026-12-05T11:00:00.000Z",
                }),
            ],
        });
        expect(result.stages[0]?.averageDurationMs).toBe(120_000);
        expect(result.stages[1]?.averageDurationMs).toBeNull();
    });

    it("leaves out cards done by sync and deleted ones", () => {
        const movedAt = "2026-12-05T09:00:00.000Z";
        const result = compute({
            doneCards: [
                doneCard({ movedAt }),
                doneCard({ movedAt, doneBySync: true }),
                doneCard({ movedAt, deletedAt: movedAt }),
            ],
        });
        expect(result.done).toBe(1);
    });

    it("counts a reverted delivery and marks it", () => {
        const movedAt = "2026-12-05T09:00:00.000Z";
        const result = compute({
            doneCards: [
                doneCard({
                    movedAt,
                    pullRequest: mergedPr(movedAt),
                    deliveryRevert: {
                        deliveryNumber: 7,
                        requestedAt: movedAt,
                        pullRequest: { state: "merged" },
                        error: null,
                    },
                }),
            ],
        });
        expect(result.done).toBe(1);
        expect(result.deliveries[0]?.reverted).toBe(true);
    });

    it("lists the board stages in order, then unknown keys alphabetically", () => {
        const result = compute({
            runs: [run({ stageKey: "zeta" }), run({ stageKey: "alpha" })],
        });
        expect(result.stages.map((stage) => stage.stageKey)).toEqual([
            "analyze",
            "develop",
            "pr",
            "alpha",
            "zeta",
        ]);
    });

    it("passes truncated through", () => {
        expect(compute({ truncated: true }).truncated).toBe(true);
    });

    describe("deliveries", () => {
        it("lists the cards done in the period, with sync ones, and leaves out deleted and out-of-period ones", () => {
            const result = compute({
                doneCards: [
                    doneCard({ slug: "a" }),
                    doneCard({ slug: "sync", doneBySync: true }),
                    doneCard({
                        slug: "deleted",
                        deletedAt: "2026-12-05T10:00:00.000Z",
                    }),
                    doneCard({
                        slug: "old",
                        movedAt: "2026-11-20T10:00:00.000Z",
                    }),
                ],
            });
            expect(result.deliveries.map((item) => item.slug)).toEqual([
                "a",
                "sync",
            ]);
            expect(result.done).toBe(1);
            expect(result.deliveries[1]?.doneBySync).toBe(true);
        });

        it("dates a merged pull request by its merge and anything else by the move to Done", () => {
            const result = compute({
                doneCards: [
                    doneCard({
                        slug: "merged",
                        pullRequest: mergedPr("2026-12-04T08:00:00.000Z"),
                    }),
                    doneCard({
                        slug: "open",
                        pullRequest: {
                            ...mergedPr("2026-12-04T08:00:00.000Z"),
                            state: "open",
                            closedAt: null,
                        },
                    }),
                    doneCard({ slug: "none" }),
                ],
            });
            const byslug = Object.fromEntries(
                result.deliveries.map((item) => [item.slug, item])
            );
            expect(byslug.merged?.deliveredAt).toBe("2026-12-04T08:00:00.000Z");
            expect(byslug.merged?.pullRequest).toEqual({
                number: 7,
                url: "https://github.com/o/r/pull/7",
                merged: true,
            });
            expect(byslug.open?.deliveredAt).toBe("2026-12-05T09:00:00.000Z");
            expect(byslug.open?.pullRequest?.merged).toBe(false);
            expect(byslug.none?.pullRequest).toBeNull();
            expect(byslug.none?.observation).toBeNull();
        });

        it("orders by delivery date, then slug", () => {
            const result = compute({
                doneCards: [
                    doneCard({ slug: "b" }),
                    doneCard({
                        slug: "late",
                        pullRequest: mergedPr("2026-12-05T12:00:00.000Z"),
                    }),
                    doneCard({ slug: "a" }),
                    doneCard({
                        slug: "early",
                        pullRequest: mergedPr("2026-12-03T12:00:00.000Z"),
                    }),
                ],
            });
            expect(result.deliveries.map((item) => item.slug)).toEqual([
                "early",
                "a",
                "b",
                "late",
            ]);
        });

        it("keeps the 50 most recent and flags the cut", () => {
            const doneCards = Array.from({ length: 51 }, (_, index) =>
                doneCard({
                    slug: `card-${String(index).padStart(2, "0")}`,
                    movedAt: new Date(
                        Date.parse("2026-12-05T00:00:00.000Z") + index * 60_000
                    ).toISOString(),
                })
            );
            const result = compute({ doneCards });
            expect(result.deliveries).toHaveLength(50);
            expect(result.deliveries[0]?.slug).toBe("card-01");
            expect(result.deliveriesTruncated).toBe(true);
        });

        it("flags the cut when the read of done cards hit its ceiling", () => {
            expect(compute().deliveriesTruncated).toBe(false);
            expect(
                compute({ doneCardsTruncated: true }).deliveriesTruncated
            ).toBe(true);
        });
    });
});
