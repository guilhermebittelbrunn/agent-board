import { describe, expect, it } from "vitest";
import {
    type CardLastRun,
    type CardRunActionsInput,
    type CardTurnInput,
    cardRunActions,
    cardTurn,
    isRetryableFailure,
    LAST_RUN_SUMMARY_MAX,
    retryBackoffMs,
    runSummaryHeadline,
    truncateRunSummary,
} from "../src/run";

const lastRun = (overrides: Partial<CardLastRun> = {}): CardLastRun => ({
    id: "r1",
    stageKey: "analyze",
    status: "finished",
    outcome: "success",
    endReason: "agent",
    stoppedByLogin: null,
    finishedAt: "2026-11-26T10:00:00.000Z",
    ...overrides,
});

const card = (
    overrides: Partial<CardRunActionsInput> = {}
): CardRunActionsInput => ({
    lane: "stage",
    stageKey: "analyze",
    state: "idle",
    activeRunId: null,
    pendingAsk: null,
    lastRun: null,
    ...overrides,
});

const operator = { canTrigger: true, executorAvailable: true };
const none = { rerun: false, stop: false, approve: false };

describe("cardRunActions", () => {
    it("only offers to stop a card with an active run", () => {
        expect(
            cardRunActions(
                card({ activeRunId: "r1", state: "running" }),
                operator
            )
        ).toEqual({ rerun: false, stop: true, approve: false });
        expect(
            cardRunActions(
                card({ activeRunId: "r1", state: "queued" }),
                operator
            )
        ).toEqual({ rerun: false, stop: true, approve: false });
    });

    it("offers to run a failed card again", () => {
        expect(
            cardRunActions(
                card({
                    state: "failed",
                    lastRun: lastRun({ outcome: "failed" }),
                }),
                operator
            )
        ).toEqual({ rerun: true, stop: false, approve: false });
    });

    it("offers to run a stopped card again", () => {
        expect(
            cardRunActions(
                card({
                    lastRun: lastRun({
                        status: "stopped",
                        outcome: null,
                        endReason: "stopped",
                        stoppedByLogin: "octo",
                    }),
                }),
                operator
            ).rerun
        ).toBe(true);
    });

    it("offers to run again a card waiting without a pending question", () => {
        expect(
            cardRunActions(card({ state: "waiting_input" }), operator).rerun
        ).toBe(true);
        expect(
            cardRunActions(
                card({
                    state: "waiting_input",
                    pendingAsk: {
                        eventId: "e1",
                        stageKey: "analyze",
                        count: 1,
                    },
                }),
                operator
            )
        ).toEqual(none);
    });

    it("offers approval when the previous stage succeeded and the card waits in the next one", () => {
        expect(
            cardRunActions(
                card({
                    stageKey: "develop",
                    lastRun: lastRun({ stageKey: "analyze" }),
                }),
                operator
            )
        ).toEqual({ rerun: false, stop: false, approve: true });
    });

    it("offers to run a stage card that never ran", () => {
        expect(cardRunActions(card(), operator).rerun).toBe(true);
    });

    it("offers nothing to a stage card idle after its own successful run", () => {
        expect(cardRunActions(card({ lastRun: lastRun() }), operator)).toEqual(
            none
        );
    });

    it("offers nothing outside the stage columns", () => {
        expect(
            cardRunActions(card({ lane: "tasks", stageKey: null }), operator)
        ).toEqual(none);
        expect(
            cardRunActions(
                card({ lane: "done", stageKey: null, state: "failed" }),
                operator
            )
        ).toEqual(none);
    });

    it("offers to run a spec draft again, but never approval between rounds", () => {
        const draft = card({ lane: "drafts", stageKey: "spec" });

        expect(cardRunActions(draft, operator).rerun).toBe(true);
        expect(
            cardRunActions({ ...draft, state: "failed" }, operator).rerun
        ).toBe(true);
        expect(
            cardRunActions(
                { ...draft, lastRun: lastRun({ stageKey: "analyze" }) },
                operator
            ).approve
        ).toBe(false);
    });

    it("offers nothing to who cannot trigger, nor without an executor", () => {
        const failed = card({ state: "failed" });
        const running = card({ activeRunId: "r1", state: "running" });

        for (const options of [
            { canTrigger: false, executorAvailable: true },
            { canTrigger: true, executorAvailable: false },
        ]) {
            expect(cardRunActions(failed, options)).toEqual(none);
            expect(cardRunActions(running, options)).toEqual(none);
        }
    });
});

