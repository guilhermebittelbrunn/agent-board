import { globalTranslations } from "@repo/internationalization/translations/global";
import type { BoardFlowMetricsDTO } from "@repo/sdk/src/types";
import { describe, expect, it } from "vitest";
import {
    flowFailureRows,
    flowStageRows,
    isFlowMetricsEmpty,
} from "@/app/[locale]/(authenticated)/(common)/(pages)/boards/(components)/flowMetricsRows";

const boardsDictionary =
    globalTranslations["pt-br"].apps.app.pages.common.boards;
const config = {
    stages: [{ key: "analyze", column: "Análise" }],
} as Parameters<typeof flowStageRows>[1];

const stage = (overrides: Partial<BoardFlowMetricsDTO["stages"][number]>) => ({
    stageKey: "analyze",
    succeeded: 0,
    failed: 0,
    retries: 0,
    retriesSucceeded: 0,
    averageDurationMs: null,
    ...overrides,
});

describe("flowStageRows", () => {
    it("names the stage by its column, the spec stage as Drafts and an unknown key as itself", () => {
        const rows = flowStageRows(
            [
                stage({}),
                stage({ stageKey: "spec" }),
                stage({ stageKey: "old" }),
            ],
            config,
            boardsDictionary
        );
        expect(rows.map((row) => row.stage)).toEqual([
            "Análise",
            boardsDictionary.board.columns.drafts,
            "old",
        ]);
    });

    it("writes retries as 'S de T' and a missing duration as no data", () => {
        const [row] = flowStageRows(
            [stage({ retries: 2, retriesSucceeded: 1 })],
            config,
            boardsDictionary
        );
        expect(row?.retries).toBe("1 de 2");
        expect(row?.averageDuration).toBe(
            boardsDictionary.metrics.stages.noDuration
        );
    });

    it("formats the average like the runs tab", () => {
        const [row] = flowStageRows(
            [stage({ averageDurationMs: 125_000 })],
            config,
            boardsDictionary
        );
        expect(row?.averageDuration).toBe("2 min 5 s");
    });
});

describe("flowFailureRows", () => {
    it("labels the reason with the text of the runs tab", () => {
        const [row] = flowFailureRows(
            [{ stageKey: "analyze", endReason: "agent", count: 3 }],
            config,
            boardsDictionary
        );
        expect(row).toMatchObject({
            stage: "Análise",
            reason: boardsDictionary.cardDetail.runs.endReason.agent,
            count: 3,
        });
    });
});

describe("isFlowMetricsEmpty", () => {
    const base = {
        done: 0,
        deliveries: [],
        deliveriesTruncated: false,
        reachedPullRequest: 0,
        answers: 0,
        approvals: 0,
        interventions: { total: 0 },
        failures: [],
        stages: [stage({})],
    } as unknown as BoardFlowMetricsDTO;

    it("is true when nothing happened", () => {
        expect(isFlowMetricsEmpty(base)).toBe(true);
    });

    it("is false once a run or an event is counted", () => {
        expect(
            isFlowMetricsEmpty({ ...base, stages: [stage({ succeeded: 1 })] })
        ).toBe(false);
        expect(isFlowMetricsEmpty({ ...base, answers: 1 })).toBe(false);
    });

    it("is false when only arrivals at the pull request stage or only retries are counted", () => {
        expect(isFlowMetricsEmpty({ ...base, reachedPullRequest: 2 })).toBe(
            false
        );
        expect(
            isFlowMetricsEmpty({ ...base, stages: [stage({ retries: 1 })] })
        ).toBe(false);
    });

    it("is false when the only delivery is a card done by the backlog sync", () => {
        const delivery = {
            cardId: "b1__a",
            slug: "a",
            title: "A",
            deliveredAt: "2026-12-05T10:00:00.000Z",
            pullRequest: null,
            doneBySync: true,
            reverted: false,
            observation: null,
        };
        expect(isFlowMetricsEmpty({ ...base, deliveries: [delivery] })).toBe(
            false
        );
    });

    it("treats a null arrival count as empty", () => {
        expect(isFlowMetricsEmpty({ ...base, reachedPullRequest: null })).toBe(
            true
        );
    });
});
