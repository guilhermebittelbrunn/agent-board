import type { CardEventDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import { toCycleDetail } from "@/(shared)/lib/cycle-detail";
import type { CycleRecord } from "@/(shared)/mappers/cycle.mapper";

const AT = "2026-11-27T22:00:00.000Z";

const cycle = {
    id: "c1",
    boardId: "b1",
    status: "running",
    endReason: null,
    options: { until: "pull_request", concurrency: 1, onFailure: "skip" },
    items: [
        {
            slug: "alpha",
            cardId: "b1__alpha",
            title: "Alpha",
            status: "running",
            code: null,
            startedAt: AT,
            endedAt: null,
        },
    ],
    startedBy: { userId: "u1", login: "octo" },
    stoppedBy: null,
    pausedAt: null,
    pausedBy: null,
    startedAt: AT,
    finishedAt: null,
    createdAt: AT,
    updatedAt: AT,
    deletedAt: null,
} as CycleRecord;

const report = (overrides: Partial<CardEventDTO> = {}) =>
    ({
        id: "ev1",
        boardId: "b1",
        cardId: "b1__alpha",
        stageKey: "analyze",
        lane: "stage",
        author: { kind: "agent", name: "planejador-tarefa" },
        runId: "r1",
        createdAt: AT,
        updatedAt: AT,
        type: "report",
        markdown: "### Analyze",
        outcome: "success",
        decisions: [
            { decision: "First", rule: "spec", product: true },
            { decision: "Second", rule: "least_impact", product: false },
        ],
        infraPending: ["Set the env.", "Publish the rule."],
        infraPendingDone: {
            1: { byLogin: "octo", at: AT },
        },
        decisionReviews: {
            1: {
                verdict: "agree",
                answer: null,
                byLogin: "octo",
                at: AT,
                appliedAt: null,
                applyCode: null,
            },
        },
        ...overrides,
    }) as CardEventDTO;

describe("toCycleDetail", () => {
    it("numbers each decision and attaches its review", () => {
        const detail = toCycleDetail(cycle, [], [report()]);

        expect(detail.decisions).toMatchObject([
            { eventId: "ev1", index: 0, slug: "alpha", review: null },
            {
                eventId: "ev1",
                index: 1,
                review: { verdict: "agree", byLogin: "octo" },
            },
        ]);
    });

    it("flattens the infra pending of the reports, one entry per text", () => {
        const detail = toCycleDetail(
            cycle,
            [],
            [report({ id: "ev2" } as Partial<CardEventDTO>), report()]
        );

        expect(detail.infraPending.map((item) => item.text)).toEqual([
            "Set the env.",
            "Publish the rule.",
            "Set the env.",
            "Publish the rule.",
        ]);
        expect(detail.infraPending[0]).toMatchObject({
            eventId: "ev2",
            slug: "alpha",
            stageKey: "analyze",
            index: 0,
            done: null,
        });
        expect(detail.infraPending[1]).toMatchObject({
            index: 1,
            done: { byLogin: "octo", at: AT },
        });
    });
});