describe("isRetryableFailure", () => {
    it("repeats an agent failure, a failed dispatch, a timeout, a run no runner took and a run whose runner went silent", () => {
        for (const endReason of [
            "agent",
            "dispatch_failed",
            "timeout",
            "no_runner",
            "runner_lost",
        ] as const) {
            expect(isRetryableFailure("failed", endReason)).toBe(true);
        }
    });

    it("does not repeat a failure that needs a person", () => {
        for (const endReason of [
            "turn_limit",
            "no_credential",
            "runner_outdated",
            "cloud_unauthorized",
            "cloud_rate_limited",
            "stopped",
        ] as const) {
            expect(isRetryableFailure("failed", endReason)).toBe(false);
        }
    });

    it("does not repeat an outcome that is not a failure", () => {
        for (const outcome of [
            "success",
            "needs_input",
            "needs_rework",
        ] as const) {
            expect(isRetryableFailure(outcome, "agent")).toBe(false);
        }
    });
});

describe("retryBackoffMs", () => {
    it("waits longer on each retry and stays at the last wait after the third", () => {
        const HALF_MINUTE_MS = 30_000;
        const TWO_MINUTES_MS = 120_000;
        const FIVE_MINUTES_MS = 300_000;
        const attempts = Array.from({ length: 4 }, (_, index) => index + 1);

        expect(attempts.map(retryBackoffMs)).toEqual([
            HALF_MINUTE_MS,
            TWO_MINUTES_MS,
            FIVE_MINUTES_MS,
            FIVE_MINUTES_MS,
        ]);
    });
});

describe("run summaries", () => {
    it("cuts a long report at the limit", () => {
        const cut = truncateRunSummary("x".repeat(LAST_RUN_SUMMARY_MAX + 10));
        expect(cut).toHaveLength(LAST_RUN_SUMMARY_MAX);
        expect(cut.endsWith("…")).toBe(true);
        expect(truncateRunSummary("  curto  ")).toBe("curto");
    });

    it("reads the first line without the heading marks", () => {
        expect(
            runSummaryHeadline(
                "\n### /develop — falhou\n\n**O que foi feito:** x"
            )
        ).toBe("/develop — falhou");
        expect(runSummaryHeadline("   ")).toBeNull();
        expect(runSummaryHeadline(null)).toBeNull();
    });
});

describe("cardTurn", () => {
    const turnCard = (
        overrides: Partial<CardTurnInput> = {}
    ): CardTurnInput => ({
        ...card(),
        pullRequest: null,
        ...overrides,
    });
    const activeRun = (phase: "queued" | "waiting_runner" | "running") => ({
        id: "r1",
        phase,
        runnerName: null,
        claimedAt: null,
        startedAt: null,
        notBefore: null,
    });

    it("is the runner's turn only once a runner took the run", () => {
        expect(
            cardTurn(
                turnCard({
                    activeRunId: "r1",
                    state: "running",
                    activeRun: activeRun("running"),
                })
            )
        ).toBe("runner");
        for (const phase of ["queued", "waiting_runner"] as const) {
            expect(
                cardTurn(
                    turnCard({
                        activeRunId: "r1",
                        state: "running",
                        activeRun: activeRun(phase),
                    })
                )
            ).toBe("waiting_runner");
        }
    });

    it("falls back to the card state when the phase is missing", () => {
        expect(
            cardTurn(turnCard({ activeRunId: "r1", state: "running" }))
        ).toBe("runner");
        expect(cardTurn(turnCard({ activeRunId: "r1", state: "queued" }))).toBe(
            "waiting_runner"
        );
    });

    it("is your turn on a question, a failure, an approval or a pull request ready to merge", () => {
        expect(
            cardTurn(
                turnCard({
                    state: "waiting_input",
                    pendingAsk: {
                        eventId: "e1",
                        stageKey: "analyze",
                        questions: [],
                        askedAt: "2026-11-26T10:00:00.000Z",
                    } as unknown as CardTurnInput["pendingAsk"],
                })
            )
        ).toBe("you");
        expect(
            cardTurn(
                turnCard({
                    state: "failed",
                    lastRun: lastRun({ outcome: "failed" }),
                })
            )
        ).toBe("you");
        expect(
            cardTurn(
                turnCard({
                    stageKey: "develop",
                    lastRun: lastRun({ stageKey: "analyze" }),
                })
            )
        ).toBe("you");
        expect(
            cardTurn(
                turnCard({
                    stageKey: "pr",
                    pullRequest: {
                        state: "open",
                        draft: false,
                        mergeability: "clean",
                        behindBy: 0,
                        headSha: "sha",
                        checks: [
                            {
                                app: "ci",
                                name: "ci",
                                conclusion: "success",
                                headSha: "sha",
                                at: "2026-11-26T10:00:00.000Z",
                            },
                        ],
                    },
                })
            )
        ).toBe("you");
    });

    it("is nobody's turn on an idle card with nothing pending", () => {
        expect(cardTurn(turnCard())).toBe("none");
    });
});
